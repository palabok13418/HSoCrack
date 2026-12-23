import test from 'node:test';
import assert from 'node:assert/strict';
import { PRONOUN_OPTIONS, TEXT_COLOR_OPTIONS, parsePronounInput } from '../src/discord/roles-panel.js';

test('accepts supported pronouns separated by slashes, up to four', () => {
  assert.deepEqual(parsePronounInput('he/him'), ['he', 'him']);
  assert.deepEqual(parsePronounInput('SHE / her / They'), ['she', 'her', 'they']);
  assert.deepEqual(parsePronounInput('Elation'), ['Elation']);
  assert.deepEqual(parsePronounInput('Nothing'), ['Nothing']);
  assert.deepEqual(parsePronounInput('he/him/she/her'), ['he', 'him', 'she', 'her']);
});

test('rejects unsupported, duplicated, empty, and more than four entries', () => {
  for (const input of ['', 'he//him', 'he /', 'ze/zir', 'he/he', 'he/him/she/her/they']) {
    assert.throws(() => parsePronounInput(input));
  }
});

test('Nothing is an exclusive selection', () => {
  assert.throws(() => parsePronounInput('Nothing/he'), /by itself/);
});

test('provides the rainbow colors in spectrum order', () => {
  assert.deepEqual(TEXT_COLOR_OPTIONS.map((item) => item.name),
    ['Red', 'Orange', 'Yellow', 'Green', 'Blue', 'Indigo', 'Violet']);
  assert.deepEqual(PRONOUN_OPTIONS, ['he', 'him', 'she', 'her', 'they', 'them', 'Elation', 'Nothing']);
});
