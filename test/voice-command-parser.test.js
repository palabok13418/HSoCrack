import test from 'node:test';
import assert from 'node:assert/strict';
import { stripWakePhrase, parseVoiceCommand } from '../src/services/voice-command-parser.js';

test('accepts only the Hey Bit wake phrase at the beginning of an utterance', () => {
  assert.deepEqual(stripWakePhrase('Hey Bit, pause'), { wake: 'hey-bit', command: 'pause' });
  assert.deepEqual(stripWakePhrase('Hey, Bit resume'), { wake: 'hey-bit', command: 'resume' });
  assert.deepEqual(stripWakePhrase('Hey Bit'), { wake: 'hey-bit', command: '' });
  assert.equal(stripWakePhrase('Hey BitChord, pause'), null);
  assert.equal(stripWakePhrase('Hey Clanker pause'), null);
  assert.equal(stripWakePhrase('I said hey bit earlier'), null);
});

test('parses the new voice command set', () => {
  assert.deepEqual(parseVoiceCommand('play Blinding Lights'), { action: 'play', query: 'Blinding Lights' });
  assert.deepEqual(parseVoiceCommand('pause'), { action: 'pause' });
  assert.deepEqual(parseVoiceCommand('resume'), { action: 'resume' });
  assert.deepEqual(parseVoiceCommand('previous'), { action: 'previous' });
  assert.deepEqual(parseVoiceCommand('stop'), { action: 'stop' });
  assert.deepEqual(parseVoiceCommand('shuffle'), { action: 'shuffle' });
  assert.deepEqual(parseVoiceCommand('seek to 1:25'), { action: 'seek', time: '1:25' });
  assert.deepEqual(parseVoiceCommand('loop queue'), { action: 'loop', mode: 'queue' });
  assert.deepEqual(parseVoiceCommand('loop'), { action: 'loop', mode: 'track' });
  assert.deepEqual(parseVoiceCommand('end everything'), { action: 'end-everything' });
  assert.deepEqual(parseVoiceCommand('start party'), { action: 'party-create' });
  assert.deepEqual(parseVoiceCommand('end party'), { action: 'party-end' });
  assert.deepEqual(parseVoiceCommand('save'), { action: 'save' });
  assert.deepEqual(parseVoiceCommand('status'), { action: 'status' });
});
