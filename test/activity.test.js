import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { buildActivityPlayback, readActivityPlayback } from '../src/services/activity-player-state.js';
import { ActivityArtworkService } from '../src/services/activity-artwork.js';
import { createWebServer, WebStore } from '../src/web/server.js';

async function listen(server) {
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  return 'http://127.0.0.1:' + server.address().port;
}

test('maps bot playback state to a current Activity snapshot and respects paused positions', () => {
  const state = {
    current: {
      id: 'track-1',
      title: 'Stay With Me',
      artist: 'Sam Smith',
      album: 'In the Lonely Hour',
      duration: 190,
      isrc: 'GBUM71301349',
    },
    currentStartedAt: 80_000,
    currentPausedAt: null,
    currentPositionMs: 0,
  };
  const playing = buildActivityPlayback(state, 100_000);
  assert.equal(playing.playing, true);
  assert.equal(playing.sourceStatus, 'playing');
  assert.equal(playing.status, 'playing');
  assert.equal(playing.positionMs, 20_000);
  assert.equal(playing.durationMs, 190_000);
  assert.equal(playing.track.title, 'Stay With Me');
  assert.equal(playing.track.artist, 'Sam Smith');
  assert.equal(playing.track.album, 'In the Lonely Hour');
  assert.equal(playing.track.isrc, 'GBUM71301349');

  const paused = buildActivityPlayback({
    ...state,
    currentPausedAt: 99_000,
    currentPositionMs: 37_500,
  }, 100_000);
  assert.equal(paused.status, 'paused');
  assert.equal(paused.positionMs, 37_500);

  const idle = buildActivityPlayback({ current: null }, 100_000);
  assert.equal(idle.playing, false);
  assert.equal(idle.sourceStatus, 'idle');
});

test('distinguishes a missing Activity state file from an idle player', (context) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'hsocrack-activity-state-'));
  context.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const missing = readActivityPlayback(path.join(directory, 'missing-state.json'), 100_000);
  assert.equal(missing.playing, false);
  assert.equal(missing.sourceStatus, 'state_file_missing');
});

test('looks up Apple high-resolution static and motion artwork before other providers', async () => {
  const calls = [];
  const service = new ActivityArtworkService({
    musApiBaseUrl: 'https://mus-api.example',
    fetchImpl: async (input) => {
      calls.push(String(input));
      return new Response(JSON.stringify({
        ok: true,
        coverUrl: 'https://is1-ssl.mzstatic.com/image/thumb/Music123/1000x1000bb.jpg',
        animatedVideoUrlSquare: 'https://mvod.itunes.apple.com/video/1080x1080.mp4',
      }), { status: 200, headers: { 'content-type': 'application/json' } });
    },
  });
  const artwork = await service.lookup({
    id: 'track-1',
    title: 'Stay With Me',
    artist: 'Sam Smith',
    album: 'In the Lonely Hour',
    isrc: 'GBUM71301349',
  });
  assert.equal(calls.length, 1);
  assert.match(calls[0], /^https:\/\/mus-api\.example\/api\/apple\/animated\?/);
  assert.equal(artwork.staticUrl, 'https://is1-ssl.mzstatic.com/image/thumb/Music123/1000x1000bb.jpg');
  assert.equal(artwork.animatedUrl, 'https://mvod.itunes.apple.com/video/1080x1080.mp4');
  assert.equal(artwork.source, 'Apple Music');
});

test('falls back to an attached static image and Tidal motion when Apple motion is unavailable', async () => {
  const calls = [];
  const service = new ActivityArtworkService({
    musApiBaseUrl: 'https://mus-api.example',
    fetchImpl: async (input) => {
      const url = String(input);
      calls.push(url);
      if (url.startsWith('https://mus-api.example/')) {
        return new Response(JSON.stringify({
          ok: true,
          coverUrl: '',
          animatedVideoUrl: '',
        }), { status: 200 });
      }
      if (url.startsWith('https://api.tidal.com/')) {
        return new Response(JSON.stringify({
          tracks: { items: [{
            title: 'Stay With Me',
            artists: [{ name: 'Sam Smith' }],
            album: { videoCover: 'a1-b2-c3-d4-e5' },
          }] },
        }), { status: 200 });
      }
      throw new Error('Unexpected URL ' + url);
    },
  });
  const artwork = await service.lookup({
    id: 'track-2',
    title: 'Stay With Me',
    artist: 'Sam Smith',
    artworkUrl: 'https://cdn.example.test/covers/still.jpg',
  });
  assert.equal(artwork.staticUrl, 'https://cdn.example.test/covers/still.jpg');
  assert.equal(artwork.animatedUrl, 'https://resources.tidal.com/videos/a1/b2/c3/d4/e5/1280x1280.mp4');
  assert.equal(artwork.source, 'Tidal');
  assert.equal(calls.some((url) => url.startsWith('https://api.tidal.com/')), true);
});

