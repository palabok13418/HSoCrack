import { Transform } from 'node:stream';

// Mixes short speech PCM buffers over the live music PCM stream in memory.
// Audio is never written to disk. Input/output is signed 16-bit little-endian,
// 48 kHz stereo (the Discord voice raw PCM format).
export class PcmMixer extends Transform {
  constructor() {
    super();
    this.speech = [];
    this.current = null;
    this.offset = 0;
  }

  enqueue(buffer) {
    if (Buffer.isBuffer(buffer) && buffer.length) this.speech.push(buffer);
  }

  _transform(chunk, _encoding, callback) {
    const output = Buffer.from(chunk);
    let sampleOffset = 0;
    while (sampleOffset + 1 < output.length) {
      if (!this.current || this.offset >= this.current.length) {
        this.current = this.speech.shift() || null;
        this.offset = 0;
      }
      if (!this.current) break;
      if (this.offset + 1 >= this.current.length) { this.current = null; continue; }
      const music = output.readInt16LE(sampleOffset);
      const voice = this.current.readInt16LE(this.offset);
      const mixed = Math.max(-32768, Math.min(32767, Math.round(music * 0.36 + voice * 0.94)));
      output.writeInt16LE(mixed, sampleOffset);
      sampleOffset += 2;
      this.offset += 2;
    }
    callback(null, output);
  }
}
