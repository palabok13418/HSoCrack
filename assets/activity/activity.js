import { DiscordSDK } from '/sdk/@discord/embedded-app-sdk@2.5.0?bundle';

const clientId = document.body.dataset.clientId;
const sdk = new DiscordSDK(clientId);
const els = {
  connection: document.getElementById('connection-label'),
  live: document.getElementById('live-indicator'),
  sync: document.getElementById('sync-state'),
  layout: document.getElementById('player-layout'),
  empty: document.getElementById('empty-state'),
  ambient: document.getElementById('ambient-artwork'),
  staticArt: document.getElementById('static-artwork'),
  motionArt: document.getElementById('motion-artwork'),
  artworkFrame: document.getElementById('artwork-frame'),
  artworkSource: document.getElementById('artwork-source'),
  title: document.getElementById('track-title'),
  artist: document.getElementById('track-artist'),
  album: document.getElementById('track-album'),
  eyebrow: document.getElementById('track-eyebrow'),
  fill: document.getElementById('timeline-fill'),
  elapsed: document.getElementById('elapsed-time'),
  remaining: document.getElementById('remaining-time'),
  lyricsPlaceholder: document.getElementById('lyrics-placeholder'),
  lyricsLines: document.getElementById('lyrics-lines'),
  lyricsProvider: document.getElementById('lyrics-provider'),
  lyricsCredit: document.getElementById('lyrics-credit'),
};
let sessionToken = '';
let latestSnapshot = null;
let snapshotReceivedAt = 0;
let activeTrackId = '';
let displayedArtworkTrackId = '';
let displayedMotionUrl = '';
let displayedStaticUrl = '';
let lyricLineKey = '';
let lyricTokens = [];
let lyricLines = [];
let pollTimer = 0;
let animationFrame = 0;
let hlsInstance = null;
let sdkReady = false;

