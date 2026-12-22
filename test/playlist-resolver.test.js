import test from 'node:test';
import assert from 'node:assert/strict';
import {
  identifyPlaylistProvider,
  parseAppleMusicPlaylistPage,
  PlaylistResolver,
  shufflePlaylistTail,
} from '../src/services/playlist-resolver.js';

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

test('recognizes supported Spotify, Apple Music, Tidal, and YouTube Music playlist links', () => {
  assert.deepEqual(
    identifyPlaylistProvider('https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M?si=abc'),
    {
      provider: 'Spotify',
      url: 'https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M?si=abc',
      id: '37i9dQZF1DXcBWIGoYBM5M',
    },
  );
  assert.equal(
    identifyPlaylistProvider('https://music.apple.com/us/playlist/favorites/pl.u-12345').storefront,
    'us',
  );
  assert.equal(
    identifyPlaylistProvider('https://open.spotify.com/intl-en/playlist/37i9dQZF1DXcBWIGoYBM5M').id,
    '37i9dQZF1DXcBWIGoYBM5M',
  );
  assert.throws(() => identifyPlaylistProvider('https://open.spotify.com/intl-en'), /Unsupported playlist link/);
  assert.equal(
    identifyPlaylistProvider('https://tidal.com/browse/playlist/01234567-89ab-cdef-0123-456789abcdef').provider,
    'Tidal',
  );
  assert.equal(
    identifyPlaylistProvider('https://music.youtube.com/playlist?list=PL12345678').id,
    'PL12345678',
  );
});

test('rejects non-HTTPS and unsupported playlist URLs', () => {
  assert.throws(() => identifyPlaylistProvider('http://open.spotify.com/playlist/abc'), /HTTPS/);
  assert.throws(() => identifyPlaylistProvider('https://example.com/playlist/abc'), /Unsupported playlist link/);
});

test('shuffles only the supplied playlist tail without dropping duplicates', () => {
  const tracks = ['one', 'two', 'two', 'three'];
  const shuffled = shufflePlaylistTail(tracks, () => 0);
  assert.deepEqual(shuffled, ['two', 'two', 'three', 'one']);
  assert.equal(shuffled.length, tracks.length);
  assert.equal(shuffled.filter((track) => track === 'two').length, 2);
});

test('resolves Spotify short links before reading playlist metadata', async () => {
  let requestedUrl = '';
  const resolver = new PlaylistResolver({
    fetchImpl: async (url, options) => {
      assert.equal(String(url), 'https://spotify.link/short');
      assert.equal(options.method, 'GET');
      assert.equal(options.redirect, 'follow');
      return {
        url: 'https://open.spotify.com/intl-en/playlist/1234567890',
        body: { async cancel() {} },
      };
    },
    spotifyClientFactory: () => ({
      async getDetails(url) {
        requestedUrl = url;
        return { preview: { title: 'Short Link Playlist' }, tracks: [{ name: 'Song', artist: 'Artist' }] };
      },
    }),
  });

  const playlist = await resolver.resolve('https://spotify.link/short');
  assert.equal(requestedUrl, 'https://open.spotify.com/intl-en/playlist/1234567890');
  assert.equal(playlist.title, 'Short Link Playlist');
});
test('reads Spotify playlist metadata through the Spotify URL info client', async () => {
  let requestedUrl = '';
  const resolver = new PlaylistResolver({
    fetchImpl: async () => { throw new Error('the injected Spotify client should handle this test'); },
    spotifyClientFactory: () => ({
      async getDetails(url) {
        requestedUrl = url;
        return {
          preview: { title: 'Test Spotify Mix' },
          tracks: [
            { name: 'First Song', artist: 'First Artist', duration: 201000, uri: 'spotify:track:first' },
            { name: 'Second Song', artist: 'Second Artist', duration: 180000, uri: 'spotify:track:second' },
          ],
        };
      },
    }),
  });

  const playlist = await resolver.resolve('https://open.spotify.com/playlist/1234567890', { limit: 2 });
  assert.equal(requestedUrl, 'https://open.spotify.com/playlist/1234567890');
  assert.equal(playlist.provider, 'Spotify');
  assert.equal(playlist.title, 'Test Spotify Mix');
  assert.deepEqual(playlist.tracks.map((track) => [track.title, track.artist, track.durationSeconds]), [
    ['First Song', 'First Artist', 201],
    ['Second Song', 'Second Artist', 180],
  ]);
});

