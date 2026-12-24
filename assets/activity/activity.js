import { DiscordSDK } from '/sdk/@discord/embedded-app-sdk@2.5.0?bundle';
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
const sdk = new DiscordSDK(clientId);
const els = {
  mesh: document.getElementById('mesh-backdrop'),
  player: document.getElementById('full-screen-player'),
  layout: document.getElementById('player-layout'),
  empty: document.getElementById('empty-state'),
  artFrame: document.getElementById('artwork-frame'),
  glow: document.getElementById('artwork-glow'),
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
  if (!lyricsSheet) {
    lyricsSheet = new CSSStyleSheet();
    lyricsSheet.replaceSync(
      '.lyrics-footer{visibility:hidden!important;pointer-events:none!important;}' +
      '.lyrics-header{visibility:hidden!important;pointer-events:none!important;}' +
      ':host([data-full]) .lyrics-container {' +
      '--lyplus-font-size-base:34px;--am-lyrics-line-height:1.28;' +
      '--am-lyrics-line-spacing:calc(34px * .7);--lyrics-scroll-padding-top:30%;' +
      '--am-lyrics-inline-padding:0px;}' +
      ':host([data-full]) .lyrics-line{filter:none!important;}'
    );
  }
  const root = els.lyrics.shadowRoot;
  if (root && !root.adoptedStyleSheets.includes(lyricsSheet)) {
    root.adoptedStyleSheets = [...root.adoptedStyleSheets, lyricsSheet];
  }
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
  els.lyrics.highlightColor = '#ffffff';
  els.lyrics.interpolate = true;
  els.lyrics.autoScroll = true;
  els.lyrics.noBlur = false;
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
function clearArtwork() {
  els.motionArt.pause();
  els.motionArt.removeAttribute('src');
  els.motionArt.load();
  els.motionArt.removeAttribute('data-ready');
  els.staticArt.removeAttribute('src');
  els.staticArt.removeAttribute('data-loaded');
  els.glow.removeAttribute('src');
  els.glow.removeAttribute('data-loaded');
  displayedStaticUrl = '';
  displayedMotionUrl = '';
}
function setArtwork(data) {
  const staticUrl = data.staticArtworkUrl || '';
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
    els.staticArt.src = staticUrl;
    els.glow.src = staticUrl;
  }
  const motionUrl = data.motionArtworkUrl || '';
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
function showEmpty(message = 'Nothing playing right now') {
  els.layout.hidden = true;
  els.empty.hidden = false;
  els.empty.textContent = message;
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
    showEmpty();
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
  if (data.artworkState === 'ready') {
    setArtwork(data);
    const currentArtwork = data.staticArtworkUrl || data.motionArtworkUrl || '';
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
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.error || 'Activity request failed (' + response.status + ').');
  return payload;
}
async function authenticate() {
  await sdk.ready();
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
    showEmpty('Waiting for HSoCrack playback');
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
    await authenticate();
    await prepareLyricsElement();
    await poll();
    animationFrame = requestAnimationFrame(tick);
  } catch (error) {
    console.warn('[activity] Discord connection failed:', error);
    showEmpty('Unable to connect to Discord Activity');
  }
}
start();