function setConnection(state, label) {
  els.live.dataset.state = state;
  els.connection.textContent = label;
}
function formatTime(milliseconds) {
  const seconds = Math.max(0, Math.floor(Number(milliseconds || 0) / 1000));
  const minutes = Math.floor(seconds / 60);
  return minutes + ':' + String(seconds % 60).padStart(2, '0');
}
function setText(element, value) {
  element.textContent = String(value ?? '');
}
function groupLyrics(tokens) {
  const groups = new Map();
  for (const token of tokens || []) {
    if (!token || typeof token.text !== 'string' || !Number.isFinite(Number(token.startMs))) continue;
    const index = Number.isFinite(Number(token.lineIndex)) ? Number(token.lineIndex) : 0;
    if (!groups.has(index)) groups.set(index, []);
    groups.get(index).push({
      text: token.text,
      startMs: Math.max(0, Number(token.startMs)),
      endMs: Math.max(Number(token.startMs), Number(token.endMs) || Number(token.startMs)),
      endsWord: Boolean(token.endsWord),
    });
  }
  return [...groups.entries()].sort((a, b) => a[0] - b[0]).map(([index, syllables]) => ({
    index,
    syllables: syllables.sort((a, b) => a.startMs - b.startMs),
    startMs: syllables[0]?.startMs || 0,
    endMs: syllables[syllables.length - 1]?.endMs || 0,
  }));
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
  els.fill.style.width = (progress * 100).toFixed(3) + '%';
  setText(els.elapsed, formatTime(position));
  setText(els.remaining, duration > 0 ? '-' + formatTime(Math.max(0, duration - position)) : '--:--');
}
function renderLyrics() {
  const position = currentPosition();
  if (!lyricLines.length) return;
  let activeLine = lyricLines.findIndex((line) =>
    position >= line.startMs && position <= Math.max(line.startMs + 650, line.endMs));
  if (activeLine < 0) activeLine = lyricLines.findIndex((line) => line.startMs > position);
  if (activeLine < 0) activeLine = lyricLines.length - 1;

  const nodes = [...els.lyricsLines.children];
  lyricLines.forEach((line, lineIndex) => {
    let node = nodes[lineIndex];
    if (!node) {
      node = document.createElement('p');
      node.className = 'lyric-line';
      node.dataset.lineIndex = String(line.index);
      els.lyricsLines.append(node);
    }
    node.classList.toggle('is-active', lineIndex === activeLine);
    node.classList.toggle('is-near', Math.abs(lineIndex - activeLine) <= 1);
    node.replaceChildren();
    line.syllables.forEach((syllable, syllableIndex) => {
      const span = document.createElement('span');
      const sung = position >= syllable.endMs;
      const current = position >= syllable.startMs && position < syllable.endMs;
      span.className = 'lyric-syllable' + (sung ? ' is-sung' : '') + (current ? ' is-current' : '');
      span.textContent = syllable.text;
      span.dataset.syllable = String(syllableIndex);
      node.append(span);
    });
  });
  while (els.lyricsLines.children.length > lyricLines.length) {
    els.lyricsLines.lastElementChild.remove();
  }
  const active = els.lyricsLines.children[activeLine];
  const nextKey = active?.dataset.lineIndex || '';
  if (nextKey && nextKey !== lyricLineKey) {
    lyricLineKey = nextKey;
    active.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }
}
function clearMotion() {
  if (hlsInstance) {
    hlsInstance.destroy();
    hlsInstance = null;
  }
  els.motionArt.pause();
  els.motionArt.removeAttribute('src');
  els.motionArt.load();
  els.motionArt.removeAttribute('data-ready');
  displayedMotionUrl = '';
}
function setArtwork(data) {
  const trackId = String(data.track.id);
  if (displayedArtworkTrackId !== trackId) {
    displayedArtworkTrackId = trackId;
    displayedStaticUrl = '';
    clearMotion();
    els.staticArt.removeAttribute('src');
    els.staticArt.removeAttribute('data-ready');
    els.ambient.removeAttribute('src');
    els.ambient.removeAttribute('data-ready');
  }
  const staticUrl = data.staticArtworkUrl || '';
  if (staticUrl && staticUrl !== displayedStaticUrl) {
    displayedStaticUrl = staticUrl;
    els.staticArt.src = staticUrl;
    els.staticArt.onload = () => {
      els.staticArt.dataset.ready = 'true';
      els.artworkFrame.dataset.loaded = 'true';
      els.ambient.src = staticUrl;
      els.ambient.dataset.ready = 'true';
    };
    els.staticArt.onerror = () => {
      els.staticArt.removeAttribute('data-ready');
      els.artworkSource.textContent = 'ARTWORK UNAVAILABLE';
    };
    els.artworkSource.textContent = 'APPLE MUSIC';
  }
  const motionUrl = data.motionArtworkUrl || '';
  if (motionUrl && motionUrl !== displayedMotionUrl) {
    displayedMotionUrl = motionUrl;
    clearMotion();
    displayedMotionUrl = motionUrl;
    els.motionArt.src = motionUrl;
    els.motionArt.addEventListener('playing', () => {
      els.motionArt.dataset.ready = 'true';
      if (data.motionArtworkSource) els.artworkSource.textContent = data.motionArtworkSource.toUpperCase() + ' MOTION';
    }, { once: true });
    els.motionArt.addEventListener('error', () => {
      els.motionArt.removeAttribute('data-ready');
      els.artworkSource.textContent = 'STATIC ARTWORK';
    }, { once: true });
    const playAttempt = els.motionArt.play();
    if (playAttempt?.catch) playAttempt.catch(() => undefined);
  }
}
function showEmpty() {
  els.layout.hidden = true;
  els.empty.hidden = false;
  els.ambient.removeAttribute('src');
  els.ambient.removeAttribute('data-ready');
  setText(els.sync, 'Waiting for playback');
  lyricTokens = [];
  lyricLines = [];
  lyricLineKey = '';
  els.lyricsLines.replaceChildren();
  els.lyricsPlaceholder.hidden = false;
  setText(els.lyricsProvider, '');
  setText(els.lyricsCredit, '');
  clearMotion();
  displayedArtworkTrackId = '';
}
function renderSnapshot(data) {
  latestSnapshot = data;
  snapshotReceivedAt = performance.now();
  if (!data.playing || !data.track) {
    activeTrackId = '';
    showEmpty();
    return;
  }

  els.empty.hidden = true;
  els.layout.hidden = false;
  const track = data.track;
  const trackId = String(track.id);
  if (activeTrackId !== trackId) {
    activeTrackId = trackId;
    lyricLineKey = '';
    lyricTokens = [];
    lyricLines = [];
    els.lyricsLines.replaceChildren();
    els.lyricsPlaceholder.hidden = false;
    setText(els.lyricsProvider, '');
    setText(els.lyricsCredit, '');
  }

  setText(els.title, track.title);
  setText(els.artist, track.artist);
  setText(els.album, track.album);
  els.album.hidden = !track.album;
  setText(els.eyebrow, data.status === 'paused' ? 'PAUSED' : data.status === 'loading' ? 'STARTING PLAYBACK' : 'CURRENTLY PLAYING');
  setText(els.sync, data.status === 'paused' ? 'Playback paused' : data.status === 'loading' ? 'Waiting for audio stream' : 'In sync with the bot');
  if (data.artworkState === 'ready') setArtwork(data);
  else if (data.artworkState === 'unavailable') els.artworkSource.textContent = 'ARTWORK UNAVAILABLE';

  if (data.lyricsStatus === 'available' && Array.isArray(data.lyrics?.tokens)) {
    const providerKey = data.lyrics.provider || 'Synchronized lyrics';
    if (els.lyricsProvider.textContent !== providerKey) setText(els.lyricsProvider, providerKey);
    const incomingKey = trackId + ':' + providerKey;
    if (incomingKey !== activeTrackId + ':' + (els.lyricsLines.dataset.provider || '')) {
      lyricTokens = data.lyrics.tokens;
      lyricLines = groupLyrics(lyricTokens);
      els.lyricsLines.dataset.provider = providerKey;
      lyricLineKey = '';
      els.lyricsLines.replaceChildren();
      lyricLines.forEach((line) => {
        const node = document.createElement('p');
        node.className = 'lyric-line';
        node.dataset.lineIndex = String(line.index);
        els.lyricsLines.append(node);
      });
    }
    els.lyricsPlaceholder.hidden = lyricLines.length > 0;
    if (!lyricLines.length) {
      setText(els.lyricsPlaceholder.querySelector('p'), 'Syllable timing unavailable');
    }
    const contributor = data.lyrics.attribution?.submitter?.displayName;
    setText(els.lyricsCredit, contributor ? 'Lyrics contribution: ' + contributor : 'Syllable-synced lyrics');
  } else if (data.lyricsStatus === 'unavailable') {
    els.lyricsPlaceholder.hidden = false;
    setText(els.lyricsPlaceholder.querySelector('p'), 'No syllable-synced lyrics found');
    setText(els.lyricsProvider, '');
  } else {
    els.lyricsPlaceholder.hidden = false;
    setText(els.lyricsPlaceholder.querySelector('p'), 'Finding syllable-synced lyrics');
    setText(els.lyricsProvider, 'SEARCHING PROVIDERS');
  }
  setConnection('live', 'CONNECTED');
  updateTimeline();
  renderLyrics();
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
  sdkReady = true;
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
  if (!result.access_token || !result.user) throw new Error('Discord authorization did not return an Activity session.');
  await sdk.commands.authenticate({ access_token: result.access_token });
  sessionToken = result.access_token;
}
async function poll() {
  if (!sessionToken) return;
  try {
    const data = await requestJson('/api/activity/now-playing');
    renderSnapshot(data);
  } catch (error) {
    setConnection('error', 'RECONNECTING');
    setText(els.sync, error.message || 'Connection interrupted');
    if (String(error.message).includes('UNAUTHORIZED')) {
      sessionToken = '';
      await authenticate();
    }
  }
}
function animate() {
  updateTimeline();
  if (lyricLines.length) renderLyrics();
  animationFrame = requestAnimationFrame(animate);
}
async function start() {
  try {
    setConnection('loading', 'CONNECTING');
    await authenticate();
    setConnection('live', 'CONNECTED');
    await poll();
    pollTimer = window.setInterval(poll, 1800);
    animationFrame = requestAnimationFrame(animate);
  } catch (error) {
    setConnection('error', 'NOT CONNECTED');
    setText(els.title, 'Open this Activity in Discord');
    setText(els.artist, error?.message || 'The Embedded App SDK could not connect.');
    setText(els.sync, 'This screen is designed to run inside a Discord voice call.');
  }
}
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) void poll();
});
window.addEventListener('pagehide', () => {
  if (pollTimer) clearInterval(pollTimer);
  if (animationFrame) cancelAnimationFrame(animationFrame);
  clearMotion();
}, { once: true });
start();
