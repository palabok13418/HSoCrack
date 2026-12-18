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

  bind(connection) {
    if (!connection || this.connection === connection) return;

    // A reconnect creates a new receiver. Detach from the old speaking map so
    // repeated reconnects cannot leave stale handlers behind.
    if (this.connection && this.speakingHandler) {
      this.connection.receiver.speaking.removeListener('start', this.speakingHandler);
    }

    this.connection = connection;
    this.speakingHandler = (userId) => {
      if (!this.enabled || !this.recognizer) return;
      console.info(`[speech] Voice activity detected from ${userId}; capturing audio.`);
      const now = Date.now();
      if (now - (this.lastSpeechAt.get(userId) || 0) < 350) return;
      this.lastSpeechAt.set(userId, now);
      this.capture(connection, userId).catch((error) => {
        console.warn(`[speech] Capture failed: ${error.message}`);
      });
    };
    connection.receiver.speaking.on('start', this.speakingHandler);
  }

  async enable(connection) {
    await this.load();
    if (connection) this.bind(connection);
    this.enabled = true;
    console.info('[speech] Voice commands enabled; listening for the single wake phrase “Hey Bit”.');
  }

  disable() {
    this.enabled = false;
  }

  async capture(connection, userId) {
    if (!this.enabled || !this.recognizer || connection !== this.connection) return;

    // VoiceReceiver.subscribe() returns the existing stream for a user while
    // that subscription is open. Do not attach a second set of listeners to it.
    if (this.activeCaptures.has(userId)) return;
    this.activeCaptures.add(userId);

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

      if (!this.enabled || connection !== this.connection || total < 6000) return;

      const stream = this.recognizer.createStream();
      stream.acceptWaveform({
        sampleRate: 16000,
        samples: pcm16ToFloat32(Buffer.concat(chunks, total)),
      });
      const result = await this.recognizer.decodeAsync(stream);
      const transcript = String(result?.text || '').trim();
      if (transcript) {
        console.info(`[speech] Recognized ${userId}: ${transcript.slice(0, 180)}`);
        await this.onUtterance(userId, transcript);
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
      this.activeCaptures.delete(userId);
    }
  }

  close() {
    this.disable();
    if (this.connection && this.speakingHandler) {
      this.connection.receiver.speaking.removeListener('start', this.speakingHandler);
    }
    this.speakingHandler = null;
    this.recognizer = null;
    this.sherpa = null;
    this.connection = null;
    this.lastSpeechAt.clear();
  }
}
