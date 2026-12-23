import test from 'node:test';
import assert from 'node:assert/strict';
import { PRONOUN_OPTIONS, TEXT_COLOR_OPTIONS, parsePronounInput } from '../src/discord/roles-panel.js';

test('accepts combined pronoun roles separated by commas, up to four', () => {
  assert.deepEqual(parsePronounInput('he/him'), ['he/him']);
  assert.deepEqual(parsePronounInput('SHE/HER, They/Them'), ['she/her', 'they/them']);
  assert.deepEqual(parsePronounInput('Elation'), ['Elation']);
  assert.deepEqual(parsePronounInput('Nothing'), ['Nothing']);
  assert.deepEqual(parsePronounInput('he/him, she/her, they/them, Elation'),
    ['he/him', 'she/her', 'they/them', 'Elation']);
});

test('rejects unsupported, duplicated, empty, and more than four entries', () => {
  for (const input of ['', 'he/him,,they/them', 'he/him,', 'ze/zir', 'he/him, HE/HIM',
    'he/him, she/her, they/them, Elation, Nothing']) {
    assert.throws(() => parsePronounInput(input));
  }
});

test('Nothing is an exclusive selection', () => {
  assert.throws(() => parsePronounInput('Nothing, he/him'), /by itself/);
});

test('uses the intended role labels and provides the rainbow colors in spectrum order', () => {
  assert.deepEqual(PRONOUN_OPTIONS, ['he/him', 'she/her', 'they/them', 'Elation', 'Nothing']);
  assert.deepEqual(TEXT_COLOR_OPTIONS.map((item) => item.name),
    ['Red', 'Orange', 'Yellow', 'Green', 'Blue', 'Indigo', 'Violet']);
});
