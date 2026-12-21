import prism from 'prism-media';
import { EndBehaviorType } from '@discordjs/voice';

export function pcm16ToFloat32(buffer) {
  const sampleCount = Math.floor(buffer.length / 2);
  const samples = new Float32Array(sampleCount);
  for (let i = 0; i < sampleCount; i++) {
    samples[i] = buffer.readInt16LE(i * 2) / 32768;
  }
  return samples;
}

export class SpeechService {
  constructor({ modelPath, onUtterance }) {
    this.modelPath = modelPath;
    this.onUtterance = onUtterance;
    this.enabled = false;
    this.model = null;
    this.recognizer = null;
    this.sherpa = null;
    this.connection = null;
    this.speakingHandler = null;
    this.connections = new Map();
    this.enabledGuilds = new Set();
    this.activeCaptures = new Set();
    this.lastSpeechAt = new Map();
  }

  async load() {
    if (this.recognizer) return;

    const fs = await import('node:fs');
    const path = await import('node:path');
    const modelFile = path.join(this.modelPath, 'am', 'final.int8.onnx');
    if (!fs.existsSync(modelFile)) {
      throw new Error(`Vosk ONNX model is missing at ${this.modelPath}. Run npm run model:download first.`);
    }

    const imported = await import('sherpa-onnx-node');
    this.sherpa = imported.default || imported;
    if (!this.sherpa.OfflineRecognizer?.createAsync) {
      throw new Error('sherpa-onnx-node does not expose OfflineRecognizer.createAsync(). Reinstall dependencies.');
    }

    this.recognizer = await this.sherpa.OfflineRecognizer.createAsync({
      modelConfig: {
        kaldi: { modelDir: this.modelPath },
        numThreads: 1,
        provider: 'cpu',
        debug: false,
      },
    });
    console.info('[speech] Local Vosk ONNX model loaded through sherpa-onnx.');
  }

  bind(connection, guildId = connection?.joinConfig?.guildId || '__default__') {
    if (!connection) return;
    const id = String(guildId || connection?.joinConfig?.guildId || '__default__').trim();
    const current = this.connections.get(id);
    if (current?.connection === connection) return;
    if (current?.handler) current.connection.receiver.speaking.removeListener('start', current.handler);

    const handler = (userId) => {
      if (!this.enabledGuilds.has(id) || !this.recognizer) return;
      console.info('[speech] Voice activity detected from ' + userId + ' in guild ' + id + '; capturing audio.');
      const key = id + ':' + userId;
      const now = Date.now();
      if (now - (this.lastSpeechAt.get(key) || 0) < 350) return;
      this.lastSpeechAt.set(key, now);
      this.capture(connection, userId, id).catch((error) => {
        console.warn('[speech] Capture failed: ' + error.message);
      });
    };
    this.connections.set(id, { connection, handler });
    this.connection = connection;
    this.speakingHandler = handler;
    connection.receiver.speaking.on('start', handler);
  }

  isEnabled(guildId) {
    if (guildId == null) return this.enabledGuilds.size > 0 || this.enabled;
    const id = String(guildId);
    return this.enabledGuilds.has(id) || (id === '__default__' && this.enabled);
  }

  async enable(connection, guildId = connection?.joinConfig?.guildId || '__default__') {
    const id = String(guildId || connection?.joinConfig?.guildId || '__default__').trim();
    await this.load();
    if (connection) this.bind(connection, id);
    // The guild remains enabled even when its voice connection is still
    // retrying; AudioService.onConnection will bind the receiver on reconnect.
    this.enabledGuilds.add(id);
    this.enabled = this.enabledGuilds.size > 0;
    console.info('[speech] Voice commands enabled for guild ' + id + '; listening for the single wake phrase “Hey Bit”.');
  }

  disable(guildId) {
    if (guildId == null) this.enabledGuilds.clear();
    else this.enabledGuilds.delete(String(guildId));
    this.enabled = this.enabledGuilds.size > 0;
  }

  async capture(connection, userId, guildId) {
    const boundGuildId = Array.from(this.connections.entries())
      .find(([, binding]) => binding.connection === connection)?.[0];
    const id = String(guildId || boundGuildId || '__default__');
    if (!this.isEnabled(id) || !this.recognizer || this.connections.get(id)?.connection !== connection) return;

    // VoiceReceiver.subscribe() returns the existing stream for a user while
    // that subscription is open. Scope the lock by guild because the same
    // Discord user can speak in two different server voice calls.
    const captureKey = id + ':' + userId;
    if (this.activeCaptures.has(captureKey)) return;
    this.activeCaptures.add(captureKey);

    let opus;
    let decoder;
    try {
      opus = connection.receiver.subscribe(userId, {
        end: { behavior: EndBehaviorType.AfterSilence, duration: 850 },
      });
      decoder = new prism.opus.Decoder({ rate: 16000, channels: 1, frameSize: 320 });
      const chunks = [];
      let total = 0;
      const maxBytes = 16000 * 2 * 9;

      await new Promise((resolve) => {
        let settled = false;
        const cleanup = () => {
          decoder.removeListener('data', onData);
          decoder.removeListener('end', finish);
          decoder.removeListener('close', finish);
          decoder.removeListener('error', finish);
          opus.removeListener('error', finish);
          opus.removeListener('close', finish);
        };
        const finish = () => {
          if (settled) return;
          settled = true;
          cleanup();
          resolve();
        };
        const onData = (chunk) => {
          if (total >= maxBytes) return;
          const allowed = Math.min(chunk.length, maxBytes - total);
          if (allowed > 0) {
            chunks.push(chunk.subarray(0, allowed));
            total += allowed;
          }
        };

        decoder.on('data', onData);
        decoder.once('end', finish);
        decoder.once('close', finish);
        decoder.once('error', finish);
        opus.once('error', finish);
        opus.once('close', finish);
        opus.pipe(decoder);
      });

      if (!this.isEnabled(id) || this.connections.get(id)?.connection !== connection || total < 6000) return;

      const stream = this.recognizer.createStream();
      stream.acceptWaveform({
        sampleRate: 16000,
        samples: pcm16ToFloat32(Buffer.concat(chunks, total)),
      });
      const result = await this.recognizer.decodeAsync(stream);
      const transcript = String(result?.text || '').trim();
      if (transcript) {
        console.info(`[speech] Recognized ${userId}: ${transcript.slice(0, 180)}`);
        await this.onUtterance(userId, transcript, id);
      } else {
        console.info(`[speech] No speech transcription returned for ${userId}.`);
      }
    } finally {
      // Keep the per-user lock until the receiver emits close. VoiceReceiver
      // removes the stream from its subscription map on close; releasing the
      // lock earlier could let a new capture attach to an already-ended stream.
      if (opus && !opus.closed) {
        const streamClosed = new Promise((resolve) => opus.once('close', resolve));
        if (!opus.destroyed) opus.destroy();
        await streamClosed;
      } else if (opus && !opus.destroyed) {
        opus.destroy();
      }
      if (decoder && !decoder.destroyed) decoder.destroy();
      this.activeCaptures.delete(captureKey);
    }
  }

  close() {
    this.disable();
    for (const { connection, handler } of this.connections.values()) {
      if (handler) connection.receiver.speaking.removeListener('start', handler);
    }
    this.connections.clear();
    this.connection = null;
    this.speakingHandler = null;
    this.recognizer = null;
    this.sherpa = null;
    this.lastSpeechAt.clear();
    this.activeCaptures.clear();
  }
}