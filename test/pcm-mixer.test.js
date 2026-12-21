import test from 'node:test';
import assert from 'node:assert/strict';
import { PcmMixer } from '../src/services/pcm-mixer.js';

test('keeps a short in-memory tail and can replay it as decaying delayed reflections', async () => {
  const previous = new PcmMixer();
  previous.on('data', () => {});
  const oldAudio = Buffer.alloc(48_000 * 4 / 10);
  for (let offset = 0; offset + 1 < oldAudio.length; offset += 2) oldAudio.writeInt16LE(8000, offset);
  previous.write(oldAudio);
  const tail = previous.getRecentAudio(300);
  assert.ok(tail?.length);
  assert.ok(tail.length <= 300 * 192);

  const next = new PcmMixer();
  let output;
  next.on('data', (chunk) => { output = chunk; });
  next.enqueueEchoTail(tail, { delaysMs: [0], gains: [0.25] });
  next.write(Buffer.alloc(tail.length));
  await new Promise((resolve) => setImmediate(resolve));
  assert.ok(output?.length);
  assert.ok(output.readInt16LE(0) > 0, 'the first delayed reflection should be audible');
});


test('silences only the outgoing Discord PCM while preserving the internal audio history', async () => {
  const mixer = new PcmMixer();
  mixer.setMuted(true);
  let output = null;
  mixer.on('data', (chunk) => { output = Buffer.from(chunk); });
  const input = Buffer.alloc(192);
  for (let offset = 0; offset + 1 < input.length; offset += 2) input.writeInt16LE(12000, offset);
  mixer.write(input);
  await new Promise((resolve) => setImmediate(resolve));

  assert.ok(output?.length);
  assert.ok(output.every((byte) => byte === 0), 'muted Discord output should contain silence');
  const internalHistory = mixer.getRecentAudio(1);
  assert.equal(internalHistory.readInt16LE(0), 12000, 'internal history should retain the actual music signal');

  mixer.setMuted(false);
  mixer.write(input);
  await new Promise((resolve) => setImmediate(resolve));
  assert.ok(output.some((byte) => byte !== 0), 'unmuting should restore PCM without restarting playback');
});


test('allocates a 1.5 second PCM jitter buffer by default', () => {
  const mixer = new PcmMixer();
  assert.equal(mixer.bufferMilliseconds, 1500);
  assert.equal(mixer.readableHighWaterMark, 288000);
  assert.equal(mixer.writableHighWaterMark, 288000);
  mixer.destroy();
});

test('allows a smaller configured PCM jitter buffer', () => {
  const mixer = new PcmMixer({ bufferMilliseconds: 500 });
  assert.equal(mixer.bufferMilliseconds, 500);
  assert.equal(mixer.readableHighWaterMark, 96000);
  assert.equal(mixer.writableHighWaterMark, 96000);
  mixer.destroy();
});