test('reads Apple Music tracks from the public playlist page without a developer token', async () => {
  const requests = [];
  const pagePayload = {
    data: [{
      data: {
        sections: [
          {
            itemKind: 'containerDetailHeaderLockup',
            items: [{ title: 'Apple Public Playlist' }],
          },
          {
            itemKind: 'trackLockup',
            items: [
              {
                title: 'Apple One',
                artistName: 'Artist One',
                duration: 195000,
                contentDescriptor: { identifiers: { storeAdamID: 'apple-one' } },
              },
              {
                title: 'Apple Two',
                subtitleLinks: [{ title: 'Artist Two' }],
                tertiaryLinks: [{ title: 'Album Two' }],
                duration: 185000,
                contentDescriptor: { identifiers: { storeAdamID: 'apple-two' } },
              },
            ],
          },
        ],
      },
    }],
  };
  const html = '<!doctype html><html><head><meta property="og:title" content="Apple Public Playlist - Apple Music"></head><body>' +
    '<script type="application/json" id="serialized-server-data">' + JSON.stringify(pagePayload) + '</script>' +
    '</body></html>';
  const resolver = new PlaylistResolver({
    fetchImpl: async (url, options) => {
      requests.push({ url: String(url), options });
      return {
        ok: true,
        status: 200,
        url: String(url),
        async text() { return html; },
      };
    },
  });

  const playlist = await resolver.resolve('https://music.apple.com/us/playlist/test/pl.u-12345', { limit: 10 });
  assert.equal(playlist.title, 'Apple Public Playlist');
  assert.equal(playlist.totalCount, 2);
  assert.equal(playlist.truncated, false);
  assert.deepEqual(playlist.tracks.map((track) => [track.title, track.artist, track.durationSeconds, track.sourceId]), [
    ['Apple One', 'Artist One', 195, 'apple-one'],
    ['Apple Two', 'Artist Two', 185, 'apple-two'],
  ]);
  assert.equal(requests.length, 1);
  assert.equal(requests[0].url, 'https://music.apple.com/us/playlist/test/pl.u-12345');
  assert.equal(requests[0].options.redirect, 'follow');
  assert.equal(requests[0].options.headers.accept.includes('text/html'), true);
});

test('parses public Apple Music playlist JSON with the Apple page title as fallback', () => {
  const html = '<meta content="Fallback Playlist - Apple Music" property="og:title">' +
    '<script id="serialized-server-data">' + JSON.stringify({
      data: [{
        data: {
          sections: [{
            itemKind: 'trackLockup',
            items: [{
              title: 'Fallback Song',
              artistName: 'Fallback Artist',
              duration: 212000,
            }],
          }],
        },
      }],
    }) + '</script>';
  const playlist = parseAppleMusicPlaylistPage(html);
  assert.equal(playlist.title, 'Fallback Playlist');
  assert.equal(playlist.tracks[0].title, 'Fallback Song');
  assert.equal(playlist.tracks[0].durationSeconds, 212);
});

test('reports when an Apple Music page does not expose public playlist track data', async () => {
  const resolver = new PlaylistResolver({
    fetchImpl: async (url) => ({
      ok: true,
      status: 200,
      url: String(url),
      async text() { return '<html><title>Playlist</title></html>'; },
    }),
  });
  await assert.rejects(
    resolver.resolve('https://music.apple.com/us/playlist/private/pl.u-private'),
    /public page did not include its playlist data/,
  );
});

test('stops an Apple Music public playlist if its page redirects off Apple Music', async () => {
  const resolver = new PlaylistResolver({
    fetchImpl: async () => ({
      ok: true,
      status: 200,
      url: 'https://example.com/redirected',
      async text() { return '<html></html>'; },
    }),
  });
  await assert.rejects(
    resolver.resolve('https://music.apple.com/us/playlist/test/pl.u-test'),
    /unexpected website/,
  );
});

test('reads a Tidal playlist and normalizes its tracks', async () => {
  let requestBody;
  const resolver = new PlaylistResolver({
    fetchImpl: async (url, options) => {
      assert.equal(String(url), 'https://gqlapi.tidal.com/');
      requestBody = JSON.parse(options.body);
      return jsonResponse({
        data: {
          playlist: {
            title: 'Tidal Test Playlist',
            numberOfTracks: 1,
            tracks: [{
              id: 987,
              title: 'Tidal Song',
              duration: 222,
              artists: [{ name: 'Tidal Artist' }],
            }],
          },
        },
      });
    },
  });

  const playlist = await resolver.resolve('https://tidal.com/browse/playlist/01234567-89ab-cdef-0123-456789abcdef');
  assert.equal(playlist.title, 'Tidal Test Playlist');
  assert.deepEqual(playlist.tracks.map((track) => [track.title, track.artist, track.durationSeconds]), [
    ['Tidal Song', 'Tidal Artist', 222],
  ]);
  assert.equal(requestBody.variables.countryCode, 'US');
});

test('reads YouTube Music playlists across continuation pages', async () => {
  const secondPage = {
    header: { title: { toString: () => 'YouTube Test Playlist' } },
    items: [{
      item_type: 'song',
      id: 'yt-two',
      title: 'YouTube Two',
      artists: [{ name: 'Artist Two' }],
      duration: { seconds: 180 },
    }],
    has_continuation: false,
  };
  const firstPage = {
    header: { title: { toString: () => 'YouTube Test Playlist' } },
    items: [{
      item_type: 'song',
      id: 'yt-one',
      title: 'YouTube One',
      artists: [{ name: 'Artist One' }],
      duration: { seconds: 200 },
    }],
    has_continuation: true,
    async getContinuation() { return secondPage; },
  };
  const resolver = new PlaylistResolver({
    fetchImpl: globalThis.fetch,
    youtubeClientFactory: async () => ({
      music: { async getPlaylist(id) { assert.equal(id, 'PL12345678'); return firstPage; } },
    }),
  });

  const playlist = await resolver.resolve('https://music.youtube.com/playlist?list=PL12345678');
  assert.equal(playlist.title, 'YouTube Test Playlist');
  assert.deepEqual(playlist.tracks.map((track) => [track.title, track.artist]), [
    ['YouTube One', 'Artist One'],
    ['YouTube Two', 'Artist Two'],
  ]);
});
