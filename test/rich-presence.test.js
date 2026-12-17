import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildBitChordPlayUrl,
  buildMusCoverUrl,
  buildSongLinkUrl,
  extractAppleTrackId,
  resolveAppleCatalogLinks,
} from '../src/services/rich-presence.js';

test('extracts an Apple Music track ID from a numeric ID or Apple URL', () => {
  assert.equal(extractAppleTrackId('123456789'), '123456789');
  assert.equal(extractAppleTrackId('https://music.apple.com/us/album/example/999999999?i=123456789'), '123456789');
  assert.equal(extractAppleTrackId('https://music.apple.com/us/song/example/123456789'), '123456789');
  assert.equal(extractAppleTrackId('https://music.apple.com/us/album/example/999999999'), '');
  assert.equal(extractAppleTrackId('not-an-apple-link'), '');
});

test('builds song.link from an Apple Music track ID', () => {
  assert.equal(buildSongLinkUrl('123456789'), 'https://song.link/i/123456789');
});

test('uses a direct YouTube Music watch link when BitChord has a YouTube video ID', () => {
  assert.equal(buildBitChordPlayUrl({ videoId: 'abcdefghijk' }), 'https://music.youtube.com/watch?v=abcdefghijk');
});

test('falls back to the BitChord-supported YouTube Music search route', () => {
  assert.equal(
    buildBitChordPlayUrl({ title: 'Test Song', artist: 'Test Artist' }),
    'https://music.youtube.com/search?q=Test%20Song%20Test%20Artist',
  );
});

test('builds the static cover lookup through Mus-API', () => {
  assert.equal(
    buildMusCoverUrl('https://mus-api.example', { title: 'Test Song', artist: 'Test Artist' }),
    'https://mus-api.example/api/cover?title=Test+Song&artist=Test+Artist',
  );
});

test('resolves song, artist, and album links from Apple catalog relationships', () => {
  const links = resolveAppleCatalogLinks(
    { title: 'Test Song', artist: 'Test Artist', album: 'Test EP' },
    { assets: { appleMusic: { trackId: '123456789', albumId: '987654321', appleUrl: 'https://music.apple.com/us/album/test-ep/987654321?i=123456789' } } },
    {
      song: {
        id: '123456789',
        attributes: { artistName: 'Test Artist', albumName: 'Test EP' },
        relationships: {
          artists: { data: [{ id: '111222333', type: 'artists' }] },
          albums: { data: [{ id: '987654321', type: 'albums' }] },
        },
      },
      resources: {
        artists: [{ id: '111222333', type: 'artists', attributes: { url: 'https://music.apple.com/us/artist/test-artist/111222333' } }],
        albums: [{ id: '987654321', type: 'albums', attributes: { url: 'https://music.apple.com/us/album/test-ep/987654321' } }],
      },
    },
  );
  assert.equal(links.trackId, '123456789');
  assert.equal(links.songUrl, 'https://music.apple.com/us/album/test-ep/987654321?i=123456789');
  assert.equal(links.artistUrl, 'https://music.apple.com/us/artist/test-artist/111222333');
  assert.equal(links.albumUrl, 'https://music.apple.com/us/album/test-ep/987654321');
});

test('prefers an exact Apple Music URL supplied by the addon', () => {
  const links = resolveAppleCatalogLinks({
    title: 'Test Song',
    artist: 'Test Artist',
    appleUrl: 'https://music.apple.com/us/song/test-song/123456789',
  });
  assert.equal(links.trackId, '123456789');
  assert.equal(links.songUrl, 'https://music.apple.com/us/song/test-song/123456789');
});
