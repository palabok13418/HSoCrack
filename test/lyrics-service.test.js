import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LYRICS_PROVIDER_ORDER,
  LyricsService,
  parseLrc,
  parseTtml,
  selectLyricFrame,
  formatLyricWords,
} from '../src/services/lyrics-service.js';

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

test('tries the requested providers in the configured strict order', async () => {
  assert.deepEqual(LYRICS_PROVIDER_ORDER, ['lrc.red', 'PaxSenix', 'BiniLyrics', 'BetterLyrics', 'LyricsPlus', 'Unison']);
  const service = new LyricsService();
  const calls = [];
  service.fetchLrcRed = async () => { calls.push('lrc.red'); return null; };
  service.fetchPaxsenix = async () => { calls.push('PaxSenix'); return null; };
  service.fetchBiniLyrics = async () => { calls.push('BiniLyrics'); return null; };
  service.fetchBetterLyrics = async () => { calls.push('BetterLyrics'); return null; };
  service.fetchLyricsPlus = async () => { calls.push('LyricsPlus'); return null; };
  service.fetchUnison = async () => { calls.push('Unison'); return { lines: [{ timeMs: 1000, text: 'Test line', words: [] }], source: 'Unison' }; };
  const result = await service.lookup({ title: 'Song', artist: 'Artist', duration: 180 });
  assert.equal(result.source, 'Unison');
  assert.deepEqual(calls, ['lrc.red', 'PaxSenix', 'BiniLyrics', 'BetterLyrics', 'LyricsPlus', 'Unison']);
});

test('requires a contact email before requesting lrc.red', async () => {
  const service = new LyricsService();
  await assert.rejects(() => service.fetchLrcRed({ title: 'Song', artist: 'Artist', durationSeconds: 180 }), /LRC_RED_CONTACT_EMAIL/);
});

test('requires a PaxSenix API key before making its fallback request', async () => {
  const service = new LyricsService();
  await assert.rejects(() => service.fetchPaxsenix({ title: 'Song', artist: 'Artist' }), /PAXSENIX_API_KEY/);
});
