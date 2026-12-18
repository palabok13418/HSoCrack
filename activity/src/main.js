import { DiscordSDK } from '@discord/embedded-app-sdk';
import './style.css';

const CLIENT_ID = __DISCORD_CLIENT_ID__;
const root = document.querySelector('#app');
root.innerHTML = `
  <section class="activity-shell">
    <header class="topbar">
      <div class="brand"><span class="brand-mark">H</span><div><strong>HSoCrack</strong><small>LISTENING ACTIVITY</small></div></div>
      <div class="live-state"><i></i><span id="connection">CONNECTING</span></div>
    </header>
    <section class="player">
      <div class="artwork-wrap"><div class="artwork-backdrop" id="artwork-backdrop"></div><img id="artwork" alt="" /><div class="artwork-fallback" id="artwork-fallback">♫</div></div>
      <div class="track-info">
        <div class="eyebrow">NOW PLAYING</div>
        <h1 id="track-title">Waiting for playback</h1>
        <p id="track-artist">Start a song with HSoCrack to begin.</p>
        <div class="timeline"><span id="elapsed">0:00</span><div class="track-progress"><i id="track-progress"></i></div><span id="duration">0:00</span></div>
      </div>
    </section>
    <section class="lyrics-panel">
      <div class="lyrics-heading"><div><span class="eyebrow">LIVE LYRICS</span><h2>Sing along</h2></div><span class="sync-label"><i></i> SYNCED TO PLAYBACK</span></div>
      <div class="lyrics-stage" id="lyrics-stage"><div class="lyric-line lyric-muted">Waiting for the current song…</div><div class="lyric-line lyric-current">Lyrics will appear here</div><div class="lyric-line lyric-muted">Open this Activity in the bot's voice channel</div></div>
      <div class="lyrics-footer"><span id="lyrics-source">HSoCrack synchronized lyrics</span><button id="lyrics-credit" class="credit-link" type="button" hidden>Lyrics source credit</button><span id="playback-status">Waiting</span></div>
    </section>
    <footer class="footer"><span>Powered by HSoCrack</span><span id="channel-label">Discord Activity</span></footer>
  </section>
`;

const el = (id) => document.getElementById(id);
const formatTime = (ms) => {
  const seconds = Math.max(0, Math.floor((Number(ms) || 0) / 1000));
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
};
function showError(message) {
  el('connection').textContent = 'NOT CONNECTED';
  el('playback-status').textContent = 'Setup required';
  el('lyrics-stage').replaceChildren();
  const line = document.createElement('div');
  line.className = 'empty-state';
  line.textContent = message;
  el('lyrics-stage').append(line);
}
function safeArtworkUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' ? url.toString() : '';
  } catch { return ''; }
}
function renderWords(line, positionMs) {
  const container = document.createElement('div');
  container.className = 'lyric-line lyric-current';
  if (!Array.isArray(line.words) || !line.words.length) {
    container.textContent = line.text || '';
    return container;
  }
  const words = [...line.words].sort((a, b) => Number(a.startMs) - Number(b.startMs));
  const active = words.findIndex((word) => positionMs >= Number(word.startMs) && positionMs < Number(word.endMs));
  const next = active < 0 ? words.findIndex((word) => Number(word.startMs) > positionMs) : active;
  const activeIndex = active >= 0 ? active : (next < 0 ? words.length - 1 : Math.max(0, next - 1));
  words.forEach((word, index) => {
    const span = document.createElement('span');
    span.className = 'lyric-word' + (index < activeIndex ? ' word-done' : index === activeIndex ? ' word-active' : '');
    span.textContent = String(word.text || '') + (index < words.length - 1 ? ' ' : '');
    container.append(span);
  });
  return container;
}
function selectFrame(lines, positionMs) {
  const valid = (Array.isArray(lines) ? lines : [])
    .filter((line) => line && typeof line.text === 'string' && Number.isFinite(Number(line.timeMs)))
    .sort((a, b) => Number(a.timeMs) - Number(b.timeMs));
  if (!valid.length) return { previous: null, current: null, next: null };
  const nextIndex = valid.findIndex((line) => Number(line.timeMs) > positionMs);
  const index = nextIndex < 0 ? valid.length - 1 : Math.max(0, nextIndex - 1);
  return {
    previous: valid.slice(0, index).reverse().find((line) => line.text.trim()) || null,
    current: valid[index],
    next: valid.slice(index + 1).find((line) => line.text.trim()) || null,
  };
}

let authToken = '';
let state = null;
let sampleAt = 0;
let pollTimer = null;
let lastTrackKey = '';
let artworkObjectUrl = '';

