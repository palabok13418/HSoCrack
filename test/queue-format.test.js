import test from 'node:test';
import assert from 'node:assert/strict';
import { formatQueueMessage } from '../src/utils.js';

test('shows the current track and upcoming songs in queue order', () => {
  const message = formatQueueMessage(
    { title: 'Current Song', artist: 'Current Artist', duration: 185 },
    [
      { title: 'Next Song', artist: 'Next Artist', duration: 210 },
      { title: 'Later Song', artist: 'Later Artist', duration: 190 },
    ],
  );

  assert.match(message, /Now playing/);
  assert.ok(message.includes('\\n'), 'queue entries should be separated by real newlines');
  assert.match(message, /Current Song — Current Artist • 3:05/);
  assert.match(message, /Up next — 2 songs/);
  assert.match(message, /1\. Next Song — Next Artist • 3:30/);
  assert.match(message, /2\. Later Song — Later Artist • 3:10/);
});

test('handles an empty player and queue', () => {
  const message = formatQueueMessage(null, []);
  assert.match(message, /Nothing is currently playing/);
  assert.match(message, /No upcoming songs/);
});

test('limits long queues to 20 entries and reports the remaining count', () => {
  const queue = Array.from({ length: 28 }, (_, index) => ({
    title: `Song ${index + 1}`,
    artist: 'Artist',
    duration: 180,
  }));
  const message = formatQueueMessage(null, queue);

  assert.match(message, /Up next — 28 songs/);
  assert.match(message, /20\. Song 20 — Artist/);
  assert.match(message, /…and 8 more/);
  assert.doesNotMatch(message, /21\. Song 21/);
});
