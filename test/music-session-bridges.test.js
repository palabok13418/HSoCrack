import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { createWebServer, WebStore } from '../src/web/server.js';
import { resolveYtmAudio, searchYtmMusic, validateYtmCookieHeader } from '../src/web/youtube-music-session.js';

async function listen(server) {
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  return 'http://127.0.0.1:' + server.address().port;
}

function makeStore(prefix) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'hsocrack-' + prefix + '-'));
  const store = new WebStore(path.join(directory, 'webapp.json'));
  return { directory, store };
}

const silentLogger = { info() {}, warn() {}, error() {} };
const MEMBER_ID = '78901234567890192';
const SESSION = 'music-session-token-4iV5W9uYEdYUVa79Axb7Rh34';
const COOKIE = '__Host-hso_session=' + SESSION;
const FRONTEND_ORIGIN = 'https://palabok13418.github.io';

test('YouTube Music session validation rejects incomplete or unsafe cookie values', () => {
  assert.equal(validateYtmCookieHeader('SAPISID=secret-value; __Secure-3PAPISID=another-secret'),
    'SAPISID=secret-value; __Secure-3PAPISID=another-secret');
  assert.equal(validateYtmCookieHeader('SID=not-a-music-session'), '');
  assert.equal(validateYtmCookieHeader('SAPISID=secret\r\nx-injected: true'), '');
  assert.equal(validateYtmCookieHeader(''), '');
});

test('YouTube Music search uses the connected member session and returns normalized tracks', async () => {
  let captured;
  const fetchImpl = async (input, options = {}) => {
    captured = { url: String(input), options };
    return new Response(JSON.stringify({
      contents: [{
        musicResponsiveListItemRenderer: {
          flexColumns: [
            { musicResponsiveListItemFlexColumnRenderer: { text: { simpleText: 'Session Song' } } },
            { musicResponsiveListItemFlexColumnRenderer: { text: { simpleText: 'Session Artist · Album' } } },
          ],
          fixedColumns: [{
            musicResponsiveListItemFixedColumnRenderer: { text: { simpleText: '3:24' } },
          }],
          navigationEndpoint: { watchEndpoint: { videoId: 'AbCdEfGhIjK' } },
          thumbnail: {
            musicThumbnailRenderer: {
              thumbnail: { thumbnails: [{ url: 'https://yt3.ggpht.com/session-cover', width: 544 }] },
            },
          },
        },
      }],
    }), { status: 200, headers: { 'content-type': 'application/json' } });
  };
  const result = await searchYtmMusic(
    'session song',
    'SAPISID=member-sapisid; __Secure-3PAPISID=member-cookie',
    fetchImpl,
  );
  assert.equal(result.status, 200);
  assert.equal(result.body.results[0].title, 'Session Song');
  assert.equal(result.body.results[0].artist, 'Session Artist');
  assert.equal(result.body.results[0].videoId, 'AbCdEfGhIjK');
  assert.equal(result.body.results[0].durationSeconds, 204);
  assert.match(captured.url, /music\.youtube\.com\/youtubei\/v1\/search/);
  assert.match(captured.options.headers.authorization, /^SAPISIDHASH /);
  assert.match(captured.options.headers.cookie, /SAPISID=member-sapisid/);
});

test('YouTube Music playback returns only a direct, unencrypted Google audio file URL', async () => {
  let captured;
  const fetchImpl = async (input, options = {}) => {
    captured = { url: String(input), options };
    return new Response(JSON.stringify({
      playabilityStatus: { status: 'OK' },
      videoDetails: { title: 'Native Audio Song', author: 'Native Audio Artist', lengthSeconds: '211' },
      streamingData: {
        adaptiveFormats: [
          { mimeType: 'audio/webm; codecs="opus"', bitrate: 160000, url: 'https://rr1---sn.googlevideo.com/videoplayback?itag=251' },
          { mimeType: 'audio/mp4; codecs="mp4a.40.2"', bitrate: 128000, url: 'https://rr2---sn.googlevideo.com/videoplayback?itag=140' },
          { mimeType: 'video/mp4', bitrate: 900000, url: 'https://rr3---sn.googlevideo.com/videoplayback?itag=136' },
          { mimeType: 'audio/webm', bitrate: 320000, signatureCipher: 's=not-decoded', url: 'https://rr4---sn.googlevideo.com/videoplayback?itag=251' },
          { mimeType: 'audio/mp4', bitrate: 500000, url: 'https://untrusted.example/audio.mp4' },
        ],
      },
    }), { status: 200, headers: { 'content-type': 'application/json' } });
  };
  const result = await resolveYtmAudio(
    'AbCdEfGhIjK',
    'SAPISID=member-sapisid; __Secure-3PAPISID=member-cookie',
    fetchImpl,
  );
  assert.equal(result.status, 200);
  assert.equal(result.body.audioUrl, 'https://rr1---sn.googlevideo.com/videoplayback?itag=251');
  assert.equal(result.body.mimeType, 'audio/webm; codecs="opus"');
  assert.equal(result.body.bitrate, 160000);
  assert.equal(result.body.title, 'Native Audio Song');
  assert.match(captured.url, /music\.youtube\.com\/youtubei\/v1\/player/);
  assert.match(captured.options.headers.authorization, /^SAPISIDHASH /);
  assert.match(captured.options.headers.cookie, /SAPISID=member-sapisid/);
});

