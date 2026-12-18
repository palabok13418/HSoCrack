import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { pcm16ToFloat32, SpeechService } from '../src/services/speech.js';
import { wavToDiscordPcm } from '../src/services/audio-player.js';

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


function makePcmWav(samples, sampleRate = 16000) {
  const data = Buffer.alloc(samples.length * 2);
  samples.forEach((sample, index) => data.writeInt16LE(sample, index * 2));
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + data.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36);
  header.writeUInt32LE(data.length, 40);
  return Buffer.concat([header, data]);
}

test('converts mono TTS WAV to 48 kHz stereo Discord PCM', () => {
  const pcm = wavToDiscordPcm(makePcmWav([1000, -1000]));
  assert.equal(pcm.length, 6 * 4);
  assert.equal(pcm.readInt16LE(0), 1000);
  assert.equal(pcm.readInt16LE(2), 1000);
  assert.equal(pcm.readInt16LE(pcm.length - 4), -1000);
  assert.equal(pcm.readInt16LE(pcm.length - 2), -1000);
});

test('rejects invalid TTS WAV data', () => {
  assert.throws(() => wavToDiscordPcm(Buffer.from('not a wav')), /invalid WAV/i);
});


test('serializes speech captures and removes receive-stream listeners after capture', async () => {
  const speaking = new EventEmitter();
  const subscriptions = new Map();
  let subscribeCalls = 0;
  const receiver = {
    speaking,
    subscribe(userId) {
      subscribeCalls += 1;
      if (!subscriptions.has(userId)) {
        const stream = new PassThrough();
        stream.once('close', () => subscriptions.delete(userId));
        subscriptions.set(userId, stream);
      }
      return subscriptions.get(userId);
    },
  };
  const connection = { receiver };
  const service = new SpeechService({ modelPath: '', onUtterance: async () => {} });
  service.enabled = true;
  service.recognizer = {};
  service.bind(connection);

  const firstCapture = service.capture(connection, 'member-1');
  const duplicateCapture = service.capture(connection, 'member-1');

  assert.equal(subscribeCalls, 1, 'only one receive subscription should be opened per user');
  const receiveStream = subscriptions.get('member-1');
  assert.equal(receiveStream.listenerCount('error'), 1, 'the shared receive stream should have one error listener');

  receiveStream.end();
  await Promise.all([firstCapture, duplicateCapture]);

  assert.equal(receiveStream.listenerCount('error'), 0, 'receive-stream error listeners should be removed after capture');
  assert.equal(subscriptions.has('member-1'), false, 'the ended stream should leave the receiver subscription map before capture unlocks');
  assert.equal(service.activeCaptures.size, 0, 'the per-user capture lock should be released');
  assert.equal(speaking.listenerCount('start'), 1);

  service.close();
  assert.equal(speaking.listenerCount('start'), 0, 'closing speech recognition should detach the speaking handler');
});
