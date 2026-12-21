import { Transform } from 'node:stream';

// Mixes short speech PCM buffers over the live music PCM stream in memory.
// Audio is never written to disk. Input/output is signed 16-bit little-endian,
// 48 kHz stereo (the Discord voice raw PCM format).
export class PcmMixer extends Transform {
  constructor({ bufferMilliseconds = 1500 } = {}) {
    const bufferBytes = Math.max(1920, Math.floor(Number(bufferMilliseconds) * 192));
    // Keep decoded PCM ahead of Discord's 20 ms playback clock so brief
    // network/decoder jitter does not immediately drain the audio resource.
    super({
      readableHighWaterMark: bufferBytes,
      writableHighWaterMark: bufferBytes,
    });
    this.bufferMilliseconds = bufferBytes / 192;
    this.speech = [];
    this.current = null;
    this.offset = 0;
    this.outputBytePosition = 0;
    this.echoLayers = [];
    this.historyChunks = [];
    this.historyBytes = 0;
    this.maxHistoryBytes = 4 * 192_000;
    this.muted = false;
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    return this.muted;
  }

  enqueue(buffer) {
    if (Buffer.isBuffer(buffer) && buffer.length) this.speech.push(buffer);
  }

  enqueueEchoTail(buffer, {
    delaysMs = [70, 155, 310, 560],
    gains = [0.24, 0.16, 0.095, 0.05],
  } = {}) {
    if (!Buffer.isBuffer(buffer) || !buffer.length) return;
    // Replay only the last 420 ms: a short, decaying delay rather than a
    // second copy of the previous song.
    const maxBytes = 420 * 192;
    const start = Math.max(0, buffer.length - maxBytes);
    const alignedStart = start - (start % 4);
    const tail = Buffer.from(buffer.subarray(alignedStart));
    for (let index = 0; index < delaysMs.length; index++) {
      const gain = Number(gains[index]);
      const delay = Number(delaysMs[index]);
      if (!Number.isFinite(gain) || gain <= 0 || !Number.isFinite(delay) || delay < 0) continue;
      this.echoLayers.push({
        buffer: tail,
        startByte: this.outputBytePosition + Math.round(delay * 192),
        gain,
      });
    }
  }

  getRecentAudio(milliseconds = 900) {
    const requested = Math.max(4, Math.floor(Number(milliseconds) * 192));
    const length = Math.min(requested, this.historyBytes);
    if (!length) return null;
    const chunks = [];
    let remaining = length;
    for (let index = this.historyChunks.length - 1; index >= 0 && remaining > 0; index--) {
      const chunk = this.historyChunks[index];
      const take = Math.min(chunk.length, remaining);
      chunks.unshift(take === chunk.length ? chunk : chunk.subarray(chunk.length - take));
      remaining -= take;
    }
    if (!chunks.length) return null;
    const result = Buffer.concat(chunks);
    const aligned = result.length - (result.length % 4);
    return aligned > 0 ? Buffer.from(result.subarray(result.length - aligned)) : null;
  }

  rememberOutput(buffer) {
    if (!buffer?.length) return;
    const copy = Buffer.from(buffer);
    this.historyChunks.push(copy);
    this.historyBytes += copy.length;
    while (this.historyBytes > this.maxHistoryBytes && this.historyChunks.length) {
      const excess = this.historyBytes - this.maxHistoryBytes;
      const first = this.historyChunks[0];
      if (first.length <= excess + 4) {
        this.historyChunks.shift();
        this.historyBytes -= first.length;
      } else {
        const trim = excess - (excess % 4);
        this.historyChunks[0] = first.subarray(trim);
        this.historyBytes -= trim;
        break;
      }
    }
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
    // Delayed reflections from the previous track are mixed into the start
    // of the new one. All positions are byte-aligned stereo PCM frames.
    for (const layer of this.echoLayers) {
      const first = Math.max(0, layer.startByte - this.outputBytePosition);
      for (let offset = first; offset + 1 < output.length; offset += 2) {
        const sourceOffset = this.outputBytePosition + offset - layer.startByte;
        if (sourceOffset + 1 >= layer.buffer.length) break;
        const mixed = output.readInt16LE(offset) +
          Math.round(layer.buffer.readInt16LE(sourceOffset) * layer.gain);
        output.writeInt16LE(Math.max(-32768, Math.min(32767, mixed)), offset);
      }
    }
    this.echoLayers = this.echoLayers.filter((layer) =>
      layer.startByte + layer.buffer.length > this.outputBytePosition + output.length);
    // Preserve the actual in-memory mix/history; silence only Discord output.
    this.rememberOutput(output);
    this.outputBytePosition += output.length;
    if (this.muted) output.fill(0);
    callback(null, output);
  }
}
