import test from 'node:test';
import assert from 'node:assert/strict';
import { buildRpcActivity } from '../companion/discord-ipc.js';
import { bearerTokenMatches, RpcFeedServer } from '../src/services/rpc-feed.js';

test('builds a Discord Listening activity with track fields, artwork, links, and timestamps', () => {
  const now = 1_800_000_000_000;
  const activity = buildRpcActivity({
    playing: true,
    title: 'Test Song',
    artist: 'Test Artist',
    album: 'Test Album',
    duration: 200,
    positionSeconds: 50,
    coverUrl: 'https://images.example/cover.jpg',
    songLinkUrl: 'https://song.link/i/123456789',
    playUrl: 'https://music.youtube.com/watch?v=abcdefghijk',
    albumUrl: 'https://music.apple.com/us/album/example/987654321',
  }, now);

  assert.equal(activity.type, 2);
  assert.equal(activity.details, 'Test Song');
  assert.equal(activity.state, 'Test Artist · Test Album');
  assert.equal(activity.details_url, 'https://song.link/i/123456789');
  assert.equal(activity.state_url, 'https://music.youtube.com/watch?v=abcdefghijk');
  assert.equal(activity.assets.large_image, 'https://images.example/cover.jpg');
  assert.equal(activity.assets.large_url, 'https://music.apple.com/us/album/example/987654321');
  assert.equal(activity.timestamps.start, Math.floor(now / 1000) - 50);
  assert.equal(activity.timestamps.end - activity.timestamps.start, 200);
  assert.equal(activity.buttons, undefined);
});

test('paused presence preserves the exact elapsed position', () => {
  const now = 1_800_000_000_000;
  const activity = buildRpcActivity({
    playing: true,
    paused: true,
    title: 'Paused Song',
    artist: 'Artist',
    duration: 180,
    positionSeconds: 42,
  }, now);
  assert.equal(activity.state, 'Artist · Paused');
  assert.equal(activity.timestamps.start, Math.floor(now / 1000) - 42);
  assert.equal(activity.timestamps.end - activity.timestamps.start, 180);
});

test('idle playback clears the profile activity', () => {
  assert.equal(buildRpcActivity({ playing: false }), null);
});

test('RPC feed authentication requires an exact Bearer token', () => {
  const token = 'a'.repeat(64);
  assert.equal(bearerTokenMatches('Bearer ' + token, token), true);
  assert.equal(bearerTokenMatches('Bearer ' + 'b'.repeat(64), token), false);
  assert.equal(bearerTokenMatches(token, token), false);
  assert.equal(bearerTokenMatches(undefined, token), false);
});

test('RPC feed serves protected playback state and rejects missing credentials', async () => {
  const token = 'c'.repeat(64);
  const feed = new RpcFeedServer({
    presence: { getCompanionState: () => ({ ok: true, applicationId: '123456789012345678', playing: false }) },
    token,
    host: '127.0.0.1',
    port: 0,
  });
  const address = await feed.start();
  try {
    const url = 'http://127.0.0.1:' + address.port + '/rpc/state';
    const denied = await fetch(url);
    assert.equal(denied.status, 401);
    const allowed = await fetch(url, { headers: { authorization: 'Bearer ' + token } });
    assert.equal(allowed.status, 200);
    const json = await allowed.json();
    assert.equal(json.applicationId, '123456789012345678');
    assert.equal(json.playing, false);
  } finally {
    await feed.close();
  }
});
