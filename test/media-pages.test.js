import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { createWebServer, WebStore } from '../src/web/server.js';

async function listen(server) {
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  return 'http://127.0.0.1:' + server.address().port;
}

test('dashboard includes the four media pages and the Audio account panel', async (context) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'hsocrack-media-dashboard-'));
  const store = new WebStore(path.join(directory, 'webapp.json'));
  const user = { discordId: '78901234567890181', username: 'media-member', globalName: 'Media Member' };
  const token = 'media-dashboard-session-token';
  store.saveUser(user);
  store.createSession(token, user.discordId);

  const server = createWebServer({ env: {}, store, logger: { info() {}, warn() {} } });
  const baseUrl = await listen(server);
  context.after(() => {
    server.close();
    fs.rmSync(directory, { recursive: true, force: true });
  });

  const response = await fetch(baseUrl + '/', { headers: { Cookie: '__Host-hso_session=' + token } });
  assert.equal(response.status, 200);
  const markup = await response.text();
  for (const page of ['home', 'music', 'games', 'movies']) {
    assert.match(markup, new RegExp('data-hso-page-link="' + page + '"'));
  }
  for (const page of ['music', 'games', 'movies']) {
    assert.match(markup, new RegExp('id="hso-' + page + '-page"[^>]*data-hso-page="' + page + '"'));
  }
  assert.match(markup, /data-active-page="home"/);
  assert.match(markup, /hso-page-link-icon/);
  assert.match(markup, /id="account-tab-audio"[^>]*data-account-tab="audio"/);
  assert.match(markup, /id="account-panel-audio"[^>]*data-account-panel="audio"/);
  assert.match(markup, /id="hso-music-providers-title">Music Services/);
  assert.match(markup, /data-provider-connect="youtube"/);
  assert.match(markup, /data-provider-connect="spotify"/);
  assert.match(markup, /data-provider-connect="apple"/);
  assert.match(markup, /id="hso-animated-album-covers"[^>]*type="checkbox"/);
  assert.match(markup, /Animated album covers/);
  assert.doesNotMatch(markup, /Primary source|Optional source|Link YouTube Music first/);
});

test('top navigation shifts left on desktop and follows the active design language', () => {
  const styles = fs.readFileSync(new URL('../assets/web/app-pages.css', import.meta.url), 'utf8');
  const account = fs.readFileSync(new URL('../assets/web/account.js', import.meta.url), 'utf8');
  const frutigerIcons = new Set(fs.readdirSync(new URL('../assets/web/frutiger_aero_icons/', import.meta.url)));

  assert.ok(styles.includes('@media(min-width:821px){.hso-page-nav{transform:translateX(-15%)}}'));
  assert.ok(styles.includes('.hso-page-nav{flex:1 1 auto;max-width:none;gap:clamp(2px,1vw,8px);padding:0;transform:none}'));
  assert.ok(account.includes("material: 'home', sf: 'house', frutiger: 'Home.svg'"));
  assert.ok(account.includes("material: 'music_note', sf: 'music-note', frutiger: 'Media006.ico'"));
  assert.ok(account.includes("material: 'sports_esports', sf: 'gamecontroller', frutiger: 'vista-gamepad.webp'"));
  assert.ok(account.includes("material: 'movie', sf: 'film', frutiger: 'vista-movie.webp'"));
  assert.ok(account.includes("frutiger: 'New.svg'"));
  assert.ok(account.includes("frutiger: 'Radio.svg'"));
  assert.ok(account.includes("frutiger: 'Pin.svg'"));
  assert.ok(account.includes("frutiger: 'Playlist.svg'"));
  for (const icon of ['Home.svg', 'Media006.ico', 'vista-gamepad.webp', 'vista-movie.webp', 'New.svg', 'Radio.svg', 'Pin.svg', 'Playlist.svg', 'vista-book-3.webp']) {
    assert.ok(frutigerIcons.has(icon), 'missing Frutiger Aero icon asset: ' + icon);
  }
});

