import { BitChordMeshBackdrop } from './mesh-backdrop.js';

// Use BitChord-PC's actual am-lyrics renderer. HSoCrack supplies the provider
// results as TTML; the element is not allowed to run its own lyric search.
const lyricsLibraryReady = import('/sdk/@uimaxbai/am-lyrics@1.8.2/am-lyrics.js?bundle')
  .then(() => customElements.whenDefined('am-lyrics'))
  .catch((error) => {
    console.warn('[activity] Could not load the BitChord lyrics renderer:', error);
    return null;
  });

const clientId = document.body.dataset.clientId;
let sdk = null;
const els = {
  mesh: document.getElementById('mesh-backdrop'),
  player: document.getElementById('full-screen-player'),
  layout: document.getElementById('player-layout'),
  empty: document.getElementById('empty-state'),
  emptyTitle: document.getElementById('empty-title'),
  emptyDetail: document.getElementById('empty-detail'),
  artFrame: document.getElementById('artwork-frame'),
  glow: document.getElementById('artwork-glow'),
  baseArt: document.getElementById('base-artwork'),
  staticArt: document.getElementById('static-artwork'),
  motionArt: document.getElementById('motion-artwork'),
  title: document.getElementById('track-title'),
  artist: document.getElementById('track-artist'),
  album: document.getElementById('track-album'),
  separator: document.getElementById('track-separator'),
  fill: document.getElementById('timeline-fill'),
  elapsed: document.getElementById('elapsed-time'),
  remaining: document.getElementById('remaining-time'),
  lyrics: document.getElementById('activity-lyrics'),
  lyricsPlaceholder: document.getElementById('lyrics-placeholder'),
};
const mesh = new BitChordMeshBackdrop(els.mesh);
let sessionToken = '';
let latestSnapshot = null;
let snapshotReceivedAt = 0;
let activeTrackId = '';
let lyricKey = '';
let pollTimer = 0;
let animationFrame = 0;
let displayedStaticUrl = '';
let displayedMotionUrl = '';
let lyricsSheet = null;
let lyricsFadeScroller = null;
let lyricsFadeHandler = null;
const LYRIC_FONT = '"BitChord SF Pro Display", "DM Sans", system-ui, sans-serif';

