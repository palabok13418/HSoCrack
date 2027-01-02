import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, verify } from 'node:crypto';

import { createAppleMusicDeveloperToken, createWebServer, WebStore } from '../src/web/server.js';

async function listen(server) {
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  return 'http://127.0.0.1:' + server.address().port;
}

test('Apple Music developer token is a verifiable short-lived ES256 JWT', () => {
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const privatePem = privateKey.export({ type: 'pkcs8', format: 'pem' });
  const publicPem = publicKey.export({ type: 'spki', format: 'pem' });
  const now = 1_800_000_000_000;
  const token = createAppleMusicDeveloperToken({
    APPLE_MUSIC_TEAM_ID: 'TEAMID1234',
    APPLE_MUSIC_KEY_ID: 'KEYID12345',
    APPLE_MUSIC_PRIVATE_KEY: privatePem,
  }, now);
  const parts = token.split('.');
  assert.equal(parts.length, 3);
  const header = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
  const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
  assert.deepEqual(header, { alg: 'ES256', kid: 'KEYID12345', typ: 'JWT' });
  assert.equal(payload.iss, 'TEAMID1234');
  assert.equal(payload.iat, Math.floor(now / 1000));
  assert.equal(payload.exp, payload.iat + 3600);
  const signature = Buffer.from(parts[2], 'base64url');
  assert.equal(signature.length, 64);
  assert.equal(
    verify('sha256', Buffer.from(parts.slice(0, 2).join('.')), {
      key: publicPem,
      dsaEncoding: 'ieee-p1363',
    }, signature),
    true,
  );
});

test('Apple Music developer token is not returned when server credentials are absent', async (context) => {
  const directory = await import('node:fs').then(({ default: fs }) =>
    fs.mkdtempSync('/tmp/hsocrack-apple-token-'));
  const fs = await import('node:fs').then(({ default: value }) => value);
  const store = new WebStore(directory + '/webapp.json');
  const user = {
    discordId: '78901234567890191',
    username: 'apple-member',
    musicConnections: { youtube: { accessToken: 'youtube-primary-access' } },
  };
  const session = 'apple-developer-token-session';
  store.saveUser(user);
  store.createSession(session, user.discordId);
  const server = createWebServer({ env: {}, store, logger: { info() {}, warn() {} } });
  const base = await listen(server);
  context.after(() => {
    server.close();
    fs.rmSync(directory, { recursive: true, force: true });
  });
  const unauthorized = await fetch(base + '/api/music/apple/developer-token');
  assert.equal(unauthorized.status, 401);
  const response = await fetch(base + '/api/music/apple/developer-token', {
    headers: { Cookie: '__Host-hso_session=' + session },
  });
  assert.equal(response.status, 503);
  assert.equal((await response.json()).error, 'APPLE_MUSIC_NOT_CONFIGURED');
});

