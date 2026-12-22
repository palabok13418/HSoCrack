import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeYtMusicResults,
  YtMusicClient,
} from '../src/services/ytmusic-client.js';

test('normalizes ytmusicapi song search results into catalogue tracks', () => {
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
  assert.equal(tracks[0].shareUrl, 'https://music.youtube.com/watch?v=abcdefghijk');
});

test('parses mm:ss durations returned by ytmusicapi', () => {
  const [track] = normalizeYtMusicResults([{
    videoId: 'abcdefghijk',
    title: 'Example Song',
    artists: [{ name: 'Example Artist' }],
    duration: '3:42',
  }]);
  assert.equal(track.duration, 222);
});

test('rejects search results without a YouTube video ID', () => {
  assert.deepEqual(normalizeYtMusicResults([{ title: 'No ID', artists: [{ name: 'Artist' }] }]), []);
});

test('does not enable the optional provider unless configured', () => {
  const client = new YtMusicClient();
  assert.equal(client.configured, false);
  assert.equal(client.bridgeEnv().YTMUSIC_OAUTH_JSON, '');
  assert.equal(typeof client.stream, 'undefined', 'catalogue provider must not expose an audio extraction method');
});

test('keeps Google credentials in the private Python bridge environment', () => {
  const client = new YtMusicClient({
    enabled: true,
    oauthJson: '{"access_token":"private"}',
    clientId: 'private-client-id',
    clientSecret: 'private-client-secret',
  });
  const env = client.bridgeEnv();
  assert.equal(client.configured, true);
  assert.equal(env.YTMUSIC_OAUTH_JSON, '{"access_token":"private"}');
  assert.equal(env.YTMUSIC_CLIENT_ID, 'private-client-id');
  assert.equal(env.YTMUSIC_CLIENT_SECRET, 'private-client-secret');
  assert.equal(typeof client.stream, 'undefined');
});
