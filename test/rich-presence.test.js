import test from 'node:test';
import assert from 'node:assert/strict';
import {
  artworkAt,
  buildBitChordPlayUrl,
  buildTimelineLine,
  formatTimelineTime,
  RichPresenceService,
  buildMusCoverUrl,
  buildSongLinkUrl,
  canvasArtworkMatches,
  extractAppleTrackId,
  tidalVideoCoverUrl,
  youTubeThumbnailFallback,
  resolveAppleCatalogLinks,
} from '../src/services/rich-presence.js';

test('BitChord artwork sizing upgrades YouTube thumbs to maxresdefault', () => {
  assert.equal(
    artworkAt('https://i.ytimg.com/vi/abcdefghijk/hqdefault.jpg?sqp=abc'),
    'https://i.ytimg.com/vi/abcdefghijk/maxresdefault.jpg',
  );
});

test('Google-hosted artwork gets BitChord size hints', () => {
  assert.equal(
    artworkAt('https://lh3.googleusercontent.com/example=s320'),
    'https://lh3.googleusercontent.com/example=s1200',
  );
});

test('YouTube high-resolution cover fallback selects hqdefault', () => {
  assert.equal(
    youTubeThumbnailFallback('https://i.ytimg.com/vi/abcdefghijk/maxresdefault.jpg'),
    'https://i.ytimg.com/vi/abcdefghijk/hqdefault.jpg',
  );
  assert.equal(youTubeThumbnailFallback('https://example.com/cover.jpg'), '');
});

test('Canvas matching folds accents and artist credit separators', () => {
  assert.equal(canvasArtworkMatches(
    { title: 'Crazy in Love', artist: 'Beyonce, Jay-Z', album: 'Dangerously in Love' },
    { title: 'Crazy in Love', artist: 'Beyoncé feat. JAY-Z', album: 'Dangerously in Love' },
  ), true);
});

test('Canvas matching rejects a different title, artist, or known album', () => {
  const request = { title: 'Crazy in Love', artist: 'Beyoncé feat. JAY-Z', album: 'Dangerously in Love' };
  assert.equal(canvasArtworkMatches({ title: 'Baby Boy', artist: 'Beyonce, Jay-Z', album: 'Dangerously in Love' }, request), false);
  assert.equal(canvasArtworkMatches({ title: 'Crazy in Love', artist: 'Another Artist', album: 'Dangerously in Love' }, request), false);
  assert.equal(canvasArtworkMatches({ title: 'Crazy in Love', artist: 'Beyonce, Jay-Z', album: 'B Day' }, request), false);
  assert.equal(canvasArtworkMatches({ title: 'Crazy in Love', artist: 'Beyonce, Jay-Z', album: '' }, request), true);
});

test('validates BitChord-style Tidal video-cover IDs', () => {
  assert.equal(
    tidalVideoCoverUrl('a1-b2-c3-d4-e5'),
    'https://resources.tidal.com/videos/a1/b2/c3/d4/e5/1280x1280.mp4',
  );
  assert.equal(tidalVideoCoverUrl('not-a-tidal-cover'), '');
});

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


test('formats the live timeline clock and clamps progress to the track duration', () => {
  assert.equal(formatTimelineTime(0), '0:00');
  assert.equal(formatTimelineTime(65), '1:05');
  assert.equal(formatTimelineTime(3661), '1:01:01');
  const line = buildTimelineLine(180, 45);
  assert.match(line, /0:45/);
  assert.match(line, /3:00/);
  assert.equal((line.match(/[━●─]/g) || []).length, 16);
  assert.match(buildTimelineLine(180, 500), /3:00/);
});

test('builds a Now Playing payload with artwork, clickable links, buttons, and timeline', () => {
  const service = new RichPresenceService({
    client: {},
    config: {},
    store: { state: {} },
    audio: {},
  });
  const track = { id: 'track-1', title: 'Test Song', artist: 'Test Artist', album: 'Test EP', duration: 180 };
  const links = resolveAppleCatalogLinks(track);
  const payload = service.buildTrackPayload(
    track,
    links,
    'https://images.example/cover.jpg',
    null,
    45,
  );
  assert.equal(payload.embeds[0].data.image.url, 'https://images.example/cover.jpg');
  assert.match(payload.embeds[0].data.url, /^https:\/\//);
  assert.match(payload.embeds[0].data.description, /Test Artist/);
  assert.match(payload.embeds[0].data.description, /Test EP/);
  assert.match(payload.embeds[0].data.description, /0:45/);
  assert.equal(payload.components[0].components.length, 2);
  assert.deepEqual(
    payload.components[0].components.map((button) => button.data.label),
    ['Play in BitChord', 'song.link'],
  );
});


test('tracks elapsed playback time and freezes the timeline while paused', () => {
  const state = { currentStartedAt: 10000, currentPausedAt: null };
  const service = new RichPresenceService({
    client: {},
    config: {},
    store: { state },
    audio: {},
  });
  const track = { duration: 120 };
  assert.equal(service.currentPositionSeconds(track, 45000), 35);
  state.currentPausedAt = 30000;
  assert.equal(service.currentPositionSeconds(track, 45000), 20);
  state.currentPausedAt = null;
  assert.equal(service.currentPositionSeconds(track, 200000), 120);
});