function formatTime(milliseconds) {
  const seconds = Math.max(0, Math.floor(Number(milliseconds || 0) / 1000));
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
}
function currentPosition() {
  if (!latestSnapshot) return 0;
  const base = Number(latestSnapshot.positionMs || 0);
  if (latestSnapshot.paused || latestSnapshot.status !== 'playing') return base;
  return Math.min(
    Number(latestSnapshot.durationMs || Number.MAX_SAFE_INTEGER),
    base + Math.max(0, performance.now() - snapshotReceivedAt),
  );
}
function updateTimeline() {
  const position = currentPosition();
  const duration = Number(latestSnapshot?.durationMs || 0);
  const progress = duration > 0 ? Math.max(0, Math.min(1, position / duration)) : 0;
  els.fill.style.transform = 'scaleX(' + progress.toFixed(5) + ')';
  els.elapsed.textContent = formatTime(position);
  els.remaining.textContent = duration > 0
    ? '-' + formatTime(Math.max(0, duration - position))
    : '-0:00';
}
function escapeXml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;',
  })[character]);
}
function stamp(milliseconds) {
  return (Math.max(0, Number(milliseconds) || 0) / 1000).toFixed(3);
}
function tokensToTtml(tokens) {
  const groups = new Map();
  for (const token of tokens || []) {
    if (!token || typeof token.text !== 'string' ||
        !Number.isFinite(Number(token.startMs)) || !Number.isFinite(Number(token.endMs))) continue;
    const index = Number.isFinite(Number(token.lineIndex)) ? Number(token.lineIndex) : 0;
    if (!groups.has(index)) groups.set(index, []);
    groups.get(index).push({
      text: token.text,
      startMs: Math.max(0, Number(token.startMs)),
      endMs: Math.max(Number(token.startMs), Number(token.endMs)),
    });
  }
  const paragraphs = [...groups.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([, runs]) => {
      runs.sort((a, b) => a.startMs - b.startMs);
      const start = runs[0]?.startMs || 0;
      const end = runs.reduce((value, run) => Math.max(value, run.endMs), start);
      const spans = runs.map((run) =>
        '<span begin="' + stamp(run.startMs) + '" end="' + stamp(run.endMs) + '">' +
        escapeXml(run.text) + '</span>').join('');
      return '<p begin="' + stamp(start) + '" end="' + stamp(end) + '">' + spans + '</p>';
    });
  return '<tt xmlns="http://www.w3.org/ns/ttml" xmlns:ttm="http://www.w3.org/ns/ttml#metadata" ' +
    'xmlns:itunes="http://music.apple.com/lyric-ttml-internal" xml:lang="en" itunes:timing="Word">' +
    '<head><metadata></metadata></head><body><div>' + paragraphs.join('') + '</div></body></tt>';
}
async function prepareLyricsElement() {
  const ready = await lyricsLibraryReady;
  if (!ready || !els.lyrics.shadowRoot) return false;
  await Promise.race([
    Promise.all([
      document.fonts.load('700 28px ' + LYRIC_FONT),
      document.fonts.load('400 28px ' + LYRIC_FONT),
    ]),
    new Promise((resolve) => window.setTimeout(resolve, 1500)),
  ]).catch(() => undefined);
  if (!lyricsSheet) {
    lyricsSheet = new CSSStyleSheet();
    lyricsSheet.replaceSync(
      '.lyrics-footer{visibility:hidden!important;pointer-events:none!important;}' +
      '.lyrics-header{visibility:hidden!important;pointer-events:none!important;}' +
      ':host(:not([data-light])) .lyrics-line:not(.active):not(.pre-active):not(.lyrics-activest):not(.post-active-line):not(.next-active-line)' +
      ':not(.prev-2):not(.prev-3):not(.next-2):not(.next-3):not(.lyrics-gap){opacity:.58;}' +
      ':host(:not([data-light])){--lyplus-text-secondary:color-mix(in srgb,var(--lyplus-lyrics-palette),transparent 28%);}' +
      ':host([data-full]) .lyrics-container{' +
      '--lyplus-font-size-base:var(--bitchord-lyric-size,34px);' +
      '--am-lyrics-line-height:1.28;' +
      '--am-lyrics-line-spacing:calc(var(--bitchord-lyric-size,34px)*.7);' +
      '--lyrics-scroll-padding-top:30%;--am-lyrics-inline-padding:0px;}' +
      '.lyrics-container{--am-lyrics-line-height:1.28;}' +
      '.background-vocal-container{line-height:1.28;}' +
      '.lyrics-syllable.no-chars,.progress-text{padding-block:.22em;margin-block:-.22em;}' +
      ':host([no-blur]) .lyrics-line{filter:none!important;}'
    );
  }
  const root = els.lyrics.shadowRoot;
  if (root && !root.adoptedStyleSheets.includes(lyricsSheet)) {
    root.adoptedStyleSheets = [...root.adoptedStyleSheets, lyricsSheet];
  }
  els.lyrics.fontFamily = LYRIC_FONT;
  els.lyrics.highlightColor = '#ffffff';
  els.lyrics.interpolate = true;
  els.lyrics.autoScroll = true;
  els.lyrics.noBlur = false;
  els.lyrics.style.setProperty('--bitchord-lyric-size', window.matchMedia('(max-width: 767px)').matches ? '24px' : '34px');
  const scroller = root?.querySelector('.lyrics-container');
  if (scroller && scroller !== lyricsFadeScroller) {
    if (lyricsFadeScroller && lyricsFadeHandler) {
      lyricsFadeScroller.removeEventListener('scroll', lyricsFadeHandler);
    }
    lyricsFadeScroller = scroller;
    lyricsFadeHandler = () => {
      const pixels = Math.min(Math.round(scroller.scrollTop), 80);
      els.lyrics.parentElement.style.setProperty('--lyrics-top-fade', pixels + 'px');
    };
    scroller.addEventListener('scroll', lyricsFadeHandler, { passive: true });
    lyricsFadeHandler();
  }
  return true;
}
async function renderLyrics(data, track) {
  const available = data.lyricsStatus === 'available' &&
    Array.isArray(data.lyrics?.tokens) && data.lyrics.tokens.length > 0;
  if (!available) {
    els.lyricsPlaceholder.hidden = false;
    els.lyricsPlaceholder.textContent = data.lyricsStatus === 'unavailable'
      ? 'No synchronized lyrics available'
      : 'Finding synchronized lyrics';
    if (els.lyrics.ttml) els.lyrics.ttml = '';
    lyricKey = '';
    return;
  }
  els.lyricsPlaceholder.hidden = true;
  const provider = String(data.lyrics.provider || 'Synchronized lyrics');
  const nextKey = String(track.id) + ':' + provider + ':' + data.lyrics.tokens.length;
  if (lyricKey !== nextKey) {
    const ready = await prepareLyricsElement();
    if (!ready) {
      els.lyricsPlaceholder.hidden = false;
      els.lyricsPlaceholder.textContent = 'Synchronized lyrics are temporarily unavailable';
      return;
    }
    const ttml = tokensToTtml(data.lyrics.tokens);
    els.lyrics.ttml = ttml;
    lyricKey = nextKey;
    await Promise.resolve(els.lyrics.updateComplete);
    await Promise.resolve(els.lyrics.updateComplete);
  }
  els.lyrics.currentTime = currentPosition();
  els.lyrics.paused = Boolean(data.paused || data.status !== 'playing');
}
function backendMediaUrl(value) {
  const url = String(value || '');
  if (!url.startsWith('/api/')) return url;
  const apiOrigin = String(window.HSO_API_ORIGIN || '');
  return apiOrigin ? apiOrigin + url : url;
}
function clearArtwork() {
  els.motionArt.pause();
  els.motionArt.removeAttribute('src');
  els.motionArt.load();
  els.motionArt.removeAttribute('data-ready');
  els.baseArt.removeAttribute('src');
  els.staticArt.removeAttribute('src');
  els.staticArt.removeAttribute('data-loaded');
  els.glow.removeAttribute('src');
  els.glow.removeAttribute('data-loaded');
  displayedStaticUrl = '';
  displayedMotionUrl = '';
}
function setArtwork(data) {
  const staticUrl = backendMediaUrl(data.staticArtworkUrl || '');
  if (staticUrl && staticUrl !== displayedStaticUrl) {
    displayedStaticUrl = staticUrl;
    els.staticArt.removeAttribute('data-loaded');
    els.glow.removeAttribute('data-loaded');
    els.staticArt.onload = () => {
      els.staticArt.dataset.loaded = 'true';
      els.glow.dataset.loaded = 'true';
    };
    els.staticArt.onerror = () => {
      els.staticArt.removeAttribute('data-loaded');
      els.glow.removeAttribute('data-loaded');
    };
    els.baseArt.src = staticUrl;
    els.staticArt.src = staticUrl;
    els.glow.src = staticUrl;
  }
  const motionUrl = backendMediaUrl(data.motionArtworkUrl || '');
  if (motionUrl && motionUrl !== displayedMotionUrl) {
    displayedMotionUrl = motionUrl;
    els.motionArt.pause();
    els.motionArt.removeAttribute('src');
    els.motionArt.load();
    els.motionArt.removeAttribute('data-ready');
    els.motionArt.src = motionUrl;
    els.motionArt.onplaying = () => { els.motionArt.dataset.ready = 'true'; };
    els.motionArt.onerror = () => { els.motionArt.removeAttribute('data-ready'); };
    const attempt = els.motionArt.play();
    if (attempt?.catch) attempt.catch(() => undefined);
  }
  if (!motionUrl) {
    els.motionArt.pause();
    els.motionArt.removeAttribute('src');
    els.motionArt.removeAttribute('data-ready');
  }
}
function showEmpty(message = 'Nothing playing right now', detail = '') {
  els.layout.hidden = true;
  els.empty.hidden = false;
  if (els.emptyTitle) els.emptyTitle.textContent = message;
  if (els.emptyDetail) els.emptyDetail.textContent = detail;
  clearArtwork();
  mesh.setArtwork('');
  mesh.setPlaying(false);
  activeTrackId = '';
  lyricKey = '';
  els.lyricsPlaceholder.hidden = false;
  els.lyricsPlaceholder.textContent = 'Lyrics will appear here';
  if (els.lyrics.ttml) els.lyrics.ttml = '';
}
async function renderSnapshot(data) {
  latestSnapshot = data;
  snapshotReceivedAt = performance.now();
  if (!data.playing || !data.track) {
    const sourceStatus = String(data.sourceStatus || 'idle');
    const details = {
      state_file_missing: 'The bot playback state file was not found. The Activity now uses the exact state path configured for the bot.',
      state_file_unavailable: 'The configured playback state path is not a readable file.',
      state_file_unreadable: 'The playback state file could not be read or parsed. Check the web process logs.',
      state_file_too_large: 'The playback state file exceeded the Activity safety limit.',
      track_metadata_unavailable: 'HSoCrack has a current item, but its title and artist metadata could not be read.',
    };
    showEmpty(
      sourceStatus === 'idle' ? 'Nothing playing right now' : 'HSoCrack playback not detected',
      details[sourceStatus] || (sourceStatus === 'idle'
        ? 'HSoCrack is connected, but there is no current track.'
        : 'Playback source status: ' + sourceStatus)
    );
    return;
  }
  els.empty.hidden = true;
  els.layout.hidden = false;
  const track = data.track;
  const trackId = String(track.id);
  if (activeTrackId !== trackId) {
    activeTrackId = trackId;
    lyricKey = '';
    clearArtwork();
  }
  els.title.textContent = String(track.title || 'Unknown track');
  els.artist.textContent = String(track.artist || '');
  els.album.textContent = String(track.album || '');
  els.album.hidden = !track.album;
  els.separator.hidden = !track.album || !track.artist;
  const playing = data.status === 'playing' && !data.paused;
  els.artFrame.dataset.playing = playing ? 'true' : 'false';
  els.player.toggleAttribute('data-paused', !playing);
  if (data.artworkState === 'ready') {
    setArtwork(data);
    const currentArtwork = backendMediaUrl(data.staticArtworkUrl || data.motionArtworkUrl || '');
    if (currentArtwork) mesh.setArtwork(currentArtwork);
  }
  mesh.setPlaying(playing);
  await renderLyrics(data, track);
  updateTimeline();
}
async function requestJson(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: {
      accept: 'application/json',
      ...(sessionToken ? { authorization: 'Bearer ' + sessionToken } : {}),
      ...(options.headers || {}),
    },
    cache: 'no-store',
    signal: AbortSignal.timeout(12000),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(payload.error || 'Activity request failed (' + response.status + ').');
    error.status = response.status;
    throw error;
  }
  return payload;
}
async function authenticate() {
  if (!sdk) throw new Error('Discord Activity SDK was not initialized.');
  let handshakeTimer = null;
  try {
    await Promise.race([
      sdk.ready(),
      new Promise((_, reject) => {
        handshakeTimer = window.setTimeout(() => reject(new Error(
          'Discord Activity handshake timed out. Check the / and /sdk URL mappings.'
        )), 15000);
      }),
    ]);
  } finally {
    if (handshakeTimer) window.clearTimeout(handshakeTimer);
  }
  const authorization = await sdk.commands.authorize({
    client_id: clientId,
    response_type: 'code',
    state: '',
    prompt: 'none',
    scope: ['identify'],
  });
  if (!authorization?.code) throw new Error('Discord did not provide an authorization code.');
  const result = await requestJson('/api/activity/token', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ code: authorization.code }),
  });
  if (!result.access_token || !result.session_token || !result.user) {
    throw new Error('Discord authorization did not return an Activity session.');
  }
  await sdk.commands.authenticate({ access_token: result.access_token });
  sessionToken = result.session_token;
}
async function poll() {
  if (!sessionToken) return;
  try {
    const snapshot = await requestJson('/api/activity/now-playing');
    await renderSnapshot(snapshot);
  } catch (error) {
    console.warn('[activity] Playback sync failed:', error);
    const message = error?.status === 401
      ? 'The Discord Activity session is no longer authorized.'
      : 'The Activity could not read HSoCrack playback.';
    showEmpty(message, String(error?.message || error).slice(0, 220));
  } finally {
    pollTimer = window.setTimeout(poll, 1000);
  }
}
function tick() {
  if (latestSnapshot?.playing && latestSnapshot.track) {
    const position = currentPosition();
    els.lyrics.currentTime = position;
    if (latestSnapshot.paused || latestSnapshot.status !== 'playing') {
      els.lyrics.paused = true;
    }
    updateTimeline();
  }
  animationFrame = requestAnimationFrame(tick);
}
window.addEventListener('pagehide', () => {
  clearTimeout(pollTimer);
  cancelAnimationFrame(animationFrame);
  mesh.dispose();
});
async function start() {
  try {
    showEmpty('Connecting to Discord', 'Loading the Discord Embedded App SDK…');
    const params = new URLSearchParams(window.location.search);
    const platform = String(params.get('platform') || '').toLowerCase();
    if (!params.has('frame_id') || !params.has('instance_id') ||
        !['desktop', 'mobile'].includes(platform)) {
      throw new Error('Discord did not pass frame_id, instance_id, and a desktop/mobile platform. Check the root URL mapping and launch the Activity from Discord.');
    }
    if (!clientId) throw new Error('The Discord application client ID is missing from the Activity page.');
    const { DiscordSDK } = await import('/sdk/@discord/embedded-app-sdk@2.5.0?bundle');
    sdk = new DiscordSDK(clientId);
    showEmpty('Connecting to HSoCrack', 'Authorizing this Discord server member…');
    await authenticate();
    console.info('[activity] Discord SDK authenticated; reading HSoCrack playback state.');
    showEmpty('Checking HSoCrack playback', 'Waiting for the shared bot state file…');
    await prepareLyricsElement();
    await poll();
    animationFrame = requestAnimationFrame(tick);
  } catch (error) {
    console.warn('[activity] Discord connection failed:', error);
    showEmpty('Unable to connect to Discord Activity', String(error?.message || error).slice(0, 260));
  }
}
start();
