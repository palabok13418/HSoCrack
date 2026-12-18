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
    this.connection = connection;
    connection.receiver.speaking.on('start', (userId) => {
      if (!this.enabled || !this.recognizer) return;
      console.info(`[speech] Voice activity detected from ${userId}; capturing audio.`);
      const now = Date.now();
      if (now - (this.lastSpeechAt.get(userId) || 0) < 350) return;
      this.lastSpeechAt.set(userId, now);
      this.capture(connection, userId).catch((error) => {
        console.warn(`[speech] Capture failed: ${error.message}`);
      });
    });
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

    const opus = connection.receiver.subscribe(userId, {
      end: { behavior: EndBehaviorType.AfterSilence, duration: 850 },
    });
    const decoder = new prism.opus.Decoder({ rate: 16000, channels: 1, frameSize: 320 });
    const chunks = [];
    let total = 0;
    const maxBytes = 16000 * 2 * 9;

    opus.pipe(decoder);
    await new Promise((resolve) => {
      decoder.on('data', (chunk) => {
        if (total >= maxBytes) return;
        const allowed = Math.min(chunk.length, maxBytes - total);
        if (allowed > 0) {
          chunks.push(chunk.subarray(0, allowed));
          total += allowed;
        }
      });
      decoder.on('end', resolve);
      decoder.on('close', resolve);
      decoder.on('error', resolve);
      opus.on('error', resolve);
      opus.on('close', resolve);
    });

    if (!this.enabled || total < 6000) return;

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
  }

  close() {
    this.disable();
    this.recognizer = null;
    this.sherpa = null;
    this.connection = null;
  }
}
