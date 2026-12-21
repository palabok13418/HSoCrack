import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { waitForFirstAudioChunk } from '../src/services/audio-player.js';

function fakeChild() {
  const child = new EventEmitter();
  child.stdout = new PassThrough();
  child.exitCode = null;
  child.killed = false;
  child.kill = (signal) => {
    child.killed = true;
    child.signal = signal;
    return true;
  };
  return child;
}

test('waitForFirstAudioChunk returns and pauses after the first PCM chunk', async () => {
  const child = fakeChild();
  const pending = waitForFirstAudioChunk(child, { timeoutMs: 100, label: 'test decoder' });
  const pcm = Buffer.from([1, 2, 3, 4]);
  child.stdout.write(pcm);

  const firstChunk = await pending;
  assert.deepEqual(firstChunk, pcm);
  assert.equal(child.stdout.isPaused(), true);
  assert.equal(child.killed, false);
  child.stdout.destroy();
});

test('waitForFirstAudioChunk kills a decoder that never produces audio', async () => {
  const child = fakeChild();

  await assert.rejects(
    waitForFirstAudioChunk(child, { timeoutMs: 5, label: 'test decoder' }),
    /Timed out waiting for audio/,
  );

  assert.equal(child.killed, true);
  assert.equal(child.signal, 'SIGKILL');
  child.stdout.destroy();
});

test('waitForFirstAudioChunk does not kill a decoder that already exited', async () => {
  const child = fakeChild();
  const pending = waitForFirstAudioChunk(child, { timeoutMs: 100, label: 'test decoder' });
  child.emit('close', 1, 'SIGTERM');

  await assert.rejects(pending, /exited before producing audio/);
  assert.equal(child.killed, false);
  child.stdout.destroy();
});


test('waitForBufferedAudio accumulates a stable PCM prebuffer before resolving', async () => {
  const { waitForBufferedAudio } = await import('../src/services/audio-player.js');
  const child = fakeChild();
  const pending = waitForBufferedAudio(child, { targetBytes: 8, timeoutMs: 100, label: 'test decoder' });
  child.stdout.write(Buffer.from([1, 2, 3, 4]));
  child.stdout.write(Buffer.from([5, 6, 7, 8]));

  const buffered = await pending;
  assert.deepEqual(buffered, Buffer.from([1, 2, 3, 4, 5, 6, 7, 8]));
  assert.equal(child.stdout.isPaused(), true);
  child.stdout.destroy();
});

test('waitForBufferedAudio rejects when the decoder closes before the target buffer', async () => {
  const { waitForBufferedAudio } = await import('../src/services/audio-player.js');
  const child = fakeChild();
  const pending = waitForBufferedAudio(child, { targetBytes: 16, timeoutMs: 100, label: 'test decoder' });
  child.stdout.write(Buffer.from([1, 2, 3, 4]));
  child.emit('close', 1, 'SIGTERM');

  await assert.rejects(pending, /exited before the audio buffer was ready/);
  child.stdout.destroy();
});
