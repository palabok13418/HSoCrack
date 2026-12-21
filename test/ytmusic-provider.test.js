import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildYtDlpArgs,
  normalizeYtMusicResults,
  YtMusicClient,
} from '../src/services/ytmusic-client.js';

test('normalizes ytmusicapi song search results into HSoCrack tracks', () => {
  const tracks = normalizeYtMusicResults([{
    videoId: 'abcdefghijk',
    title: 'Example Song',
    artists: [{ name: 'Example Artist' }, { name: 'Guest Artist' }],
    album: { name: 'Example Album' },
    duration_seconds: '213',
    thumbnails: [{ url: 'https://img.example/small.jpg' }, { url: 'https://img.example/large.jpg' }],
  }]);
  assert.equal(tracks.length, 1);
  assert.equal(tracks[0].id, 'ytmusic:abcdefghijk');
  assert.equal(tracks[0].artist, 'Example Artist, Guest Artist');
  assert.equal(tracks[0].duration, 213);
  assert.equal(tracks[0].artwork, 'https://img.example/large.jpg');
  assert.equal(tracks[0]._catalogProvider, 'ytmusic');
});

test('rejects search results without a YouTube video ID', () => {
  assert.deepEqual(normalizeYtMusicResults([{ title: 'No video ID', artists: [{ name: 'Artist' }] }]), []);
});

test('builds yt-dlp extraction args without a shell and supports private auth inputs', () => {
  const args = buildYtDlpArgs({ id: 'ytmusic:abcdefghijk', videoId: 'abcdefghijk' }, {
    cookiesFile: '/private/youtube-cookies.txt',
    poToken: 'private-po-token',
  });
  assert.ok(args.includes('--no-playlist'));
  assert.ok(args.includes('--get-url'));
  assert.ok(args.includes('--cookies'));
  assert.ok(args.includes('/private/youtube-cookies.txt'));
  assert.ok(args.includes('--extractor-args'));
  assert.ok(args.some((value) => value.includes('web_music.gvs+private-po-token')));
  assert.equal(args.at(-1), 'https://music.youtube.com/watch?v=abcdefghijk');
});

test('does not enable the YouTube Music provider unless explicitly enabled', () => {
  const client = new YtMusicClient();
  assert.equal(client.configured, false);
  assert.deepEqual(client.bridgeEnv().YTMUSIC_OAUTH_JSON, '');
});

test('supports a configured optional YouTube Music provider without exposing its credentials', () => {
  const client = new YtMusicClient({
    enabled: true,
    oauthJson: '{"access_token":"private"}',
    clientId: 'private-client-id',
    clientSecret: 'private-client-secret',
  });
  assert.equal(client.configured, true);
  assert.equal(client.bridgeEnv().YTMUSIC_OAUTH_JSON, '{"access_token":"private"}');
});