test('top navigation has no surrounding container and Music keeps the dashboard header at its normal size', () => {
  const styles = fs.readFileSync(new URL('../assets/web/app-pages.css', import.meta.url), 'utf8');
  const navStart = styles.indexOf('body.dashboard-page[data-hso-theme] .hso-page-nav {');
  assert.notEqual(navStart, -1, 'theme-aware top navigation rule is present');
  const navEnd = styles.indexOf('}', navStart);
  const navRule = styles.slice(navStart, navEnd);
  for (const property of ['padding:0', 'border:0', 'border-radius:0', 'background:transparent', 'box-shadow:none']) {
    assert.ok(navRule.includes(property), 'top navigation container must not apply ' + property);
  }

  const fixedStart = styles.indexOf('body.dashboard-page.hso-music-page-active[data-hso-theme] .dashboard-topbar {');
  assert.notEqual(fixedStart, -1, 'Music fixed-header rule is present');
  const fixedEnd = styles.indexOf('}', fixedStart);
  const fixedRule = styles.slice(fixedStart, fixedEnd);
  for (const property of ['width:auto', 'max-width:1440px', 'height:76px', 'min-height:76px', 'flex:0 0 76px']) {
    assert.ok(fixedRule.includes(property), 'Music header must preserve responsive fixed sizing: ' + property);
  }
  assert.ok(!fixedRule.includes('1500px'), 'Music must not add a wider desktop width cap');
});

test('Music pins the dashboard header and library rail while only the main catalogue scrolls', () => {
  const styles = fs.readFileSync(new URL('../assets/web/app-pages.css', import.meta.url), 'utf8');
  const routing = fs.readFileSync(new URL('../assets/web/app-pages.js', import.meta.url), 'utf8');
  assert.match(routing, /classList\.toggle\('hso-music-page-active', musicActive\)/);
  assert.match(styles, /body\.dashboard-page\.hso-music-page-active\[data-hso-theme\] \.dashboard-topbar\s*\{[\s\S]*?position:fixed!important/);
  assert.match(styles, /body\.dashboard-page\.hso-music-page-active\[data-hso-theme\] \.hso-music-sidebar\s*\{[\s\S]*?height:100%[\s\S]*?overflow:hidden/);
  assert.match(styles, /body\.dashboard-page\.hso-music-page-active\[data-hso-theme\] \.hso-music-content\s*\{[\s\S]*?overflow-y:auto/);
  assert.match(styles, /body\.dashboard-page\.hso-music-page-active\[data-hso-theme\] \.dashboard-main\[data-active-page="music"\]\s*\{[\s\S]*?overflow:hidden/);
});

test('Music, Games and Movies use the selected theme tokens and Music sidebar icons', () => {
  const styles = fs.readFileSync(new URL('../assets/web/app-pages.css', import.meta.url), 'utf8');
  const account = fs.readFileSync(new URL('../assets/web/account.js', import.meta.url), 'utf8');
  assert.match(styles, /body\.dashboard-page\[data-hso-theme\] \.hso-game-card/);
  assert.match(styles, /body\.dashboard-page\[data-hso-theme\] \.hso-movie-card/);
  assert.match(styles, /body\.dashboard-page\[data-hso-theme\] \.hso-music-sidebar/);
  assert.match(styles, /var\(--hso-theme-elevated/);
  assert.match(account, /MUSIC_NAV_THEME_ICON_MAP/);
  assert.match(account, /dot\.radiowaves\.left\.and\.right/);
});

test('media page scripts and stylesheet are served by the dashboard backend', async (context) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'hsocrack-media-assets-'));
  const store = new WebStore(path.join(directory, 'webapp.json'));
  const user = { discordId: '78901234567890182', username: 'media-assets' };
  const token = 'media-assets-session-token';
  store.saveUser(user);
  store.createSession(token, user.discordId);
  const server = createWebServer({ env: {}, store, logger: { info() {}, warn() {} } });
  const baseUrl = await listen(server);
  context.after(() => {
    server.close();
    fs.rmSync(directory, { recursive: true, force: true });
  });

  const cookie = '__Host-hso_session=' + token;
  for (const [file, type] of [
    ['app-pages.css', /text\/css/],
    ['app-pages.js', /javascript/],
    ['music.js', /javascript/],
    ['music-connections.js', /javascript/],
    ['games.js', /javascript/],
    ['movies.js', /javascript/],
    ['audio-settings.js', /javascript/],
  ]) {
    const response = await fetch(baseUrl + '/assets/web/' + file, { headers: { Cookie: cookie } });
    assert.equal(response.status, 200, file);
    assert.match(response.headers.get('content-type') || '', type, file);
    assert.ok((await response.text()).length > 0, file);
  }
});

test('Audio settings are authenticated, normalized, and persisted to the signed-in account', async (context) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'hsocrack-audio-settings-'));
  const store = new WebStore(path.join(directory, 'webapp.json'));
  const user = { discordId: '78901234567890183', username: 'audio-member', someExistingValue: 'keep-me' };
  const token = 'audio-settings-session-token';
  store.saveUser(user);
  store.createSession(token, user.discordId);
  const server = createWebServer({ env: {}, store, logger: { info() {}, warn() {} } });
  const baseUrl = await listen(server);
  context.after(() => {
    server.close();
    fs.rmSync(directory, { recursive: true, force: true });
  });
  const cookie = '__Host-hso_session=' + token;

  assert.equal((await fetch(baseUrl + '/api/audio/settings')).status, 401);
  const initial = await fetch(baseUrl + '/api/audio/settings', { headers: { Cookie: cookie } });
  assert.equal(initial.status, 200);
  const initialPayload = await initial.json();
  assert.equal(initialPayload.settings.quality, 'high-quality');
  assert.deepEqual(initialPayload.settings.eq, [0, 0, 0, 0, 0]);

  const changed = await fetch(baseUrl + '/api/audio/settings', {
    method: 'PUT',
    headers: { Cookie: cookie, Origin: baseUrl, 'content-type': 'application/json' },
    body: JSON.stringify({
      settings: {
        quality: 'dolby-atmos',
        autoMixEnabled: false,
        autoMixAdaptive: true,
        eq: [-24, -4.4, 0, 7.7, 20],
        normalize: true,
        gapless: false,
        crossfadeSeconds: 40,
        lyricProviders: ['Genius', 'LRCLIB (LYRICSFILE FORMAT)', 'Genius', 'Unknown provider'],
      },
    }),
  });
  assert.equal(changed.status, 200);
  const changedPayload = await changed.json();
  assert.deepEqual(changedPayload.settings.eq, [-12, -4, 0, 8, 12]);
  assert.equal(changedPayload.settings.crossfadeSeconds, 12);
  assert.deepEqual(changedPayload.settings.lyricProviders.slice(0, 2), ['Genius', 'LRCLIB (LYRICSFILE FORMAT)']);
  assert.equal(changedPayload.settings.lyricProviders.includes('Unknown provider'), false);
  assert.equal(store.getUser(user.discordId).someExistingValue, 'keep-me');
  assert.deepEqual(store.getUser(user.discordId).audioSettings, changedPayload.settings);
});