test('YouTube Music playback rejects cipher-only or manifest-only audio responses', async () => {
  const result = await resolveYtmAudio(
    'AbCdEfGhIjK',
    'SAPISID=member-sapisid; __Secure-3PAPISID=member-cookie',
    async () => new Response(JSON.stringify({
      playabilityStatus: { status: 'OK' },
      streamingData: {
        adaptiveFormats: [
          { mimeType: 'audio/webm', signatureCipher: 's=encrypted', bitrate: 160000 },
        ],
        dashManifestUrl: 'https://rr1---sn.googlevideo.com/manifest.mpd',
      },
    }), { status: 200, headers: { 'content-type': 'application/json' } }),
  );
  assert.equal(result.status, 409);
  assert.equal(result.body.error, 'YOUTUBE_MUSIC_DIRECT_AUDIO_UNAVAILABLE');
});

test('Spotify device sign-in stores each member token without a HSoCrack client secret', async (context) => {
  const { directory, store } = makeStore('spotify-device');
  const user = { discordId: MEMBER_ID, username: 'spotify-device-member' };
  store.saveUser(user);
  store.createSession(SESSION, MEMBER_ID);

  let tokenPollCount = 0;
  const calls = [];
  const fetchImpl = async (input, options = {}) => {
    const url = new URL(String(input));
    calls.push({ url: url.toString(), options });
    if (url.hostname === 'discord.com' && url.pathname.includes('/guilds/')) {
      return new Response(JSON.stringify({
        user: { id: MEMBER_ID, username: user.username },
        roles: ['1585749786731225138'],
        pending: false,
      }), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    if (url.hostname === 'accounts.spotify.com' && url.pathname === '/oauth2/device/authorize') {
      const form = new URLSearchParams(options.body);
      assert.equal(form.get('client_id'), '65b708073fc0480ea92a077233ca87bd');
      assert.ok(form.get('scope').includes('user-read-private'));
      return new Response(JSON.stringify({
        device_code: 'spotify-device-secret',
        user_code: 'ABCD-EFGH',
        verification_uri: 'https://spotify.com/pair',
        verification_uri_complete: 'https://spotify.com/pair/ABCD-EFGH',
        expires_in: 300,
        interval: 5,
      }), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    if (url.hostname === 'accounts.spotify.com' && url.pathname === '/api/token') {
      const form = new URLSearchParams(options.body);
      assert.equal(form.get('client_id'), '65b708073fc0480ea92a077233ca87bd');
      assert.equal(form.get('grant_type'), 'urn:ietf:params:oauth:grant-type:device_code');
      assert.equal(form.get('device_code'), 'spotify-device-secret');
      tokenPollCount += 1;
      if (tokenPollCount === 1) {
        return new Response(JSON.stringify({ error: 'authorization_pending' }), {
          status: 400, headers: { 'content-type': 'application/json' },
        });
      }
      return new Response(JSON.stringify({
        access_token: 'spotify-member-access',
        refresh_token: 'spotify-member-refresh',
        expires_in: 3600,
        scope: 'user-read-private playlist-read-private streaming',
        token_type: 'Bearer',
      }), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    if (url.hostname === 'api.spotify.com' && url.pathname === '/v1/me') {
      assert.equal(options.headers.authorization, 'Bearer spotify-member-access');
      return new Response(JSON.stringify({
        id: 'spotify-member-1',
        display_name: 'Spotify Member',
      }), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    throw new Error('Unexpected test fetch: ' + url.toString());
  };

  const server = createWebServer({
    env: {
      DISCORD_GUILD_ID: '12345678901234567',
      DISCORD_TOKEN: 'test-discord-bot-token',
      WEB_ACCESS_ROLE_ID: '1585749786731225138',
      WEB_FRONTEND_URL: 'https://palabok13418.github.io/HSoCrack',
      WEB_FRONTEND_ORIGINS: FRONTEND_ORIGIN,
    },
    store,
    fetchImpl,
    logger: silentLogger,
  });
  const base = await listen(server);
  context.after(() => {
    server.close();
    fs.rmSync(directory, { recursive: true, force: true });
  });

  const start = await fetch(base + '/api/music/spotify/device/start', {
    headers: { Cookie: COOKIE },
  });
  assert.equal(start.status, 200);
  const device = await start.json();
  assert.equal(device.userCode, 'ABCD-EFGH');
  assert.equal(device.verificationUriComplete, 'https://spotify.com/pair/ABCD-EFGH');

  const pollPending = await fetch(base + '/api/music/spotify/device/poll', {
    method: 'POST',
    headers: {
      Cookie: COOKIE,
      Origin: FRONTEND_ORIGIN,
      'Content-Type': 'application/json',
    },
    body: '{}',
  });
  assert.equal(pollPending.status, 202);
  assert.equal((await pollPending.json()).pending, true);

  const pollApproved = await fetch(base + '/api/music/spotify/device/poll', {
    method: 'POST',
    headers: {
      Cookie: COOKIE,
      Origin: FRONTEND_ORIGIN,
      'Content-Type': 'application/json',
    },
    body: '{}',
  });
  assert.equal(pollApproved.status, 200);
  assert.equal((await pollApproved.json()).connected, true);
  const saved = store.getUser(MEMBER_ID).musicConnections.spotify;
  assert.equal(saved.providerUserId, 'spotify-member-1');
  assert.equal(saved.accessToken, 'spotify-member-access');
  assert.equal(saved.refreshToken, 'spotify-member-refresh');
  assert.equal(store.getUser(MEMBER_ID).providerOAuthPending?.spotifyDevice, undefined);
  assert.equal(calls.some(call => call.url.includes('/oauth2/device/authorize')), true);
});

test('Apple Music media-user-token is saved per member and used for private catalogue and playback requests', async (context) => {
  const { directory, store } = makeStore('apple-private');
  const user = { discordId: MEMBER_ID, username: 'apple-private-member' };
  store.saveUser(user);
  store.createSession(SESSION, MEMBER_ID);

  const header = Buffer.from(JSON.stringify({ alg: 'ES256', kid: 'WebPlayKid', typ: 'JWT' })).toString('base64url');
  const payload = Buffer.from(JSON.stringify({
    exp: Math.floor(Date.now() / 1000) + 3600,
    origin: 'https://music.apple.com',
  })).toString('base64url');
  const appleWebToken = header + '.' + payload + '.' + Buffer.from('mock-signature').toString('base64url');
  const calls = [];
  const fetchImpl = async (input, options = {}) => {
    const url = new URL(String(input));
    calls.push({ url: url.toString(), options });
    if (url.origin === 'https://music.apple.com' && url.pathname === '/us/browse') {
      return new Response('<html><script src="/assets/music-app.js"></script></html>', {
        status: 200, headers: { 'content-type': 'text/html' },
      });
    }
    if (url.origin === 'https://music.apple.com' && url.pathname === '/assets/music-app.js') {
      return new Response('window.boot = { developerToken: "' + appleWebToken + '" };', {
        status: 200, headers: { 'content-type': 'application/javascript' },
      });
    }
    if (url.origin === 'https://amp-api.music.apple.com' && url.pathname.startsWith('/v1/me/')) {
      assert.equal(options.headers['media-user-token'], 'apple-member-media-token-value');
      assert.match(options.headers.authorization, /^Bearer /);
      if (url.pathname === '/v1/me/library/playlists') {
        return new Response(JSON.stringify({ data: [{
          id: 'p.member-mix',
          type: 'library-playlists',
          attributes: {
            name: 'Member Mix',
            curatorName: 'You',
            trackCount: 2,
            artwork: { url: 'https://is1-ssl.mzstatic.com/image/{w}x{h}bb.jpg' },
            url: 'https://music.apple.com/library/playlist/p.member-mix',
          },
        }] }), { status: 200, headers: { 'content-type': 'application/json' } });
      }
      if (url.pathname === '/v1/me/library/songs') {
        return new Response(JSON.stringify({ data: [{
          id: 'i.member-song',
          type: 'library-songs',
          attributes: {
            name: 'Saved Apple Song',
            artistName: 'Saved Artist',
            durationInMillis: 201000,
            playParams: { catalogId: '234567890' },
            artwork: { url: 'https://is1-ssl.mzstatic.com/image/{w}x{h}bb.jpg' },
          },
        }] }), { status: 200, headers: { 'content-type': 'application/json' } });
      }
      if (url.pathname === '/v1/me/library/albums') {
        return new Response(JSON.stringify({ data: [{
          id: 'l.member-album',
          type: 'library-albums',
          attributes: {
            name: 'Saved Album',
            artistName: 'Saved Artist',
            trackCount: 10,
            artwork: { url: 'https://is1-ssl.mzstatic.com/image/{w}x{h}bb.jpg' },
          },
        }] }), { status: 200, headers: { 'content-type': 'application/json' } });
      }
      if (url.pathname === '/v1/me/library/artists') {
        return new Response(JSON.stringify({ data: [{
          id: 'l.member-artist',
          type: 'library-artists',
          attributes: {
            name: 'Followed Artist',
            artwork: { url: 'https://is1-ssl.mzstatic.com/image/{w}x{h}bb.jpg' },
          },
        }] }), { status: 200, headers: { 'content-type': 'application/json' } });
      }
      if (url.pathname === '/v1/me/recent/played/tracks') {
        return new Response(JSON.stringify({ data: [{
          id: '234567890',
          type: 'songs',
          attributes: {
            name: 'Recently Played Apple Song',
            artistName: 'Recent Artist',
            durationInMillis: 175000,
            playParams: { id: '234567890' },
          },
        }] }), { status: 200, headers: { 'content-type': 'application/json' } });
      }
      if (url.pathname === '/v1/me/history/heavy-rotation') {
        return new Response(JSON.stringify({ data: [{
          id: '234567891',
          type: 'songs',
          attributes: {
            name: 'Heavy Rotation Song',
            artistName: 'Rotation Artist',
            durationInMillis: 185000,
            playParams: { id: '234567891' },
          },
        }] }), { status: 200, headers: { 'content-type': 'application/json' } });
      }
      if (url.pathname === '/v1/me/recommendations') {
        assert.equal(url.searchParams.get('include'), 'contents');
        return new Response(JSON.stringify({ data: [{
          id: 'recommendation.member',
          type: 'personal-recommendation',
          relationships: {
            contents: { data: [{
              id: '234567892',
              type: 'songs',
              attributes: {
                name: 'Recommended Apple Song',
                artistName: 'Recommended Artist',
                durationInMillis: 196000,
                playParams: { id: '234567892' },
              },
            }] },
          },
        }] }), { status: 200, headers: { 'content-type': 'application/json' } });
      }
    }
    if (url.origin === 'https://amp-api.music.apple.com' && url.pathname === '/v1/catalog/us/search') {
      assert.equal(options.headers['media-user-token'], 'apple-member-media-token-value');
      assert.match(options.headers.authorization, /^Bearer /);
      return new Response(JSON.stringify({
        results: {
          songs: { data: [{
            id: '123456789',
            attributes: {
              name: 'Apple Session Song',
              artistName: 'Apple Session Artist',
              durationInMillis: 187000,
              artwork: { url: 'https://is1-ssl.mzstatic.com/image/{w}x{h}bb.jpg' },
              url: 'https://music.apple.com/us/album/apple-session-song/123456789',
            },
          }] },
        },
      }), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    if (url.origin === 'https://play.itunes.apple.com' && url.pathname.endsWith('/webPlayback')) {
      assert.equal(options.headers['media-user-token'], 'apple-member-media-token-value');
      return new Response(JSON.stringify({
        songList: [{ assets: [{ URL: 'https://aod-ssl.itunes.apple.com/member-track.mp4', flavor: 'aac' }] }],
      }), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    if (url.origin === 'https://play.itunes.apple.com' && url.pathname.endsWith('/acquireWebPlaybackLicense')) {
      assert.equal(options.headers['media-user-token'], 'apple-member-media-token-value');
      const requestBody = JSON.parse(options.body);
      assert.equal(requestBody.challenge, 'c2VjdXJlLWNoYWxsZW5nZQ==');
      return new Response(JSON.stringify({
        status: 0,
        license: Buffer.from('mock-widevine-license').toString('base64'),
        renewAfter: 60,
      }), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    throw new Error('Unexpected test fetch: ' + url.toString());
  };

  const server = createWebServer({
    env: {
      WEB_FRONTEND_URL: 'https://palabok13418.github.io/HSoCrack',
      WEB_FRONTEND_ORIGINS: FRONTEND_ORIGIN,
    },
    store,
    fetchImpl,
    logger: silentLogger,
  });
  const base = await listen(server);
  context.after(() => {
    server.close();
    fs.rmSync(directory, { recursive: true, force: true });
  });

  const save = await fetch(base + '/api/music/apple/connection', {
    method: 'POST',
    headers: {
      Cookie: COOKIE,
      Origin: FRONTEND_ORIGIN,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ musicUserToken: 'apple-member-media-token-value' }),
  });
  assert.equal(save.status, 200);
  assert.equal(store.getUser(MEMBER_ID).musicConnections.apple.musicUserToken, 'apple-member-media-token-value');

  const connections = await fetch(base + '/api/music/connections', { headers: { Cookie: COOKIE } });
  const status = await connections.json();
  assert.equal(status.providers.apple.configured, true);
  assert.equal(status.providers.apple.connected, true);

  const savedSongs = await fetch(base + '/api/music/apple/library?view=songs', {
    headers: { Cookie: COOKIE },
  });
  assert.equal(savedSongs.status, 200);
  const savedSongItems = (await savedSongs.json()).items;
  assert.equal(savedSongItems[0].title, 'Saved Apple Song');
  assert.equal(savedSongItems[0].appleCatalogId, '234567890');
  assert.equal(savedSongItems[0].libraryId, 'i.member-song');

  const savedPlaylists = await fetch(base + '/api/music/apple/library?view=playlists', {
    headers: { Cookie: COOKIE },
  });
  assert.equal(savedPlaylists.status, 200);
  const savedPlaylistItems = (await savedPlaylists.json()).items;
  assert.equal(savedPlaylistItems[0].title, 'Member Mix');
  assert.equal(savedPlaylistItems[0].source, 'library');

  const savedAlbums = await fetch(base + '/api/music/apple/library?view=albums', {
    headers: { Cookie: COOKIE },
  });
  assert.equal((await savedAlbums.json()).items[0].source, 'library');

  const savedArtists = await fetch(base + '/api/music/apple/library?view=artists', {
    headers: { Cookie: COOKIE },
  });
  assert.equal((await savedArtists.json()).items[0].source, 'library');

  const recentTracks = await fetch(base + '/api/music/apple/library?view=recent', {
    headers: { Cookie: COOKIE },
  });
  assert.equal((await recentTracks.json()).items[0].title, 'Recently Played Apple Song');

  const heavyRotation = await fetch(base + '/api/music/apple/library?view=heavy-rotation', {
    headers: { Cookie: COOKIE },
  });
  assert.equal((await heavyRotation.json()).items[0].title, 'Heavy Rotation Song');

  const recommendations = await fetch(base + '/api/music/apple/library?view=recommendations', {
    headers: { Cookie: COOKIE },
  });
  assert.equal((await recommendations.json()).items[0].title, 'Recommended Apple Song');

  const search = await fetch(base + '/api/music/apple/search?q=apple%20session', {
    headers: { Cookie: COOKIE },
  });
  assert.equal(search.status, 200);
  const searchBody = await search.json();
  assert.equal(searchBody.results[0].title, 'Apple Session Song');
  assert.equal(searchBody.results[0].appleCatalogId, '123456789');

  const resolve = await fetch(base + '/api/music/apple/private-playback', {
    method: 'POST',
    headers: {
      Cookie: COOKIE,
      Origin: FRONTEND_ORIGIN,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ action: 'resolve', trackId: '123456789' }),
  });
  assert.equal(resolve.status, 200);
  const resolved = await resolve.json();
  assert.equal(resolved.playback.asset.url, 'https://aod-ssl.itunes.apple.com/member-track.mp4');

  const license = await fetch(base + '/api/music/apple/private-playback', {
    method: 'POST',
    headers: {
      Cookie: COOKIE,
      Origin: FRONTEND_ORIGIN,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      action: 'license',
      trackId: '123456789',
      trackUri: 'data:;base64,aW5pdC1kYXRh',
      challenge: 'c2VjdXJlLWNoYWxsZW5nZQ==',
      keySystem: 'com.widevine.alpha',
    }),
  });
  assert.equal(license.status, 200);
  assert.equal((await license.json()).license, Buffer.from('mock-widevine-license').toString('base64'));
  assert.ok(calls.some(call => call.url.includes('/acquireWebPlaybackLicense')));
});
