import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeMusicFeatures,
  harmonicCompatibility,
} from '../src/services/music-analysis.js';

test('estimates tonal and vocal-band features from a decoded mono excerpt', async () => {
  const sampleRate = 22_050;
  const samples = new Float32Array(sampleRate * 12);
  const frequencies = [130.81, 164.81, 196.00, 261.63, 329.63, 392.00];
  for (let index = 0; index < samples.length; index++) {
    const time = index / sampleRate;
    let sample = 0;
    for (let note = 0; note < frequencies.length; note++) {
      sample += (0.18 / (1 + note * 0.25)) *
        Math.sin(2 * Math.PI * frequencies[note] * time);
    }
    samples[index] = sample;
  }
  const features = await analyzeMusicFeatures(samples);
  assert.equal(typeof features.key, 'string');
  assert.ok(Number.isFinite(features.keyConfidence));
  assert.ok(features.keyConfidence >= 0 && features.keyConfidence <= 0.98);
  assert.ok(features.vocalBandActivity >= 0 && features.vocalBandActivity <= 1);
  assert.ok(features.midrangeShare >= 0 && features.midrangeShare <= 1);
  assert.equal('confidence' in features, false, 'music features must not overwrite Beat This beat confidence');
});

test('treats relative major/minor and neighboring Camelot keys as compatible', () => {
  const cMajor = { keyConfidence: 0.8, camelot: 8, mode: 'major' };
  const aMinor = { keyConfidence: 0.8, camelot: 8, mode: 'minor' };
  const gMajor = { keyConfidence: 0.8, camelot: 9, mode: 'major' };
  assert.equal(harmonicCompatibility(cMajor, aMinor).relation, 'relative major/minor');
  assert.equal(harmonicCompatibility(cMajor, gMajor).relation, 'neighboring Camelot key');
  assert.equal(harmonicCompatibility(cMajor, { keyConfidence: 0.01 }).known, false);
});
