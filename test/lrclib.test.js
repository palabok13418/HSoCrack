import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LrclibService,
  formatLrclibLyrics,
  splitLyricsIntoPages,
} from '../src/services/lrclib.js';

const record = {
  id: 42,
  trackName: 'Example Song',
  artistName: 'Example Artist',
  albumName: 'Example Album',
  duration: 180,
  instrumental: false,
  plainLyrics: 'First line\nSecond line',
  syncedLyrics: '[00:01.00]First line\n[00:03.00]Second line',
};

test('looks up the current track using LRCLIB metadata and identifies the client', async () => {
  let requestedUrl;
  let userAgent;
  const service = new LrclibService({
    async fetchImpl(url, options) {
      requestedUrl = new URL(url);
      userAgent = options.headers['User-Agent'];
      return new Response(JSON.stringify(record), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    },
  });

  const result = await service.getLyrics({
    title: 'Example Song',
    artist: 'Example Artist',
    album: 'Example Album',
    duration: 180,
  });

  assert.equal(result.id, 42);
  assert.equal(requestedUrl.pathname, '/api/get');
  assert.equal(requestedUrl.searchParams.get('track_name'), 'Example Song');
  assert.equal(requestedUrl.searchParams.get('artist_name'), 'Example Artist');
  assert.equal(requestedUrl.searchParams.get('album_name'), 'Example Album');
  assert.equal(requestedUrl.searchParams.get('duration'), '180');
  assert.match(userAgent, /^HSoCrack\/1\.0/);
});

test('falls back to LRCLIB search when an exact metadata lookup misses', async () => {
  let calls = 0;
  const service = new LrclibService({
    async fetchImpl(url) {
      calls++;
      if (new URL(url).pathname === '/api/get') {
        return new Response('not found', { status: 404 });
      }
      return new Response(JSON.stringify([record]), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    },
  });

  const result = await service.getLyrics({
    title: 'Example Song',
    artist: 'Example Artist',
    duration: 180,
  });

  assert.equal(calls, 2);
  assert.equal(result.id, 42);
});

test('rejects a search result whose duration is too far from the playing track', async () => {
  const service = new LrclibService({
    async fetchImpl(url) {
      if (new URL(url).pathname === '/api/get') {
        return new Response('not found', { status: 404 });
      }
      return new Response(JSON.stringify([{ ...record, duration: 210 }]), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    },
  });

  assert.equal(await service.getLyrics({
    title: 'Example Song',
    artist: 'Example Artist',
    duration: 180,
  }), null);
});

test('prefers synced lyrics and strips timestamps for display', () => {
  assert.equal(formatLrclibLyrics(record), 'First line\nSecond line');
  assert.equal(formatLrclibLyrics({ plainLyrics: 'Plain line\nAnother line' }), 'Plain line\nAnother line');
});

test('splits long lyrics into pages without exceeding the embed description limit', () => {
  const pages = splitLyricsIntoPages(Array.from({ length: 12 }, (_, index) => 'Line ' + index + ' ' + 'x'.repeat(90)).join('\n'), 180);
  assert.ok(pages.length > 1);
  assert.ok(pages.every((page) => page.length <= 180));
});