test('Movies search proxies bounded search results from Mus-API for signed-in users', async (context) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'hsocrack-movies-search-'));
  const store = new WebStore(path.join(directory, 'webapp.json'));
  const user = { discordId: '78901234567890184', username: 'movies-member' };
  const token = 'movies-search-session-token';
  store.saveUser(user);
  store.createSession(token, user.discordId);
  let upstreamUrl = null;
  const fetchImpl = async (url) => {
    upstreamUrl = new URL(url);
    return new Response(JSON.stringify({
      ok: true,
      source: 'tmdb',
      results: [{
        id: 123,
        media_type: 'movie',
        title: 'Example Film',
        poster_path: 'https://image.tmdb.org/t/p/w500/example.jpg',
        release_date: '2026-12-01',
        overview: 'Example overview.',
        vote_average: 7.5,
      }],
    }), { status: 200, headers: { 'content-type': 'application/json' } });
  };
  const server = createWebServer({ env: {}, store, fetchImpl, logger: { info() {}, warn() {} } });
  const baseUrl = await listen(server);
  context.after(() => {
    server.close();
    fs.rmSync(directory, { recursive: true, force: true });
  });

  const unauthorized = await fetch(baseUrl + '/api/movies/search?q=example');
  assert.equal(unauthorized.status, 401);
  const response = await fetch(baseUrl + '/api/movies/search?q=example', {
    headers: { Cookie: '__Host-hso_session=' + token },
  });
  assert.equal(response.status, 200);
  const payload = await response.json();
  assert.equal(upstreamUrl.hostname, 'mus-api.palabokmagtiis.workers.dev');
  assert.equal(upstreamUrl.pathname, '/api/movies/search');
  assert.equal(upstreamUrl.searchParams.get('q'), 'example');
  assert.equal(payload.results[0].title, 'Example Film');
  assert.equal(payload.results[0].vote_average, 7.5);
});

