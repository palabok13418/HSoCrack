import test from 'node:test';
import assert from 'node:assert/strict';
import { stripWakePhrase, parseVoiceCommand } from '../src/services/voice-command-parser.js';

test('recognizes BitChord wake phrase spellings and common speech-to-text substitutions', () => {
  const phrases = [
    'Hey BitChord, play synthwave',
    'BitChord pause',
    'Hey bitch chord pause',
    'Bitch Chord.',
    'Bitch Chord, pause',
    'Bit Coin, pause',
    'Bitcoin skip',
    'Hey, Bit Coin, pause',
    'Bit-Cord, next',
    'Bit Core, queue',
    'Bit Chored, skip',
  ];
  for (const phrase of phrases) {
    assert.ok(stripWakePhrase(phrase), `Expected a BitChord wake match for: ${phrase}`);
  }

  assert.deepEqual(stripWakePhrase('Bit Coin, pause'), { wake: 'bitchord', command: 'pause' });
  assert.deepEqual(stripWakePhrase('Hey Clanker skip'), { wake: 'clanker', command: 'skip' });
  assert.deepEqual(stripWakePhrase('Hey, Clanker skip'), { wake: 'clanker', command: 'skip' });
});

test('does not match BitChord aliases in the middle of ordinary speech', () => {
  assert.equal(stripWakePhrase('I bought Bitcoin yesterday'), null);
  assert.equal(stripWakePhrase('Please play the bit chord sample'), null);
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