function updateLyrics(positionMs) {
  const stage = el('lyrics-stage');
  stage.replaceChildren();
  const lyrics = state?.lyrics || {};
  if (lyrics.status === 'loading') {
    const node = document.createElement('div');
    node.className = 'empty-state';
    node.textContent = 'Finding synchronized lyrics…';
    stage.append(node);
    return;
  }
  if (lyrics.status !== 'ready' || !Array.isArray(lyrics.lines) || !lyrics.lines.length) {
    const node = document.createElement('div');
    node.className = 'empty-state';
    node.textContent = lyrics.status === 'error' ? 'Synchronized lyrics are not available for this track.' : 'No synchronized lyrics were found for this track.';
    stage.append(node);
    return;
  }
  const frame = selectFrame(lyrics.lines, positionMs);
  if (frame.previous) {
    const previous = document.createElement('div');
    previous.className = 'lyric-line lyric-muted';
    previous.textContent = frame.previous.text;
    stage.append(previous);
  } else {
    const spacer = document.createElement('div');
    spacer.className = 'lyric-line lyric-muted lyric-spacer';
    spacer.textContent = ' ';
    stage.append(spacer);
  }
  if (frame.current) stage.append(renderWords(frame.current, positionMs));
  if (frame.next) {
    const next = document.createElement('div');
    next.className = 'lyric-line lyric-muted';
    next.textContent = frame.next.text;
    stage.append(next);
  }
  el('lyrics-source').textContent = lyrics.source ? 'Lyrics • ' + lyrics.source : 'HSoCrack synchronized lyrics';
  const credit = el('lyrics-credit');
  credit.hidden = lyrics.attributionUrl !== 'https://lrc.red';
  credit.textContent = 'Credit: ' + (lyrics.attributionLabel || 'lrc.red');
}
async function loadArtwork(value, sdk) {
  const url = safeArtworkUrl(value);
  if (!url) {
    el('artwork').style.display = 'none';
    el('artwork-fallback').style.display = 'grid';
    return;
  }
  try {
    const query = new URLSearchParams({ guild_id: sdk.guildId || '', channel_id: sdk.channelId || '', url });
    const response = await fetch('/api/artwork?' + query, {
      headers: { Authorization: 'Bearer ' + authToken },
    });
    if (!response.ok) throw new Error('Artwork unavailable');
    const objectUrl = URL.createObjectURL(await response.blob());
    if (artworkObjectUrl) URL.revokeObjectURL(artworkObjectUrl);
    artworkObjectUrl = objectUrl;
    el('artwork').src = objectUrl;
    el('artwork').style.display = 'block';
    el('artwork-backdrop').style.backgroundImage = 'url("' + objectUrl + '")';
    el('artwork-fallback').style.display = 'none';
  } catch {
    el('artwork').style.display = 'none';
    el('artwork-fallback').style.display = 'grid';
  }
}
function paint() {
  if (!state) return;
  if (!state.playing || !state.track) {
    el('connection').textContent = 'CONNECTED';
    el('track-title').textContent = 'Waiting for playback';
    el('track-artist').textContent = 'Start a song with HSoCrack to begin.';
    el('elapsed').textContent = '0:00';
    el('duration').textContent = '0:00';
    el('track-progress').style.width = '0%';
    el('playback-status').textContent = 'Waiting for playback';
    updateLyrics(0);
    return;
  }
  const track = state.track;
  const position = Math.max(0, Number(state.positionMs) + (state.paused ? 0 : performance.now() - sampleAt));
  const duration = Number(track.durationMs) || 0;
  el('connection').textContent = 'CONNECTED';
  el('track-title').textContent = track.title || 'Unknown track';
  el('track-artist').textContent = track.artist || 'Unknown artist';
  el('elapsed').textContent = formatTime(position);
  el('duration').textContent = formatTime(duration);
  el('track-progress').style.width = duration > 0 ? Math.min(100, position / duration * 100) + '%' : '0%';
  el('playback-status').textContent = state.paused ? 'Paused' : 'Playing';
  updateLyrics(position);
}
async function pollState(sdk) {
  try {
    const query = new URLSearchParams({ guild_id: sdk.guildId || '', channel_id: sdk.channelId || '' });
    const response = await fetch('/api/activity/state?' + query, {
      headers: { Authorization: 'Bearer ' + authToken },
      cache: 'no-store',
    });
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.error || 'Could not load playback state.');
    const trackKey = payload.track ? String(payload.track.identity || payload.track.title) : '';
    if (trackKey !== lastTrackKey) {
      lastTrackKey = trackKey;
      void loadArtwork(payload.track?.artwork || '', sdk);
    }
    state = payload;
    sampleAt = performance.now();
    paint();
  } catch (error) {
    showError(error.message || 'Could not connect to HSoCrack.');
  }
  pollTimer = setTimeout(() => { void pollState(sdk); }, 1200);
}
async function connect() {
  if (!CLIENT_ID) throw new Error('Missing DISCORD_CLIENT_ID. Set it on the bot host and rebuild.');
  const sdk = new DiscordSDK(CLIENT_ID);
  el('lyrics-credit').addEventListener('click', () => {
    if (state?.lyrics?.attributionUrl === 'https://lrc.red') {
      sdk.commands.openExternalLink({ url: 'https://lrc.red' }).catch((error) => console.warn('Could not open source credit:', error));
    }
  });
  await sdk.ready();
  if (!sdk.guildId || !sdk.channelId) throw new Error('Open this Activity from the configured HSoCrack Discord voice channel.');
  el('channel-label').textContent = 'Discord voice channel';
  const { code } = await sdk.commands.authorize({
    client_id: CLIENT_ID,
    response_type: 'code',
    state: crypto.randomUUID(),
    prompt: 'none',
    scope: ['identify'],
  });
  const tokenResponse = await fetch('/api/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code }),
  });
  const tokenPayload = await tokenResponse.json();
  if (!tokenResponse.ok || !tokenPayload.access_token) throw new Error(tokenPayload.error || 'Discord authorization failed.');
  authToken = tokenPayload.access_token;
  const authenticated = await sdk.commands.authenticate({ access_token: authToken });
  if (!authenticated) throw new Error('Discord could not authenticate this Activity.');
  await pollState(sdk);
}
connect().catch((error) => {
  console.error('[HSoCrack Activity]', error);
  showError(error.message || 'The Activity could not start.');
});