test('Games catalogue is authenticated and serves the repository manifest', async (context) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'hsocrack-games-catalogue-'));
  const store = new WebStore(path.join(directory, 'webapp.json'));
  const user = { discordId: '78901234567890185', username: 'games-member' };
  const token = 'games-catalogue-session-token';
  store.saveUser(user);
  store.createSession(token, user.discordId);
  const server = createWebServer({ env: {}, store, logger: { info() {}, warn() {} } });
  const baseUrl = await listen(server);
  context.after(() => {
    server.close();
    fs.rmSync(directory, { recursive: true, force: true });
  });
  assert.equal((await fetch(baseUrl + '/api/games/catalog')).status, 401);
  const response = await fetch(baseUrl + '/api/games/catalog', {
    headers: { Cookie: '__Host-hso_session=' + token },
  });
  assert.equal(response.status, 200);
  const payload = await response.json();
  assert.deepEqual(payload.games, []);
});

test('Music shell binds its dynamic content and player nodes after inserting the shell', () => {
  const music = fs.readFileSync(new URL('../assets/web/music.js', import.meta.url), 'utf8');
  const shellIndex = music.indexOf("  root.innerHTML = '<div");
  const bindIndex = music.indexOf("  content = root.querySelector('#hso-music-content');", shellIndex);
  const eventsIndex = music.indexOf('  bindEvents();', shellIndex);
  assert.ok(shellIndex >= 0, 'Music shell must be created.');
  assert.ok(bindIndex > shellIndex && bindIndex < eventsIndex,
    'Music content must be queried after shell creation and before event binding.');
  for (const selector of ['hso-music-mini-player', 'hso-music-expanded-player', 'hso-music-status']) {
    const queryIndex = music.indexOf("root.querySelector('#" + selector + "')", shellIndex);
    assert.ok(queryIndex > shellIndex && queryIndex < eventsIndex,
      selector + ' must be queried after shell creation.');
  }
});

test('Music home removes the intro and uses an icon-only recommendation picker above Recently Played', () => {
  const music = fs.readFileSync(new URL('../assets/web/music.js', import.meta.url), 'utf8');
  const styles = fs.readFileSync(new URL('../assets/web/app-pages.css', import.meta.url), 'utf8');
  const server = fs.readFileSync(new URL('../src/web/server.js', import.meta.url), 'utf8');

  assert.doesNotMatch(music, /renderFeaturedHero|Audio Player|Connect Apple Music, Spotify, or YouTube Music to get started/);
  assert.doesNotMatch(music, /Your listening history|Loading your listening history/);
  assert.doesNotMatch(music, /hso-music-connect-strip|hso-provider-addon-note|BitChord-compatible add-ons can supply/);
  assert.ok(music.includes('function renderRecommendationAlgorithmMenu'));
  assert.ok(music.includes('data-music-algorithm-toggle'));
  assert.ok(music.includes('data-music-algorithm-option'));
  assert.ok(music.includes('/assets/web/youtube_music.svg'));
  assert.ok(music.includes('/assets/web/spotify.svg'));
  assert.ok(music.includes('/assets/web/apple_music.svg'));
  assert.ok(music.includes("renderRecommendationAlgorithmMenu() + '<h2>Recently Played</h2></div>'"));
  assert.ok(styles.includes('.hso-music-algorithm-options[hidden]{display:none!important}'));
  assert.match(server, /Music Services/);
  assert.doesNotMatch(server, /hso-provider-addon-note|BitChord-compatible add-ons remain supported/);
});

