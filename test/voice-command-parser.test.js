import test from 'node:test';
import assert from 'node:assert/strict';
import { stripWakePhrase, parseVoiceCommand } from '../src/services/voice-command-parser.js';

test('recognizes all configured wake phrases', () => {
  assert.deepEqual(stripWakePhrase('Hey BitChord, play synthwave'), { wake: 'bitchord', command: 'play synthwave' });
  assert.deepEqual(stripWakePhrase('BitChord pause'), { wake: 'bitchord', command: 'pause' });
  assert.deepEqual(stripWakePhrase('Hey bitch chord pause'), { wake: 'bitchord', command: 'pause' });
  assert.deepEqual(stripWakePhrase('Bitch Chord.'), { wake: 'bitchord', command: '' });
  assert.deepEqual(stripWakePhrase('Bitch Chord, pause'), { wake: 'bitchord', command: 'pause' });
  assert.deepEqual(stripWakePhrase('Hey Clanker skip'), { wake: 'clanker', command: 'skip' });
});

test('does not treat Clanker without Hey as a wake phrase', () => {
  assert.equal(stripWakePhrase('Clanker pause'), null);
});

test('parses spoken playback commands', () => {
  assert.deepEqual(parseVoiceCommand('play Blinding Lights'), { action: 'play', query: 'Blinding Lights' });
  assert.deepEqual(parseVoiceCommand('pause'), { action: 'pause' });
  assert.deepEqual(parseVoiceCommand('skip this song'), { action: 'skip' });
  assert.deepEqual(parseVoiceCommand('seek to 1:25'), { action: 'seek', time: '1:25' });
});

test('parses party-create and party-end phrases', () => {
  assert.equal(parseVoiceCommand('create a party').action, 'party-create');
  assert.equal(parseVoiceCommand('start party').action, 'party-create');
  assert.equal(parseVoiceCommand('end the party').action, 'party-end');
});
