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