test('animated album cover preference persists and respects reduced-motion styles', () => {
  const account = fs.readFileSync(new URL('../assets/web/account.js', import.meta.url), 'utf8');
  const styles = fs.readFileSync(new URL('../assets/web/app-pages.css', import.meta.url), 'utf8');
  assert.match(account, /animatedAlbumCovers:\s*false/);
  assert.match(account, /next\.animatedAlbumCovers = stored\.animatedAlbumCovers === true/);
  assert.match(account, /dataset\.hsoAnimatedAlbumCovers = String\(Boolean\(appearance\.animatedAlbumCovers\)\)/);
  assert.match(account, /updateAppearance\(\{ animatedAlbumCovers: animatedAlbumCoversToggle\.checked \}\)/);
  assert.match(styles, /body\[data-hso-animated-album-covers="true"\] \.hso-music-detail-cover/);
  assert.match(styles, /@media \(prefers-reduced-motion:reduce\)/);
});
test('Spotify is a read-only sp_dc library source and YouTube Music with BitChord handles playback', () => {
  const music = fs.readFileSync(new URL('../assets/web/music.js', import.meta.url), 'utf8');
  const connections = fs.readFileSync(new URL('../assets/web/music-connections.js', import.meta.url), 'utf8');
  const server = fs.readFileSync(new URL('../src/web/server.js', import.meta.url), 'utf8');
  const audioSettings = fs.readFileSync(new URL('../assets/web/audio-settings.js', import.meta.url), 'utf8');

  assert.ok(connections.includes('connectSpotifySession'));
  assert.ok(connections.includes("endpoint: '/api/music/spotify/connection'"));
  assert.ok(connections.includes("bodyKey: 'spDc'"));
  assert.ok(connections.includes('sp_dc session cookie'));
  assert.ok(connections.includes('library and recommendations'));
  assert.doesNotMatch(connections, /startSpotifyDeviceFlow|spotify\/device\/start/);

  assert.ok(music.includes("const searchSource = provider === 'spotify' ? 'youtube' : provider"));
  assert.ok(music.includes('playYouTubeMusicWithAddons'));
  assert.ok(music.includes("'/api/music/addons/search'"));
  assert.ok(music.includes("'/api/music/addons/stream'"));
  assert.ok(music.includes("playbackSource: 'audio-addon'"));
  assert.ok(music.includes("playbackSource: 'youtube-music-audio'"));
  assert.ok(music.includes("apiJson('/api/music/youtube/resolve'"));
  assert.ok(music.includes("state.currentTrack?.provider === 'youtube' && addonAudio"));
  assert.doesNotMatch(music, /youtubePlayer|pauseVideo\(\)|playVideo\(\)/);
  assert.ok(audioSettings.includes('Spotify selections always play through YouTube Music with BitChord add-ons'));
  assert.ok(audioSettings.includes('Recommendation source'));
  assert.doesNotMatch(audioSettings, /supplies playback and catalogue results|Listening source/);
  assert.ok(music.includes("sourceProvider: sourceTrack.sourceProvider || sourceTrack.provider || 'youtube'"));
  assert.ok(music.includes("'<audio id=\"hso-music-addon-audio\" preload=\"none\" hidden></audio>'"));
  assert.doesNotMatch(music, /initializeSpotifyPlayer|SpotifyPlayer|playSpotifyTrack|setSpotifyPlaybackMode|api\/music\/spotify\/token|api\/music\/spotify\/search/);
  assert.doesNotMatch(music, /method: 'PUT'[\s\S]{0,220}api\/music\/spotify\/library/);

  assert.match(server, /Spotify.*library and recommendations only/is);
  assert.match(server, /YouTube Music.*Playback provider/is);
  assert.ok(server.includes('normalizeSpotifySpDc'));
  assert.ok(server.includes('requestSpotifySessionAccessToken'));
  assert.ok(server.includes('SPOTIFY_LIBRARY_IS_READ_ONLY'));
  assert.ok(server.includes('SPOTIFY_LIBRARY_ONLY'));
  assert.ok(server.includes("pathname === '/api/music/addons/search'"));
  assert.ok(server.includes('new AddonChain(manifestUrls'));
});

test('Frutiger Aero music and overlay actions use glossy local artwork with accessible fallbacks', () => {
  const music = fs.readFileSync(new URL('../assets/web/music.js', import.meta.url), 'utf8');
  const movies = fs.readFileSync(new URL('../assets/web/movies.js', import.meta.url), 'utf8');
  const server = fs.readFileSync(new URL('../src/web/server.js', import.meta.url), 'utf8');
  const css = fs.readFileSync(new URL('../assets/web/app-pages.css', import.meta.url), 'utf8');
  assert.ok(music.includes("playerIconMarkup('Media014.ico'"));
  assert.ok(music.includes("playerIconMarkup('Add.svg'"));
  assert.ok(music.includes("playerIconMarkup('Playlist.svg'"));
  assert.ok(music.includes("musicArtworkFallback('Media006.ico', '♫')"));
  assert.ok(music.includes("musicArtworkFallback('User013.ico', '◉')"));
  assert.ok(movies.includes('hso-frutiger-close-icon'));
  assert.ok(server.includes('hso-frutiger-close-icon'));
  assert.ok(css.includes('body[data-hso-theme="frutiger-aero"] .hso-close-fallback{display:none}'));
});