test('serves the Activity inside Discord and authenticates guild members before returning playback', async (context) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'hsocrack-activity-'));
  const stateFile = path.join(directory, 'state.json');
  fs.writeFileSync(stateFile, JSON.stringify({
    current: {
      id: 'playing-track',
      title: 'Stay With Me',
      artist: 'Sam Smith',
      album: 'In the Lonely Hour',
      duration: 190,
    },
    currentStartedAt: Date.now() - 25_000,
    currentPausedAt: null,
    currentPositionMs: 0,
  }));
  const store = new WebStore(path.join(directory, 'webapp.json'));
  const requests = [];
  const fetchImpl = async (input, options = {}) => {
    const url = String(input);
    requests.push({ url, options });
    if (url === 'https://discord.com/api/oauth2/token') {
      return new Response(JSON.stringify({ access_token: 'discord-user-access', expires_in: 3600 }), { status: 200 });
    }
    if (url === 'https://discord.com/api/v10/users/@me') {
      assert.equal(options.headers.Authorization, 'Bearer discord-user-access');
      return new Response(JSON.stringify({ id: 'member-123', username: 'music-listener', global_name: 'Music Listener' }), { status: 200 });
    }
    if (url === 'https://discord.com/api/v10/guilds/guild-123/members/member-123') {
      assert.equal(options.headers.Authorization, 'Bot test-bot-token');
      return new Response(JSON.stringify({ user: { id: 'member-123' } }), { status: 200 });
    }
    if (url === 'https://cdn.example.test/covers/still.jpg') {
      return new Response('cover-bytes', { status: 200, headers: { 'content-type': 'image/jpeg' } });
    }
    throw new Error('Unexpected fetch ' + url);
  };

  const server = createWebServer({
    env: {
      STATE_FILE: path.join(directory, 'wrong-state-path.json'),
      DISCORD_OAUTH_CLIENT_SECRET: 'test-client-secret',
      DISCORD_GUILD_ID: 'guild-123',
      DISCORD_TOKEN: 'test-bot-token',
    },
    store,
    fetchImpl,
    logger: { warn() {} },
    lyricMixerService: {
      async fetchTrack() {
        return {
          provider: 'BiniLyrics',
          tokens: [
            { text: 'Stay', startMs: 0, endMs: 350, lineIndex: 0 },
            { text: ' with ', startMs: 350, endMs: 650, lineIndex: 0 },
            { text: 'me', startMs: 650, endMs: 1000, lineIndex: 0 },
          ],
          attribution: null,
        };
      },
    },
    stateFile,
    activityArtworkService: {
      async lookup() {
        return {
          staticUrl: 'https://cdn.example.test/covers/still.jpg',
          animatedUrl: '',
          source: 'Apple Music',
        };
      },
    },
  });
  const baseUrl = await listen(server);
  context.after(() => {
    server.close();
    fs.rmSync(directory, { recursive: true, force: true });
  });

  const page = await fetch(baseUrl + '/activity');
  assert.equal(page.status, 200);
  assert.equal(page.headers.get('x-frame-options'), null);
  assert.match(page.headers.get('content-security-policy'), /frame-ancestors https:\/\/discord\.com/);
  const activityMarkup = await page.text();
  assert.match(activityMarkup, /<title>HSoCrack<\/title>/);
  assert.match(activityMarkup, /Now Playing/);
  assert.match(activityMarkup, /data-full-screen/);
  assert.match(activityMarkup, /id="base-artwork"/);
  assert.match(activityMarkup, /data-fs-controls/);
  assert.match(activityMarkup, /data-fs-column/);
  assert.match(activityMarkup, /data-lyrics/);

  const head = await fetch(baseUrl + '/activity', { method: 'HEAD' });
  assert.equal(head.status, 200);
  assert.equal(await head.text(), '');

  const discordRoot = await fetch(baseUrl + '/?frame_id=frame-test&instance_id=instance-test&platform=desktop');
  assert.equal(discordRoot.status, 200);
  assert.match(await discordRoot.text(), /id="player-layout"/);
  assert.match(discordRoot.headers.get('content-security-policy'), /frame-ancestors https:\/\/discord\.com/);

  const notices = await fetch(baseUrl + '/activity/notices');
  assert.equal(notices.status, 200);
  const noticesMarkup = await notices.text();
  assert.match(noticesMarkup, /<title>HSoCrack<\/title>/);
  assert.match(noticesMarkup, /GPL-3\.0-only/);

  const appJs = await fetch(baseUrl + '/assets/activity/activity.js');
  assert.equal(appJs.status, 200);
  assert.match(appJs.headers.get('content-type'), /^text\/javascript/);
  const activityScript = await appJs.text();
  assert.match(activityScript, /new DiscordSDK/);
  assert.match(activityScript, /frame_id, instance_id/);
  assert.match(activityScript, /HSoCrack playback not detected/);
  const activityCss = await fetch(baseUrl + '/assets/activity/activity.css');
  assert.equal(activityCss.status, 200);
  assert.equal(activityCss.headers.get('cache-control'), 'no-store');
  const activityStyles = await activityCss.text();
  assert.ok(activityStyles.includes('--art: min(32vw, calc(100dvh - 330px), 720px)'));
  assert.ok(activityStyles.includes('"DM Sans"'));
  assert.ok(activityStyles.includes('BitChord SF Pro Display'));
  assert.match(activityStyles, /\.artwork-base,/);
  assert.match(activityStyles, /\.player-layout\[data-lyrics\] \.artwork-slot \{ display: none; \}/);
  const meshJs = await fetch(baseUrl + '/assets/activity/mesh-backdrop.js');
  assert.equal(meshJs.status, 200);
  assert.match(await meshJs.text(), /const FRAGMENT =/);
  assert.match(await (await fetch(baseUrl + '/activity')).text(), /<am-lyrics id="activity-lyrics" data-full>/);


  const unauthenticated = await fetch(baseUrl + '/api/activity/now-playing');
  assert.equal(unauthenticated.status, 401);

  const auth = await fetch(baseUrl + '/api/activity/token', {
    method: 'POST',
    headers: { 'content-type': 'application/json', Origin: baseUrl },
    body: JSON.stringify({ code: 'activity-code' }),
  });
  assert.equal(auth.status, 200);
  const credentials = await auth.json();
  assert.equal(credentials.access_token, 'discord-user-access');
  assert.ok(credentials.session_token);

  // Provider lookups are intentionally asynchronous; poll as the Activity client does.
  let snapshot = null;
  for (let attempt = 0; attempt < 50; attempt += 1) {
    const playing = await fetch(baseUrl + '/api/activity/now-playing', {
      headers: { Authorization: 'Bearer ' + credentials.session_token },
    });
    assert.equal(playing.status, 200);
    snapshot = await playing.json();
    if (snapshot.lyricsStatus !== 'loading' && snapshot.artworkState !== 'loading') break;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  assert.ok(snapshot, 'Activity playback snapshot should be returned');
  assert.equal(snapshot.playing, true);
  assert.equal(snapshot.sourceStatus, 'playing');
  assert.equal(snapshot.track.title, 'Stay With Me');
  assert.equal(snapshot.lyricsStatus, 'available');
  assert.equal(snapshot.lyrics.provider, 'BiniLyrics');
  assert.equal(snapshot.lyrics.tokens.length, 3);
  assert.equal(snapshot.artworkState, 'ready');
  assert.match(snapshot.staticArtworkUrl, /^\/api\/activity\/media\/static\?trackId=playing-track&ticket=/);
  assert.doesNotMatch(snapshot.staticArtworkUrl, /session=|activity-code|discord-user-access/);

  // Native img/video elements receive a short-lived, track-scoped media
  // capability rather than the broader Activity session bearer token.
  const media = await fetch(baseUrl + snapshot.staticArtworkUrl);
  assert.equal(media.status, 200);
  assert.equal(media.headers.get('content-type'), 'image/jpeg');
  assert.equal(await media.text(), 'cover-bytes');
  const stolenSessionToken = snapshot.staticArtworkUrl.replace(
    /ticket=[^&]+/,
    'ticket=' + encodeURIComponent(credentials.session_token),
  );
  const rejectedMedia = await fetch(baseUrl + stolenSessionToken);
  assert.equal(rejectedMedia.status, 401);

  assert.ok(requests.some((entry) => entry.url === 'https://discord.com/api/oauth2/token'));
  assert.ok(requests.some((entry) => entry.url === 'https://discord.com/api/v10/guilds/guild-123/members/member-123'));
});


test('rejects an Activity media redirect to a private or loopback address', async () => {
  const { fetchSafeActivityResource } = await import('../src/services/activity-artwork.js');
  const calls = [];
  const fetchImpl = async (url, options = {}) => {
    calls.push({ url: String(url), redirect: options.redirect });
    return new Response(null, {
      status: 302,
      headers: { location: 'https://127.0.0.1/admin' },
    });
  };
  await assert.rejects(
    fetchSafeActivityResource(fetchImpl, 'https://cdn.example.test/cover.jpg'),
    /UNSAFE_ACTIVITY_RESOURCE_REDIRECT/,
  );
  assert.deepEqual(calls, [{
    url: 'https://cdn.example.test/cover.jpg',
    redirect: 'manual',
  }]);
});
