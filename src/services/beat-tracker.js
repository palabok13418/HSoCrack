import fs from 'node:fs';

export const BEAT_SAMPLE_RATE = 22_050;
export const BEAT_FFT_SIZE = 1024;
export const BEAT_HOP_SIZE = 441;
export const BEAT_MEL_BANDS = 128;
const CHUNK_FRAMES = 1500;
const BORDER_FRAMES = 6;
const MIN_BEATS = 8;
const SQRT_FFT_SIZE = Math.sqrt(BEAT_FFT_SIZE);
const LOG_MULTIPLIER = 1000;

function hzToMel(hz) {
  const linearScale = 200 / 3;
  const minLogHz = 1000;
  const minLogMel = minLogHz / linearScale;
  const logStep = Math.log(6.4) / 27;
  return hz >= minLogHz
    ? minLogMel + Math.log(hz / minLogHz) / logStep
    : hz / linearScale;
}

function melToHz(mel) {
  const linearScale = 200 / 3;
  const minLogHz = 1000;
  const minLogMel = minLogHz / linearScale;
  const logStep = Math.log(6.4) / 27;
  return mel >= minLogMel
    ? minLogHz * Math.exp(logStep * (mel - minLogMel))
    : mel * linearScale;
}

function createMelFilters() {
  const minMel = hzToMel(30);
  const maxMel = hzToMel(11_000);
  const edges = Array.from({ length: BEAT_MEL_BANDS + 2 }, (_, index) =>
    melToHz(minMel + (maxMel - minMel) * index / (BEAT_MEL_BANDS + 1)));
  const bins = BEAT_FFT_SIZE / 2 + 1;

  return Array.from({ length: BEAT_MEL_BANDS }, (_, band) => {
    const left = edges[band];
    const centre = edges[band + 1];
    const right = edges[band + 2];
    const first = Math.max(0, Math.floor(left * BEAT_FFT_SIZE / BEAT_SAMPLE_RATE));
    const last = Math.min(bins - 1, Math.ceil(right * BEAT_FFT_SIZE / BEAT_SAMPLE_RATE));
    const weights = [];
    for (let bin = first; bin <= last; bin++) {
      const hz = bin * BEAT_SAMPLE_RATE / BEAT_FFT_SIZE;
      const rising = centre > left ? (hz - left) / (centre - left) : 0;
      const falling = right > centre ? (right - hz) / (right - centre) : 0;
      weights.push(Math.max(0, Math.min(rising, falling)));
    }
    return { first, weights };
  });
}

const MEL_FILTERS = createMelFilters();
const HANN = Float64Array.from({ length: BEAT_FFT_SIZE }, (_, index) =>
  0.5 - 0.5 * Math.cos(2 * Math.PI * index / BEAT_FFT_SIZE));

function reflectIndex(index, length) {
  if (length <= 1) return 0;
  while (index < 0 || index >= length) {
    if (index < 0) index = -index;
    if (index >= length) index = 2 * length - 2 - index;
  }
  return index;
}

function fft(real, imaginary) {
  const size = real.length;
  for (let index = 1, reversed = 0; index < size; index++) {
    let bit = size >>> 1;
    for (; reversed & bit; bit >>>= 1) reversed ^= bit;
    reversed ^= bit;
    if (index < reversed) {
      [real[index], real[reversed]] = [real[reversed], real[index]];
      [imaginary[index], imaginary[reversed]] = [imaginary[reversed], imaginary[index]];
    }
  }

  for (let width = 2; width <= size; width <<= 1) {
    const angle = -2 * Math.PI / width;
    const rootReal = Math.cos(angle);
    const rootImaginary = Math.sin(angle);
    for (let start = 0; start < size; start += width) {
      let weightReal = 1;
      let weightImaginary = 0;
      const half = width >>> 1;
      for (let offset = 0; offset < half; offset++) {
        const even = start + offset;
        const odd = even + half;
        const oddReal = real[odd] * weightReal - imaginary[odd] * weightImaginary;
        const oddImaginary = real[odd] * weightImaginary + imaginary[odd] * weightReal;
        const evenReal = real[even];
        const evenImaginary = imaginary[even];
        real[even] = evenReal + oddReal;
        imaginary[even] = evenImaginary + oddImaginary;
        real[odd] = evenReal - oddReal;
        imaginary[odd] = evenImaginary - oddImaginary;
        const nextReal = weightReal * rootReal - weightImaginary * rootImaginary;
        weightImaginary = weightReal * rootImaginary + weightImaginary * rootReal;
        weightReal = nextReal;
      }
    }
  }
}

