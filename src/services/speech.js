import fs from 'node:fs';
import path from 'node:path';
import prism from 'prism-media';
import { EndBehaviorType } from '@discordjs/voice';

export class SpeechService {
  constructor({ modelPath, onUtterance }) {
    this.modelPath = modelPath;
    this.onUtterance = onUtterance;
    this.enabled = false;
    this.model = null;
    this.vosk = null;
    this.connection = null;
    this.bound = false;
    this.lastSpeechAt = new Map();
  }

  async load() {
    if (!fs.existsSync(path.join(this.modelPath, 'am', 'final.mdl'))) {
      throw new Error(`Vosk model is missing at ${this.modelPath}. Run npm run model:download first.`);
    }
    const imported = await import('vosk');
    this.vosk = imported.default || imported;
    this.vosk.setLogLevel?.(0);
    this.model = new this.vosk.Model(this.modelPath);
  }

  bind(connection) {
    if (!connection || this.connection === connection) return;
    this.connection = connection;
    this.bound = true;
    connection.receiver.speaking.on('start', (userId) => {
      if (!this.enabled || !this.model) return;
      const now = Date.now();
      if (now - (this.lastSpeechAt.get(userId) || 0) < 350) return;
      this.lastSpeechAt.set(userId, now);
      this.capture(connection, userId).catch((error) => console.warn(`[speech] Capture failed: ${error.message}`));
    });
  }

  async enable(connection) {
    if (!this.model) await this.load();
    if (connection) this.bind(connection);
    this.enabled = true;
  }

  disable() { this.enabled = false; }

  async capture(connection, userId) {
    if (!this.enabled || !this.model || connection !== this.connection) return;
    const opus = connection.receiver.subscribe(userId, {
      end: { behavior: EndBehaviorType.AfterSilence, duration: 850 },
    });
    const decoder = new prism.opus.Decoder({ rate: 16000, channels: 1, frameSize: 320 });
    const chunks = [];
    let total = 0;
    opus.pipe(decoder);
    await new Promise((resolve) => {
      decoder.on('data', (chunk) => {
        if (total >= 16000 * 2 * 9) return;
        const allowed = Math.min(chunk.length, 16000 * 2 * 9 - total);
        chunks.push(chunk.subarray(0, allowed));
        total += allowed;
      });
      decoder.on('end', resolve);
      decoder.on('close', resolve);
      decoder.on('error', resolve);
      opus.on('error', resolve);
    });
    if (!this.enabled || total < 6000) return;
    const recognizer = new this.vosk.Recognizer({ model: this.model, sampleRate: 16000 });
    try {
      recognizer.acceptWaveform(Buffer.concat(chunks, total));
      const result = recognizer.finalResult();
      const parsed = typeof result === 'string' ? JSON.parse(result) : result;
      const text = String(parsed?.text || '').trim();
      if (text) await this.onUtterance(userId, text);
    } finally {
      recognizer.free?.();
    }
  }

  close() {
    this.disable();
    this.model?.free?.();
    this.model = null;
  }
}
