import test from 'node:test';
import assert from 'node:assert/strict';
import { LyricsService, parseLrc, parseTtml, selectLyricFrame, formatLyricWords } from '../src/services/lyrics-service.js';

test('parses line-synced and word-synced LRC', () => {
  const lines = parseLrc([
    '[ar:Test Artist]',
    '[00:01.00]<00:01.00>Hello <00:01.50>world',
    '[00:03.00]Next line',
  ].join('\n'));
  assert.equal(lines.length, 2);
  assert.equal(lines[0].text, 'Hello world');
  assert.deepEqual(lines[0].words.map((word) => word.text), ['Hello', 'world']);
  assert.equal(lines[0].words[0].startMs, 1000);
  assert.equal(lines[0].words[1].startMs, 1500);
  assert.equal(lines[1].text, 'Next line');
});

test('parses word-timed TTML and joins adjacent syllables into words', () => {
  const lines = parseTtml(
    '<tt><body><div>' +
    '<p begin="1.0" end="2.0">' +
    '<span begin="1.0" end="1.3">Hel</span><span begin="1.3" end="1.5">lo </span>' +
    '<span begin="1.5" end="2.0">world</span></p>' +
    '<p begin="3.0" end="4.0">Next line</p>' +
    '</div></body></tt>',
  );
  assert.equal(lines.length, 2);
  assert.equal(lines[0].text, 'Hello world');
  assert.deepEqual(lines[0].words.map((word) => word.text), ['Hello', 'world']);
  assert.equal(lines[0].words[0].startMs, 1000);
  assert.equal(lines[0].words[0].endMs, 1500);
});

test('selects the active lyric line and marks its active word', () => {
  const lines = parseLrc('[00:01.00]<00:01.00>First <00:01.50>second\n[00:03.00]Next');
  const frame = selectLyricFrame(lines, 1700);
  assert.equal(frame.current.text, 'First second');
  assert.equal(frame.next.text, 'Next');
  const rendered = formatLyricWords(frame.current, 1700);
  assert.match(rendered, /\*\*First\*\*/);
  assert.match(rendered, /__second__/);
});

test('requires a configured authorized provider instead of scraping lyric sites by default', async () => {
  const service = new LyricsService();
  await assert.rejects(() => service.lookup({ title: 'Song', artist: 'Artist' }), /No authorized lyrics provider is configured/);
});
