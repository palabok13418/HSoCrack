import test from 'node:test';
import assert from 'node:assert/strict';
import { pcm16ToFloat32 } from '../src/services/speech.js';

test('converts signed 16-bit little-endian PCM to normalized float audio', () => {
  const input = Buffer.alloc(6);
  input.writeInt16LE(0, 0);
  input.writeInt16LE(16384, 2);
  input.writeInt16LE(-32768, 4);

  const output = pcm16ToFloat32(input);
  assert.equal(output.length, 3);
  assert.equal(output[0], 0);
  assert.equal(output[1], 0.5);
  assert.equal(output[2], -1);
});