export async function createLogMelSpectrogram(samples) {
  if (!(samples instanceof Float32Array) && !ArrayBuffer.isView(samples)) {
    throw new TypeError('Beat analysis expects mono Float32 PCM samples.');
  }
  if (samples.length <= BEAT_FFT_SIZE / 2 + 1) {
    throw new Error('Audio sample is too short for beat analysis.');
  }

  const frames = Math.floor(samples.length / BEAT_HOP_SIZE) + 1;
  const output = new Float32Array(frames * BEAT_MEL_BANDS);
  const real = new Float64Array(BEAT_FFT_SIZE);
  const imaginary = new Float64Array(BEAT_FFT_SIZE);
  const magnitudes = new Float64Array(BEAT_FFT_SIZE / 2 + 1);
  const padding = BEAT_FFT_SIZE / 2;

  for (let frame = 0; frame < frames; frame++) {
    if (frame > 0 && frame % 32 === 0) await new Promise((resolve) => setImmediate(resolve));
    const centre = frame * BEAT_HOP_SIZE;
    for (let sample = 0; sample < BEAT_FFT_SIZE; sample++) {
      const sourceIndex = reflectIndex(centre + sample - padding, samples.length);
      real[sample] = Number(samples[sourceIndex]) * HANN[sample];
      imaginary[sample] = 0;
    }

    fft(real, imaginary);
    for (let bin = 0; bin < magnitudes.length; bin++) {
      magnitudes[bin] = Math.hypot(real[bin], imaginary[bin]) / SQRT_FFT_SIZE;
    }

    const outputOffset = frame * BEAT_MEL_BANDS;
    for (let band = 0; band < BEAT_MEL_BANDS; band++) {
      const filter = MEL_FILTERS[band];
      let magnitude = 0;
      for (let offset = 0; offset < filter.weights.length; offset++) {
        magnitude += magnitudes[filter.first + offset] * filter.weights[offset];
      }
      output[outputOffset + band] = Math.log1p(LOG_MULTIPLIER * Math.max(magnitude, 1e-10));
    }
  }

  return { values: output, frames, bands: BEAT_MEL_BANDS };
}

export function pickBeatPeaks(logits) {
  const peaks = [];
  const radius = 3;
  for (let index = 0; index < logits.length; index++) {
    const value = Number(logits[index]);
    if (!(value > 0)) continue;
    let maximum = true;
    for (let neighbour = Math.max(0, index - radius); neighbour <= Math.min(logits.length - 1, index + radius); neighbour++) {
      if (Number(logits[neighbour]) > value) {
        maximum = false;
        break;
      }
    }
    if (maximum) peaks.push(index);
  }

  const merged = [];
  for (let index = 0; index < peaks.length;) {
    let total = peaks[index];
    let count = 1;
    let last = peaks[index];
    index++;
    while (index < peaks.length && peaks[index] - last <= 1) {
      total += peaks[index];
      count++;
      last = peaks[index];
      index++;
    }
    merged.push(total / count);
  }

  return merged.map((frame) => {
    const index = Math.round(frame);
    if (index <= 0 || index + 1 >= logits.length) return frame;
    const left = Number(logits[index - 1]);
    const centre = Number(logits[index]);
    const right = Number(logits[index + 1]);
    const denominator = left - 2 * centre + right;
    if (Math.abs(denominator) < 1e-9) return frame;
    const shift = Math.max(-0.5, Math.min(0.5, 0.5 * (left - right) / denominator));
    return index + shift;
  });
}

function median(values) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

export function estimateBeatTempo(beats, peakLogits = []) {
  if (beats.length < MIN_BEATS) return { bpm: 0, beatInterval: 0, confidence: 0 };
  const gaps = beats.slice(1).map((time, index) => time - beats[index]).filter((gap) => gap > 0);
  const rough = median(gaps);
  if (!(rough > 0)) return { bpm: 0, beatInterval: 0, confidence: 0 };
  const stable = gaps.filter((gap) => Math.abs(gap - rough) <= rough * 0.2);
  const interval = median(stable.length >= 4 ? stable : gaps);
  const bpm = interval > 0 ? 60 / interval : 0;
  if (!(bpm >= 40 && bpm <= 220)) return { bpm: 0, beatInterval: 0, confidence: 0 };
  const regularity = gaps.filter((gap) => Math.abs(gap - interval) <= interval * 0.1).length / gaps.length;
  const peakStrength = peakLogits.length
    ? 1 / (1 + Math.exp(-(median(peakLogits) - 0.5)))
    : 1 / (1 + Math.exp(0.5));
  return {
    bpm,
    beatInterval: interval,
    confidence: Math.max(0, Math.min(0.95, 0.35 + 0.4 * regularity + 0.25 * peakStrength)),
  };
}

export class BeatTracker {
  constructor({ modelPath, threads = 1 } = {}) {
    this.modelPath = modelPath;
    this.threads = Math.max(1, Math.min(4, Math.trunc(threads) || 1));
    this.sessionPromise = null;
    this.session = null;
    this.ortPromise = null;
    this.ort = null;
    this.loadError = null;
  }

