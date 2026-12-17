import test from 'node:test';
import assert from 'node:assert/strict';
import { parseTime, formatDuration } from '../src/utils.js';

test('parses seek time formats', () => {
  assert.equal(parseTime('85'), 85);
  assert.equal(parseTime('1:25'), 85);
  assert.equal(parseTime('1:02:03'), 3723);
  assert.equal(parseTime('nope'), null);
});

test('formats track duration', () => {
  assert.equal(formatDuration(85), '1:25');
  assert.equal(formatDuration(3723), '1:02:03');
});