test('Spotify sp_dc connects a member read-only library without exposing provider tokens', async (context) => {
  const fs = await import('node:fs').then(({ default: value }) => value);
  const directory = fs.mkdtempSync('/tmp/hsocrack-spotify-spdc-');
  const store = new WebStore(directory + '/webapp.json');
  const user = { discordId: '78901234567890192', username: 'spotify-member' };
  const session = 'spotify-spdc-session-token-4iV5W9uYEdYUVa79Axb7Rh34';
  store.saveUser(user);
  store.createSession(session, user.discordId);

  const calls = [];
  const providerToken = 'spotify-transient-server-only-token';
  const fetchImpl = async (input, options = {}) => {
    const url = new URL(String(input));
    calls.push({ url: url.toString(), options });
    if (url.hostname === 'open.spotify.com' && url.pathname === '/get_access_token') {
      assert.match(String(options.headers?.Cookie || ''), /^sp_dc=member-session-cookie-value$/);
      return new Response(JSON.stringify({
        accessToken: providerToken,
        accessTokenExpirationTimestampMs: Date.now() + 3_600_000,
      }), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    if (url.hostname === 'api.spotify.com' && url.pathname === '/v1/me') {
      assert.equal(options.headers?.Authorization, 'Bearer ' + providerToken);
      return new Response(JSON.stringify({ id: 'spotify-user-123', display_name: 'Spotify Member' }), {
        status: 200, headers: { 'content-type': 'application/json' },
      });
    }
    if (url.hostname === 'api.spotify.com' && url.pathname === '/v1/me/tracks') {
      assert.equal(options.headers?.Authorization, 'Bearer ' + providerToken);
      return new Response(JSON.stringify({ items: [{
        track: {
          id: 'spotify-track-123',
          name: 'Favorite Track',
          artists: [{ id: 'artist-123', name: 'Favorite Artist' }],
          album: { name: 'Favorite Album', images: [{ url: 'https://i.scdn.co/image/test' }] },
          duration_ms: 201000,
          uri: 'spotify:track:spotify-track-123',
          external_urls: { spotify: 'https://open.spotify.com/track/spotify-track-123' },
        },
      }], next: null }), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    if (url.hostname === 'api.spotify.com' && url.pathname === '/v1/me/top/tracks') {
      assert.equal(options.headers?.Authorization, 'Bearer ' + providerToken);
      return new Response(JSON.stringify({ items: [{
        id: 'spotify-top-track-123',
        name: 'Recommended Track',
        artists: [{ id: 'artist-123', name: 'Favorite Artist' }],
        album: { name: 'Favorite Album', images: [{ url: 'https://i.scdn.co/image/top-test' }] },
        duration_ms: 181000,
        uri: 'spotify:track:spotify-top-track-123',
        external_urls: { spotify: 'https://open.spotify.com/track/spotify-top-track-123' },
      }] }), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    if (url.hostname === 'api.spotify.com' && url.pathname === '/v1/me/playlists') {
      assert.equal(options.headers?.Authorization, 'Bearer ' + providerToken);
      return new Response(JSON.stringify({ items: [{
        id: 'member-playlist-123',
        name: 'Member Playlist',
      }], next: null }), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    if (url.hostname === 'api.spotify.com' && url.pathname === '/v1/me/albums') {
      return new Response(JSON.stringify({ items: [{
        album: {
          id: 'spotify-album-123',
          name: 'Favorite Album',
          artists: [{ id: 'artist-123', name: 'Favorite Artist' }],
          images: [{ url: 'https://i.scdn.co/image/album-test' }],
          release_date: '2025-05-01',
          total_tracks: 10,
          external_urls: { spotify: 'https://open.spotify.com/album/spotify-album-123' },
        },
      }], next: null }), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    return new Response(JSON.stringify({ error: 'UNEXPECTED_SPOTIFY_REQUEST', path: url.pathname }), {
      status: 404, headers: { 'content-type': 'application/json' },
    });
  };

  const server = createWebServer({ env: {}, store, fetchImpl, logger: { info() {}, warn() {} } });
  const base = await listen(server);
  context.after(() => {
    server.close();
    fs.rmSync(directory, { recursive: true, force: true });
  });
  const cookie = '__Host-hso_session=' + session;
  const connected = await fetch(base + '/api/music/spotify/connection', {
    method: 'POST',
    headers: {
      Cookie: cookie,
      Origin: base,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ spDc: 'member-session-cookie-value' }),
  });
  assert.equal(connected.status, 200);
  const connectionPayload = await connected.json();
  assert.equal(connectionPayload.connected, true);
  assert.equal(connectionPayload.accountName, 'Spotify Member');
  assert.equal(JSON.stringify(connectionPayload).includes('member-session-cookie-value'), false);
  assert.equal(JSON.stringify(connectionPayload).includes(providerToken), false);

  const savedUser = store.getUser(user.discordId);
  assert.equal(savedUser.musicConnections.spotify.spDc, 'member-session-cookie-value');
  assert.equal(savedUser.musicConnections.spotify.displayName, 'Spotify Member');
  assert.equal(savedUser.musicConnections.spotify.accessToken, undefined);

  const status = await fetch(base + '/api/music/connections', { headers: { Cookie: cookie } });
  const statusPayload = await status.json();
  assert.equal(statusPayload.providers.spotify.connected, true);
  assert.equal(statusPayload.providers.spotify.readOnly, true);
  assert.equal(JSON.stringify(statusPayload).includes('member-session-cookie-value'), false);
  assert.equal(JSON.stringify(statusPayload).includes(providerToken), false);

  const library = await fetch(base + '/api/music/spotify/library?view=tracks', {
    headers: { Cookie: cookie },
  });
  assert.equal(library.status, 200);
  const libraryPayload = await library.json();
  assert.equal(libraryPayload.items[0].title, 'Favorite Track');
  assert.equal(libraryPayload.items[0].provider, 'spotify');
  assert.equal(libraryPayload.items[0].type, 'track');

  const albums = await fetch(base + '/api/music/spotify/library?view=albums', {
    headers: { Cookie: cookie },
  });
  assert.equal(albums.status, 200);
  assert.equal((await albums.json()).items[0].title, 'Favorite Album');

  const recommendations = await fetch(base + '/api/music/spotify/top-tracks', {
    headers: { Cookie: cookie },
  });
  assert.equal(recommendations.status, 200);
  const recommendationPayload = await recommendations.json();
  assert.equal(recommendationPayload.tracks[0].title, 'Recommended Track');
  assert.equal(recommendationPayload.tracks[0].provider, 'spotify');

  const forbiddenEndpoints = [
    '/api/music/spotify/token',
    '/api/music/spotify/search?q=not-a-library-search',
    '/api/music/spotify/recently-played',
    '/api/music/spotify/device/start',
  ];
  for (const endpoint of forbiddenEndpoints) {
    const denied = await fetch(base + endpoint, { headers: { Cookie: cookie } });
    assert.equal(denied.status, 410, endpoint + ' must remain disabled');
    assert.equal((await denied.json()).error, 'SPOTIFY_LIBRARY_ONLY');
  }

  const arbitraryAlbum = await fetch(base + '/api/music/spotify/album?id=aaaaaaaaaaaaaaaaaaaaaa', {
    headers: { Cookie: cookie },
  });
  assert.equal(arbitraryAlbum.status, 403);
  assert.equal((await arbitraryAlbum.json()).error, 'SPOTIFY_ALBUM_NOT_IN_LIBRARY');

  const arbitraryPlaylist = await fetch(base + '/api/music/spotify/playlist?id=bbbbbbbbbbbbbbbbbbbbbb', {
    headers: { Cookie: cookie },
  });
  assert.equal(arbitraryPlaylist.status, 403);
  assert.equal((await arbitraryPlaylist.json()).error, 'SPOTIFY_PLAYLIST_NOT_IN_LIBRARY');

  const playlistWriteAttempt = await fetch(base + '/api/music/spotify/playlist?id=bbbbbbbbbbbbbbbbbbbbbb', {
    method: 'PUT',
    headers: { Cookie: cookie, Origin: base, 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Changed playlist' }),
  });
  assert.equal(playlistWriteAttempt.status, 405);
  assert.equal(playlistWriteAttempt.headers.get('allow'), 'GET, HEAD');
  assert.equal((await playlistWriteAttempt.json()).error, 'SPOTIFY_LIBRARY_IS_READ_ONLY');

  const writeAttempt = await fetch(base + '/api/music/spotify/library', {
    method: 'PUT',
    headers: { Cookie: cookie, Origin: base, 'Content-Type': 'application/json' },
    body: JSON.stringify({ uri: 'spotify:track:spotify-track-123' }),
  });
  assert.equal(writeAttempt.status, 405);
  assert.equal(writeAttempt.headers.get('allow'), 'GET, HEAD');
  assert.equal((await writeAttempt.json()).error, 'SPOTIFY_LIBRARY_IS_READ_ONLY');

  const oauthAttempt = await fetch(base + '/auth/music/spotify/start', {
    headers: { Cookie: cookie },
  });
  assert.equal(oauthAttempt.status, 410);
  assert.equal((await oauthAttempt.json()).error, 'SPOTIFY_LIBRARY_ONLY');
  assert.equal(calls.filter((call) => call.url.includes('/get_access_token')).length, 1);
  assert.equal(calls.some((call) => call.url.includes('/v1/me/player/')), false);
});

test('Apple Music developer-token endpoint is independent of other provider connections', async (context) => {
  const fs = await import('node:fs').then(({ default: value }) => value);
  const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const directory = fs.mkdtempSync('/tmp/hsocrack-apple-independent-');
  const store = new WebStore(directory + '/webapp.json');
  const user = { discordId: '78901234567890193', username: 'apple-independent-member' };
  const session = 'apple-independent-session-token';
  store.saveUser(user);
  store.createSession(session, user.discordId);
  const env = {
    APPLE_MUSIC_TEAM_ID: 'TEAMID1234',
    APPLE_MUSIC_KEY_ID: 'KEYID12345',
    APPLE_MUSIC_PRIVATE_KEY: privateKey.export({ type: 'pkcs8', format: 'pem' }),
  };
  const server = createWebServer({ env, store, logger: { info() {}, warn() {} } });
  const base = await listen(server);
  context.after(() => {
    server.close();
    fs.rmSync(directory, { recursive: true, force: true });
  });

  const response = await fetch(base + '/api/music/apple/developer-token', {
    headers: { Cookie: '__Host-hso_session=' + session },
  });
  assert.equal(response.status, 200);
  const payload = await response.json();
  assert.equal(payload.ok, true);
  assert.equal(payload.expiresIn, 3600);
  assert.equal(typeof payload.developerToken, 'string');
  assert.equal(payload.developerToken.split('.').length, 3);
});


test('Apple Music user token is stored per member and connection APIs never reveal it', async (context) => {
  const fs = await import('node:fs').then(({ default: value }) => value);
  const directory = fs.mkdtempSync('/tmp/hsocrack-apple-user-token-');
  const store = new WebStore(directory + '/webapp.json');
  const user = { discordId: '78901234567890194', username: 'apple-token-member' };
  const session = 'apple-user-token-session-example-1234567890';
  store.saveUser(user);
  store.createSession(session, user.discordId);
  const server = createWebServer({ env: {}, store, logger: { info() {}, warn() {} } });
  const base = await listen(server);
  context.after(() => {
    server.close();
    fs.rmSync(directory, { recursive: true, force: true });
  });
  const cookie = '__Host-hso_session=' + session;
  const userToken = 'apple-music-user-token-test-value-1234567890';
  const saved = await fetch(base + '/api/music/apple/connection', {
    method: 'POST',
    headers: {
      Cookie: cookie,
      Origin: base,
      'content-type': 'application/json',
    },
    body: JSON.stringify({ musicUserToken: userToken }),
  });
  assert.equal(saved.status, 200);
  assert.deepEqual(await saved.json(), { ok: true, connected: true });
  assert.equal(store.getUser(user.discordId).musicConnections.apple.musicUserToken, userToken);

  const status = await fetch(base + '/api/music/connections', { headers: { Cookie: cookie } });
  assert.equal(status.status, 200);
  const statusText = await status.text();
  assert.match(statusText, /"apple"\s*:/);
  assert.match(statusText, /"connected":true/);
  assert.doesNotMatch(statusText, /apple-music-user-token-test-value/);

  const deleted = await fetch(base + '/api/music/connections/apple', {
    method: 'DELETE',
    headers: { Cookie: cookie, Origin: base },
  });
  assert.equal(deleted.status, 200);
  assert.equal(store.getUser(user.discordId).musicConnections.apple, undefined);
});
