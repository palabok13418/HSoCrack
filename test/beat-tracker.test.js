import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import {
  BEAT_SAMPLE_RATE,
  BEAT_MEL_BANDS,
  BeatTracker,
  createLogMelSpectrogram,
  estimateBeatTempo,
  pickBeatPeaks,
} from '../src/services/beat-tracker.js';

test('builds the expected 50 fps, 128-band log-mel input', async () => {
  const samples = new Float32Array(BEAT_SAMPLE_RATE);
  for (let index = 0; index < samples.length; index++) {
    const time = index / BEAT_SAMPLE_RATE;
    samples[index] = 0.35 * Math.sin(2 * Math.PI * 110 * time) +
      0.12 * Math.sin(2 * Math.PI * 440 * time);
  }
  const spectrogram = await createLogMelSpectrogram(samples);
  assert.equal(spectrogram.bands, BEAT_MEL_BANDS);
  assert.equal(spectrogram.frames, Math.floor(samples.length / 441) + 1);
  assert.equal(spectrogram.values.length, spectrogram.frames * BEAT_MEL_BANDS);
  assert.ok(spectrogram.values.every(Number.isFinite));
  assert.ok(spectrogram.values.some((value) => value > 0));
});

test('estimates a stable tempo from a regular beat grid', () => {
  const beats = Array.from({ length: 20 }, (_, index) => 0.25 + index * 0.5);
  const estimate = estimateBeatTempo(beats, Array(19).fill(1.5));
  assert.equal(estimate.bpm, 120);
  assert.equal(estimate.beatInterval, 0.5);
  assert.ok(estimate.confidence >= 0.9);
});

test('peak picking ignores negative logits and retains positive local maxima', () => {
  const logits = new Float32Array(40);
  logits[5] = 1.5;
  logits[20] = 2.5;
  logits[30] = -1;
  assert.deepEqual(pickBeatPeaks(logits).map(Math.round), [5, 20]);
});

const onnxRuntimeAvailable = await import('onnxruntime-node').then(() => true, () => false);

test('the committed Beat This! ONNX file loads and returns both model heads', {
  skip: !onnxRuntimeAvailable && 'Install the opt-in AutoMix runtime with npm run install:automix-runtime.',
}, async () => {
  const modelPath = path.resolve('assets/automix/model_beat_this_final0_q8.onnx');
  const tracker = new BeatTracker({ modelPath, threads: 1 });
  const seconds = 29.9;
  const samples = new Float32Array(Math.floor(BEAT_SAMPLE_RATE * seconds));
  for (let index = 0; index < samples.length; index++) {
    const time = index / BEAT_SAMPLE_RATE;
    const phase = time % 0.5;
    const kick = phase < 0.11
      ? Math.sin(2 * Math.PI * (58 - 26 * phase) * time) * Math.exp(-phase * 28)
      : 0;
    const hat = phase < 0.035 ? 0.18 * Math.sin(2 * Math.PI * 6200 * time) : 0;
    samples[index] = Math.max(-1, Math.min(1, kick * 0.75 + hat));
  }

  try {
    const result = await tracker.analyze(samples);
    assert.equal(result.frameCount, Math.floor(samples.length / 441) + 1);
    assert.ok(Array.isArray(result.beats));
    assert.ok(Array.isArray(result.downbeats));
  } finally {
    await tracker.close();
  }
});
