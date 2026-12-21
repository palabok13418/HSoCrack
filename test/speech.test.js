import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { SpeechService } from '../src/services/speech.js';

function fakeConnection(guildId) {
  return {
    joinConfig: { guildId },
    receiver: { speaking: new EventEmitter() },
  };
}

test('binds separate guild voice receivers without detaching the other server', () => {
  const speech = new SpeechService({ modelPath: './models', onUtterance: async () => {} });
  const first = fakeConnection('guild-one');
  const second = fakeConnection('guild-two');

  speech.bind(first, 'guild-one');
  speech.bind(second, 'guild-two');
  speech.enabledGuilds.add('guild-one');
  speech.enabledGuilds.add('guild-two');

  assert.equal(first.receiver.speaking.listenerCount('start'), 1);
  assert.equal(second.receiver.speaking.listenerCount('start'), 1);
  assert.equal(speech.isEnabled('guild-one'), true);
  assert.equal(speech.isEnabled('guild-two'), true);
  assert.equal(speech.isEnabled('guild-three'), false);

  const replacement = fakeConnection('guild-one');
  speech.bind(replacement, 'guild-one');
  assert.equal(first.receiver.speaking.listenerCount('start'), 0);
  assert.equal(replacement.receiver.speaking.listenerCount('start'), 1);
  assert.equal(second.receiver.speaking.listenerCount('start'), 1);

  speech.close();
  assert.equal(replacement.receiver.speaking.listenerCount('start'), 0);
  assert.equal(second.receiver.speaking.listenerCount('start'), 0);
});

test('keeps a guild enabled while its voice connection is reconnecting', async () => {
  const speech = new SpeechService({ modelPath: './models', onUtterance: async () => {} });
  speech.load = async () => { speech.recognizer = {}; };

  await speech.enable(null, 'guild-one');
  assert.equal(speech.enabled, true);
  assert.equal(speech.isEnabled('guild-one'), true);
  assert.equal(speech.isEnabled('guild-two'), false);

  speech.disable('guild-one');
  assert.equal(speech.enabled, false);
  assert.equal(speech.isEnabled('guild-one'), false);
  speech.close();
});


test('legacy single-connection speech binding remains active when enabled is set directly', () => {
  const speech = new SpeechService({ modelPath: './models', onUtterance: async () => {} });
  const connection = fakeConnection();
  let captures = 0;
  speech.enabled = true;
  speech.recognizer = {};
  speech.capture = () => {
    captures++;
    return Promise.resolve();
  };

  speech.bind(connection);
  connection.receiver.speaking.emit('start', 'member-one');

  assert.equal(captures, 1);
  speech.close();
});
