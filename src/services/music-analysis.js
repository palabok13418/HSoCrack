const SAMPLE_RATE = 22_050;
const FFT_SIZE = 4096;
const HOP_SIZE = 2205;
const MIN_FREQUENCY = 55;
const MAX_FREQUENCY = 4200;
const NOTE_NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
const MAJOR_PROFILE = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const MINOR_PROFILE = [6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];
const MAJOR_CAMELOT = [8, 3, 10, 5, 12, 7, 2, 9, 4, 11, 6, 1];
const MINOR_CAMELOT = [5, 12, 7, 2, 9, 4, 11, 6, 1, 8, 3, 10];

const WINDOW = Float64Array.from({ length: FFT_SIZE }, (_, index) =>
  0.5 - 0.5 * Math.cos(2 * Math.PI * index / (FFT_SIZE - 1)));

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
      for (let offset = 0; offset < width / 2; offset++) {
        const even = start + offset;
        const odd = even + width / 2;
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

function correlation(left, right) {
  const leftMean = left.reduce((sum, value) => sum + value, 0) / left.length;
  const rightMean = right.reduce((sum, value) => sum + value, 0) / right.length;
  let numerator = 0;
  let leftPower = 0;
  let rightPower = 0;
  for (let index = 0; index < left.length; index++) {
    const a = left[index] - leftMean;
    const b = right[index] - rightMean;
    numerator += a * b;
    leftPower += a * a;
    rightPower += b * b;
  }
  const denominator = Math.sqrt(leftPower * rightPower);
  return denominator > 1e-12 ? numerator / denominator : 0;
}

function detectKey(chroma) {
  const total = chroma.reduce((sum, value) => sum + value, 0);
  if (!(total > 1e-10)) return { key: null, keyIndex: null, mode: null, keyConfidence: 0, camelot: null };
  const normalized = chroma.map((value) => value / total);
  const candidates = [];

  for (let root = 0; root < 12; root++) {
    for (const [mode, profile] of [['major', MAJOR_PROFILE], ['minor', MINOR_PROFILE]]) {
      const rotated = profile.map((_, index) => profile[(index - root + 12) % 12]);
      candidates.push({
        keyIndex: root,
        mode,
        score: correlation(normalized, rotated),
      });
    }
  }

  candidates.sort((a, b) => b.score - a.score);
  const best = candidates[0];
  const second = candidates[1];
  const confidence = Math.max(0, Math.min(0.98, (best.score - second.score) * 2.8));
  return {
    key: NOTE_NAMES[best.keyIndex] + (best.mode === 'minor' ? ' minor' : ' major'),
    keyIndex: best.keyIndex,
    mode: best.mode,
    keyConfidence: confidence,
    camelot: (best.mode === 'major' ? MAJOR_CAMELOT : MINOR_CAMELOT)[best.keyIndex],
    chroma: normalized,
  };
}

export function harmonicCompatibility(left, right) {
  if (!left || !right || (left.keyConfidence ?? 0) < 0.13 || (right.keyConfidence ?? 0) < 0.13 ||
      !Number.isInteger(left.camelot) || !Number.isInteger(right.camelot)) {
    return { score: 0.62, known: false, relation: 'unknown' };
  }

  const distance = Math.min(
    (left.camelot - right.camelot + 12) % 12,
    (right.camelot - left.camelot + 12) % 12,
  );
  if (distance === 0 && left.mode === right.mode) return { score: 1, known: true, relation: 'same key' };
  if (distance === 0) return { score: 0.96, known: true, relation: 'relative major/minor' };
  if (distance === 1 && left.mode === right.mode) return { score: 0.88, known: true, relation: 'neighboring Camelot key' };
  if (distance === 2 && left.mode === right.mode) return { score: 0.68, known: true, relation: 'two-step Camelot move' };
  return { score: 0.25, known: true, relation: 'harmonically distant' };
}

export async function analyzeMusicFeatures(samples) {
  if (!samples || !Number.isFinite(samples.length) || samples.length < SAMPLE_RATE * 8) {
    return {
      key: null,
      keyIndex: null,
      mode: null,
      keyConfidence: 0,
      camelot: null,
      vocalBandActivity: 0,
      midrangeShare: 0,
    };
  }

  const chroma = new Float64Array(12);
  const real = new Float64Array(FFT_SIZE);
  const imaginary = new Float64Array(FFT_SIZE);
  const magnitudes = new Float64Array(FFT_SIZE / 2 + 1);
  const midShares = [];
  const midEnergyFrames = [];
  const vocalShares = [];
  const vocalCentroids = [];
  const vocalFlatness = [];

  const frames = Math.max(1, Math.floor((samples.length - FFT_SIZE) / HOP_SIZE) + 1);
  let totalMidEnergy = 0;
  let totalEnergy = 0;

  for (let frame = 0; frame < frames; frame++) {
    if (frame > 0 && frame % 24 === 0) await new Promise((resolve) => setImmediate(resolve));
    const start = frame * HOP_SIZE;
    for (let index = 0; index < FFT_SIZE; index++) {
      real[index] = Number(samples[start + index]) * WINDOW[index];
      imaginary[index] = 0;
    }
    fft(real, imaginary);

    let frameTotal = 0;
    let frameMid = 0;
    let frameVocalEnergy = 0;
    let frameVocalWeightedFrequency = 0;
    let frameVocalLogEnergy = 0;
    let frameVocalBinCount = 0;
    for (let bin = 1; bin < magnitudes.length; bin++) {
      const frequency = bin * SAMPLE_RATE / FFT_SIZE;
      const magnitude = Math.hypot(real[bin], imaginary[bin]) / FFT_SIZE;
      magnitudes[bin] = magnitude;
      const energy = magnitude * magnitude;
      if (frequency >= 250 && frequency <= 4000) frameMid += energy;
      if (frequency >= 300 && frequency <= 3400) {
        frameVocalEnergy += energy;
        frameVocalWeightedFrequency += frequency * energy;
        frameVocalLogEnergy += Math.log(Math.max(energy, 1e-18));
        frameVocalBinCount++;
      }
      if (frequency >= 45 && frequency <= 9000) frameTotal += energy;

      if (frequency >= MIN_FREQUENCY && frequency <= MAX_FREQUENCY) {
        const midi = 69 + 12 * Math.log2(frequency / 440);
        const nearest = Math.round(midi);
        const cents = (midi - nearest) * 100;
        const tuningWeight = Math.exp(-0.5 * (cents / 42) ** 2);
        const pitchClass = ((nearest % 12) + 12) % 12;
        chroma[pitchClass] += Math.pow(magnitude, 0.72) * tuningWeight;
      }
    }

    totalEnergy += frameTotal;
    totalMidEnergy += frameMid;
    midShares.push(frameTotal > 1e-12 ? frameMid / frameTotal : 0);
    midEnergyFrames.push(frameMid);
    vocalShares.push(frameTotal > 1e-12 ? frameVocalEnergy / frameTotal : 0);
    vocalCentroids.push(frameVocalEnergy > 1e-12 ? frameVocalWeightedFrequency / frameVocalEnergy : 0);
    const arithmeticMean = frameVocalBinCount > 0 ? frameVocalEnergy / frameVocalBinCount : 0;
    const geometricMean = frameVocalBinCount > 0
      ? Math.exp(frameVocalLogEnergy / frameVocalBinCount)
      : 0;
    vocalFlatness.push(arithmeticMean > 1e-12 ? Math.max(0, Math.min(1, geometricMean / arithmeticMean)) : 0);
  }

  const meanVocalShare = vocalShares.reduce((sum, value) => sum + value, 0) / Math.max(1, vocalShares.length);
  const meanCentroid = vocalCentroids.reduce((sum, value) => sum + value, 0) /
    Math.max(1, vocalCentroids.filter((value) => value > 0).length);
  const meanFlatness = vocalFlatness.reduce((sum, value) => sum + value, 0) /
    Math.max(1, vocalFlatness.length);

  // Measure how quickly energy changes inside the speech band. This catches
  // moving sung phrases better than a raw midrange-energy threshold, while
  // centroid and flatness keep steady synth/bass energy from dominating.
  let temporalFlux = 0;
  let fluxSamples = 0;
  for (let index = 1; index < midEnergyFrames.length; index++) {
    const current = midEnergyFrames[index];
    const previous = midEnergyFrames[index - 1];
    temporalFlux += Math.abs(current - previous) / (current + previous + 1e-12);
    fluxSamples++;
  }
  temporalFlux = fluxSamples ? temporalFlux / fluxSamples : 0;
  const centroidPresence = meanCentroid > 0
    ? Math.max(0, Math.min(1, 1 - Math.abs(Math.log(meanCentroid / 1500)) / Math.log(5)))
    : 0;

  // This is a vocal-band activity heuristic, not vocal stem separation.
  // Beat This! itself predicts only beats/downbeats; this additional DSP pass
  // estimates speech-range concentration, phrase movement, centroid and
  // spectral flatness to help keep two dense vocal passages apart.
  const vocalBandActivity = Math.max(0, Math.min(1,
    0.48 * meanVocalShare +
    0.28 * Math.min(1, temporalFlux) +
    0.14 * centroidPresence +
    0.10 * meanFlatness,
  ));
  const key = detectKey(Array.from(chroma));

  return {
    ...key,
    keyConfidence: key.keyConfidence,
    vocalBandActivity,
    midrangeShare: totalEnergy > 1e-12 ? totalMidEnergy / totalEnergy : 0,
  };
}

