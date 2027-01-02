import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, generateKeyPairSync, verify } from 'node:crypto';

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

test('Spotify OAuth uses state and PKCE, stores tokens server-side, and returns provider library data', async (context) => {
  const fs = await import('node:fs').then(({ default: value }) => value);
  const directory = fs.mkdtempSync('/tmp/hsocrack-spotify-oauth-');
  const store = new WebStore(directory + '/webapp.json');
  const user = { discordId: '78901234567890192', username: 'spotify-member' };
  const session = 'spotify-oauth-session-token-4iV5W9uYEdYUVa79Axb7Rh34';
  store.saveUser(user);
  store.createSession(session, user.discordId);

  const calls = [];
  let receivedVerifier = '';
  let refreshed = false;
  const fetchImpl = async (input, options = {}) => {
    const url = new URL(String(input));
    calls.push({ url: url.toString(), options });
    if (url.hostname === 'discord.com' && url.pathname.includes('/guilds/')) {
      return new Response(JSON.stringify({
        user: { id: user.discordId, username: user.username },
        roles: ['1585749786731225138'],
        pending: false,
      }), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    if (url.hostname === 'accounts.spotify.com' && url.pathname === '/api/token') {
      const form = new URLSearchParams(options.body);
      if (form.get('grant_type') === 'authorization_code') {
        receivedVerifier = form.get('code_verifier') || '';
        return new Response(JSON.stringify({
          access_token: 'spotify-access-initial',
          refresh_token: 'spotify-refresh-secret',
          token_type: 'Bearer',
          expires_in: 3600,
          scope: 'user-read-private playlist-read-private user-read-recently-played',
        }), { status: 200, headers: { 'content-type': 'application/json' } });
      }
      if (form.get('grant_type') === 'refresh_token') {
        refreshed = true;
        assert.equal(form.get('refresh_token'), 'spotify-refresh-secret');
        return new Response(JSON.stringify({
          access_token: 'spotify-access-refreshed',
          expires_in: 3600,
          scope: 'user-read-private playlist-read-private user-read-recently-played',
        }), { status: 200, headers: { 'content-type': 'application/json' } });
      }
    }
    if (url.hostname === 'api.spotify.com' && url.pathname === '/v1/me') {
      assert.equal(options.headers.Authorization, 'Bearer spotify-access-initial');
      return new Response(JSON.stringify({
        id: 'spotify-user-1',
        display_name: 'Spotify Member',
        email: 'spotify@example.invalid',
      }), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    if (url.hostname === 'api.spotify.com' && url.pathname === '/v1/me/library' && options.method === 'PUT') {
      assert.equal(options.headers.Authorization, 'Bearer spotify-access-refreshed');
      assert.equal(url.searchParams.get('uris'), 'spotify:track:4iV5W9uYEdYUVa79Axb7Rh');
      return new Response(null, { status: 204 });
    }
    if (url.hostname === 'api.spotify.com' && url.pathname === '/v1/playlists/3cEYpjA9oz9GiPac4AsH4n' && options.method === 'PUT') {
      assert.equal(options.headers.Authorization, 'Bearer spotify-access-refreshed');
      assert.deepEqual(JSON.parse(options.body), { name: 'Renamed from HSoCrack' });
      return new Response(null, { status: 204 });
    }
    if (url.hostname === 'api.spotify.com' && url.pathname === '/v1/me/top/tracks') {
      assert.equal(options.headers.Authorization, 'Bearer spotify-access-refreshed');
      assert.equal(url.searchParams.get('time_range'), 'medium_term');
      return new Response(JSON.stringify({
        items: [{
          id: 'spotify-top-track-1',
          name: 'Favorite Track',
          artists: [{ name: 'Favorite Artist' }],
          album: { images: [{ url: 'https://i.scdn.co/image/top-track' }] },
          duration_ms: 180000,
          uri: 'spotify:track:spotify-top-track-1',
          external_urls: { spotify: 'https://open.spotify.com/track/spotify-top-track-1' },
        }],
      }), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    if (url.hostname === 'api.spotify.com' && url.pathname === '/v1/me/playlists') {
      assert.equal(options.headers.Authorization, 'Bearer spotify-access-refreshed');
      return new Response(JSON.stringify({
        items: [{
          id: '3cEYpjA9oz9GiPac4AsH4n',
          name: 'Test Playlist',
          owner: { display_name: 'Spotify Member' },
          images: [{ url: 'https://i.scdn.co/image/test' }],
          tracks: { total: 1 },
          external_urls: { spotify: 'https://open.spotify.com/playlist/3cEYpjA9oz9GiPac4AsH4n' },
        }],
      }), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    throw new Error('Unexpected test fetch: ' + url.toString());
  };

  const env = {
    DISCORD_GUILD_ID: '12345678901234567',
    DISCORD_TOKEN: 'test-bot-token',
    WEB_ACCESS_ROLE_ID: '1585749786731225138',
    SPOTIFY_CLIENT_ID: 'spotify-client-id',
    SPOTIFY_REDIRECT_URI: 'https://hsocrack.vercel.app/auth/music/spotify/callback',
    WEB_FRONTEND_URL: 'https://palabok13418.github.io/HSoCrack',
    WEB_FRONTEND_ORIGINS: 'https://palabok13418.github.io',
  };
  const server = createWebServer({ env, store, fetchImpl, logger: { info() {}, warn() {} } });
  const base = await listen(server);
  context.after(() => {
    server.close();
    fs.rmSync(directory, { recursive: true, force: true });
  });
  const cookie = '__Host-hso_session=' + session;

  const start = await fetch(base + '/auth/music/spotify/start', {
    headers: { Cookie: cookie },
    redirect: 'manual',
  });
  assert.equal(start.status, 302);
  const authorizeUrl = new URL(start.headers.get('location'));
  assert.equal(authorizeUrl.origin, 'https://accounts.spotify.com');
  assert.equal(authorizeUrl.pathname, '/authorize');
  assert.equal(authorizeUrl.searchParams.get('client_id'), 'spotify-client-id');
  assert.equal(authorizeUrl.searchParams.get('code_challenge_method'), 'S256');
  assert.ok(authorizeUrl.searchParams.get('state'));
  const verifierRecord = store.getUser(user.discordId).providerOAuthPending.spotify;
  const expectedChallenge = createHash('sha256').update(verifierRecord.verifier).digest('base64url');
  assert.equal(authorizeUrl.searchParams.get('code_challenge'), expectedChallenge);

  const callbackUrl = base + '/auth/music/spotify/callback?code=spotify-code&state=' +
    encodeURIComponent(authorizeUrl.searchParams.get('state'));
  const callback = await fetch(callbackUrl, {
    headers: { Cookie: cookie },
    redirect: 'manual',
  });
  assert.equal(callback.status, 302);
  const callbackDestination = new URL(callback.headers.get('location'));
  assert.equal(callbackDestination.origin, 'https://palabok13418.github.io');
  assert.equal(callbackDestination.pathname, '/HSoCrack/dashboard.html');
  assert.equal(callbackDestination.searchParams.get('music_connection'), 'connected');
  assert.equal(callbackDestination.searchParams.get('provider'), 'spotify');
  assert.equal(callbackDestination.hash, '#music');
  assert.ok(receivedVerifier.length >= 43);
  const connected = store.getUser(user.discordId).musicConnections.spotify;
  assert.equal(connected.accessToken, 'spotify-access-initial');
  assert.equal(connected.refreshToken, 'spotify-refresh-secret');
  assert.equal(connected.providerUserId, 'spotify-user-1');
  assert.equal(store.getUser(user.discordId).providerOAuthPending.spotify, undefined);

  const statusResponse = await fetch(base + '/api/music/connections', { headers: { Cookie: cookie } });
  assert.equal(statusResponse.status, 200);
  const statusBody = await statusResponse.text();
  assert.match(statusBody, /"spotify"\s*:/);
  assert.match(statusBody, /"connected":true/);
  assert.doesNotMatch(statusBody, /spotify-access-initial|spotify-refresh-secret/);

  await store.saveUser({
    discordId: user.discordId,
    musicConnections: {
      ...store.getUser(user.discordId).musicConnections,
      spotify: { ...connected, expiresAtMs: Date.now() - 1000 },
    },
  });
  const playlistsResponse = await fetch(base + '/api/music/spotify/playlists', {
    headers: { Cookie: cookie },
  });
  assert.equal(playlistsResponse.status, 200);
  const playlistsBody = await playlistsResponse.json();
  assert.equal(playlistsBody.playlists[0].title, 'Test Playlist');
  assert.equal(playlistsBody.playlists[0].provider, 'spotify');
  assert.equal(refreshed, true);
  assert.equal(store.getUser(user.discordId).musicConnections.spotify.accessToken, 'spotify-access-refreshed');

  const topTracks = await fetch(base + '/api/music/spotify/top-tracks', {
    headers: { Cookie: cookie },
  });
  assert.equal(topTracks.status, 200);
  const topPayload = await topTracks.json();
  assert.equal(topPayload.tracks[0].title, 'Favorite Track');
  assert.equal(topPayload.tracks[0].provider, 'spotify');

  const librarySave = await fetch(base + '/api/music/spotify/library', {
    method: 'PUT',
    headers: {
      Cookie: cookie,
      Origin: base,
      'content-type': 'application/json',
    },
    body: JSON.stringify({ uri: 'spotify:track:4iV5W9uYEdYUVa79Axb7Rh' }),
  });
  assert.equal(librarySave.status, 200);
  assert.deepEqual(await librarySave.json(), {
    ok: true,
    saved: 'spotify:track:4iV5W9uYEdYUVa79Axb7Rh',
  });

  const playlistUpdate = await fetch(base + '/api/music/spotify/playlist?id=3cEYpjA9oz9GiPac4AsH4n', {
    method: 'PUT',
    headers: {
      Cookie: cookie,
      Origin: base,
      'content-type': 'application/json',
    },
    body: JSON.stringify({ name: 'Renamed from HSoCrack' }),
  });
  assert.equal(playlistUpdate.status, 200);
  assert.deepEqual(await playlistUpdate.json(), {
    ok: true,
    id: '3cEYpjA9oz9GiPac4AsH4n',
    name: 'Renamed from HSoCrack',
  });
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