  async load() {
    if (this.session) return this.session;
    if (!this.sessionPromise) {
      this.sessionPromise = (async () => {
        if (!this.ortPromise) {
          this.ortPromise = import('onnxruntime-node').then((module) => module.default || module).catch((error) => {
            this.ortPromise = null;
            this.loadError = error;
            throw new Error('ONNX Runtime Node is unavailable: ' + error.message);
          });
        }
        const ort = await this.ortPromise;
        this.ort = ort;
        if (!this.modelPath || !fs.existsSync(this.modelPath)) {
          throw new Error(`Beat This! model file is missing: ${this.modelPath || '(no model path configured)'}`);
        }
        const session = await ort.InferenceSession.create(this.modelPath, {
          executionProviders: ['cpu'],
          intraOpNumThreads: this.threads,
          interOpNumThreads: 1,
          executionMode: 'sequential',
          graphOptimizationLevel: 'all',
          enableCpuMemArena: false,
          enableMemPattern: false,
        });
        if (!session.inputNames?.length || !session.outputNames || session.outputNames.length < 2) {
          await session.release();
          throw new Error('Beat This! ONNX model has an unexpected input/output contract.');
        }
        this.session = session;
        this.loadError = null;
        return session;
      })().catch((error) => {
        this.sessionPromise = null;
        this.loadError = error;
        throw error;
      });
    }
    return this.sessionPromise;
  }

  async setThreads(value) {
    const threads = Math.max(1, Math.min(4, Math.trunc(Number(value) || 1)));
    if (threads === this.threads) return false;

    // AutoMix serializes transition plans, so changing the ONNX session here
    // cannot interrupt an in-flight analysis. Await a lazy load before release
    // in case a caller initialized the session immediately before this update.
    await this.sessionPromise?.catch(() => null);
    await this.close();
    this.threads = threads;
    this.loadError = null;
    return true;
  }

  async analyze(samples, { offsetSeconds = 0 } = {}) {
    const session = await this.load();
    const spectrogram = await createLogMelSpectrogram(samples);
    const beatLogits = new Float32Array(spectrogram.frames);
    const downbeatLogits = new Float32Array(spectrogram.frames);
    const inputName = session.inputNames[0];
    const beatName = session.outputNames.find((name) => /beat/i.test(name) && !/downbeat/i.test(name)) || session.outputNames[0];
    const downbeatName = session.outputNames.find((name) => /downbeat/i.test(name)) || session.outputNames[1];
    const stride = CHUNK_FRAMES - 2 * BORDER_FRAMES;

    for (let start = 0; start < spectrogram.frames; start += stride) {
      const length = Math.min(CHUNK_FRAMES, spectrogram.frames - start);
      if (length <= 2 * BORDER_FRAMES && start > 0) break;
      const chunk = spectrogram.values.slice(start * BEAT_MEL_BANDS, (start + length) * BEAT_MEL_BANDS);
      const input = new this.ort.Tensor('float32', chunk, [1, length, BEAT_MEL_BANDS]);
      const outputs = await session.run({ [inputName]: input });
      const beatValues = outputs[beatName]?.data;
      const downbeatValues = outputs[downbeatName]?.data;
      if (!beatValues || !downbeatValues || beatValues.length < length || downbeatValues.length < length) {
        throw new Error('Beat This! model returned an invalid beat/downbeat tensor shape.');
      }

      const keepFrom = start === 0 ? 0 : BORDER_FRAMES;
      const keepTo = start + length >= spectrogram.frames ? length : length - BORDER_FRAMES;
      for (let index = keepFrom; index < keepTo; index++) {
        const target = start + index;
        beatLogits[target] = Number(beatValues[index]);
        downbeatLogits[target] = Number(downbeatValues[index]);
      }
      if (start + length >= spectrogram.frames) break;
    }

    const beatFrames = pickBeatPeaks(beatLogits);
    const beats = beatFrames.map((frame) => frame / 50 + offsetSeconds);
    const peakStrengths = beatFrames.map((frame) => beatLogits[Math.round(frame)] || 0);
    const tempo = estimateBeatTempo(beats, peakStrengths);
    if (!tempo.bpm) return { ...tempo, beats, downbeats: [], frameCount: spectrogram.frames };

    const downbeats = pickBeatPeaks(downbeatLogits)
      .map((frame) => frame / 50 + offsetSeconds)
      .map((time) => beats.reduce((best, beat) =>
        Math.abs(beat - time) < Math.abs(best - time) ? beat : best, beats[0]))
      .filter((time, index, values) => values.indexOf(time) === index)
      .sort((a, b) => a - b);

    return {
      ...tempo,
      beats,
      downbeats,
      frameCount: spectrogram.frames,
    };
  }

  async close() {
    const session = this.session;
    this.session = null;
    this.sessionPromise = null;
    if (session) await session.release();
  }
}
