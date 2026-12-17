import { spawn } from 'node:child_process';
import {
  ActivityType,
  ActionRowBuilder,
  AttachmentBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
  PermissionFlagsBits,
} from 'discord.js';
import ffmpegStatic from 'ffmpeg-static';

const PLAYER_ART_PX = 1200;
const MAX_MOTION_SOURCE_BYTES = 6 * 1024 * 1024;
const MAX_MOTION_GIF_BYTES = 6 * 1024 * 1024;
const MOTION_TIMEOUT_MS = 18000;
const COMMUNITY_CANVAS_URL = 'https://vivimusicanvas.mkmdevilmi.workers.dev/canvas.json';
const COMMUNITY_CANVAS_TTL_MS = 30 * 60 * 1000;
const TIDAL_SEARCH_URL = 'https://api.tidal.com/v1/search';
// This is the public read-only token shipped by BitChord's official Tidal embed lookup.
const TIDAL_EMBED_TOKEN = 'vNVdglQOjFJJGG2U';
const MEDIA_USER_AGENT = 'BitChord-Discord-Bot/1.0';

function clean(value, max = 512) {
  return String(value ?? '').trim().slice(0, max);
}

function safeHttpUrl(value) {
  try {
    const url = new URL(String(value || '').trim());
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return '';
    const host = url.hostname.toLowerCase();
    if (host === 'localhost' || host === '::1' || host.endsWith('.local') || host.endsWith('.internal')) return '';
    return url.toString();
  } catch {
    return '';
  }
}

function safeHttpsUrl(value) {
  const url = safeHttpUrl(value);
  return url.startsWith('https://') ? url : '';
}

function isYouTubeThumbnailUrl(value) {
  try {
    const host = new URL(value).hostname.toLowerCase();
    return host === 'i.ytimg.com' || host.endsWith('.ytimg.com') ||
      host === 'img.youtube.com' || host.endsWith('.youtube.com');
  } catch {
    return false;
  }
}

function isGoogleArtworkUrl(value) {
  try {
    const host = new URL(value).hostname.toLowerCase();
    return host === 'ggpht.com' || host.endsWith('.ggpht.com') ||
      host === 'googleusercontent.com' || host.endsWith('.googleusercontent.com');
  } catch {
    return false;
  }
}

/**
 * BitChord's Song.artworkAt(PLAYER_ART_PX) strategy:
 * - replace YouTube's wNNN-hNNN hint with a 1200px hint;
 * - use Google's =s1200 hint for ggpht/googleusercontent images;
 * - request maxresdefault for YouTube video thumbnails.
 */
export function artworkAt(value, px = PLAYER_ART_PX) {
  const original = safeHttpUrl(value);
  if (!original) return '';
  let sized = original.replace(/w\d+-h\d+/gi, 'w' + px + '-h' + px);
  if (isGoogleArtworkUrl(original)) {
    sized = sized.replace(/=s\d+/gi, '=s' + px);
  }
  if (isYouTubeThumbnailUrl(original)) {
    const match = sized.match(/\/(default|mqdefault|hqdefault|sddefault|hq720|maxresdefault)\.([a-z0-9]+)/i);
    if (!match) return sized;
    const target = px >= 480 ? 'maxresdefault' : (px >= 240 ? 'sddefault' : match[1]);
    return sized.replace(/\/(default|mqdefault|hqdefault|sddefault|hq720|maxresdefault)\.([a-z0-9]+)/i, '/' + target + '.' + match[2])
      .split('?')[0];
  }
  return sized;
}

/** BitChord's fallback rendition for old/low-resolution YouTube uploads. */
export function youTubeThumbnailFallback(value) {
  const url = safeHttpUrl(value);
  if (!url || !isYouTubeThumbnailUrl(url)) return '';
  const match = url.match(/\/(sddefault|hq720|maxresdefault)\.([a-z0-9]+)/i);
  if (!match) return '';
  return url.replace(/\/(sddefault|hq720|maxresdefault)\.([a-z0-9]+)/i, '/hqdefault.' + match[2]).split('?')[0];
}

function normalizeForMatch(value) {
  return clean(value, 512)
    .normalize('NFKD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function splitArtists(value) {
  return clean(value, 512)
    .split(/(?:\s*,\s*|\s*&\s*|\s+×\s+|\s+x\s+|\bfeat\.?\b|\bft\.?\b|\bfeaturing\b|\bwith\b)/i)
    .map(normalizeForMatch)
    .filter(Boolean);
}

const MOTION_TITLE_NOISE = /\((?:from|official|lyrical|video|audio)[^)]*\)|\[[^\]]*]|\b(?:official (?:video|audio|music video)|lyrical|full song|4k video)\b/gi;

function cleanMotionTitle(value) {
  return clean(value, 512)
    .replace(MOTION_TITLE_NOISE, ' ')
    .split(' | ')[0]
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Port of BitChord's CanvasArtwork.matches().
 * Title and all credited artists must match after punctuation/accent folding.
 * Album is checked only when both the request and provider know it.
 */
export function canvasArtworkMatches(candidate = {}, requested = {}) {
  const wantTitle = normalizeForMatch(cleanMotionTitle(requested.title));
  const gotTitle = normalizeForMatch(candidate.title);
  const wantArtists = splitArtists(requested.artist);
  const gotArtists = splitArtists(candidate.artist);
  const wantAlbum = normalizeForMatch(requested.album);
  const gotAlbum = normalizeForMatch(candidate.album);

  const titleOk = !gotTitle || !wantTitle || gotTitle === wantTitle;
  const artistOk = !gotArtists.length || !wantArtists.length ||
    (wantArtists.length > 0 && gotArtists.length > 0 &&
      wantArtists.every((wanted) => gotArtists.some((credited) => credited === wanted)));
  const albumOk = !wantAlbum || !gotAlbum || gotAlbum === wantAlbum;
  return titleOk && artistOk && albumOk;
}

function resourceUrlIn(value, id, expectedType, depth = 0, seen = new Set()) {
  if (!value || typeof value !== 'object' || depth > 12 || seen.has(value)) return '';
  seen.add(value);
  if (String(value.id || '') === String(id) &&
      (!value.type || String(value.type).toLowerCase().includes(expectedType)) &&
      value.attributes?.url) {
    return safeHttpUrl(value.attributes.url);
  }
  if (Array.isArray(value)) {
    for (const item of value) {
      const found = resourceUrlIn(item, id, expectedType, depth + 1, seen);
      if (found) return found;
    }
    return '';
  }
  for (const child of Object.values(value)) {
    const found = resourceUrlIn(child, id, expectedType, depth + 1, seen);
    if (found) return found;
  }
  return '';
}

export function extractAppleTrackId(value) {
  const raw = clean(value, 2048);
  if (/^\d+$/.test(raw)) return raw;
  try {
    const url = new URL(raw);
    const queryId = url.searchParams.get('i');
    if (queryId && /^\d+$/.test(queryId)) return queryId;
    const match = url.pathname.match(/\/song\/[^/]+\/(\d+)(?:\/|$)/i);
    return match?.[1] || '';
  } catch {
    return '';
  }
}

export function buildSongLinkUrl(trackId, appleUrl = '') {
  const id = extractAppleTrackId(trackId) || extractAppleTrackId(appleUrl);
  if (id) return 'https://song.link/i/' + encodeURIComponent(id);
  const url = safeHttpUrl(appleUrl);
  if (!url) return 'https://song.link/';
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.toLowerCase();
    if ((host !== 'music.apple.com' && host !== 'www.music.apple.com') || parsed.pathname.startsWith('/search')) return 'https://song.link/';
    return 'https://song.link/' + url;
  } catch {
    return 'https://song.link/';
  }
}

export function buildBitChordPlayUrl(track = {}) {
  const title = clean(track.title, 180);
  const artist = clean(track.artist, 180);
  const candidate = clean(track.videoId || track.youtubeId || track.video_id, 64);
  if (/^[A-Za-z0-9_-]{11}$/.test(candidate)) {
    return 'https://music.youtube.com/watch?v=' + candidate;
  }

  for (const candidateUrl of [track.youtubeUrl, track.youtubeURL, track.watchUrl]) {
    const raw = safeHttpUrl(candidateUrl);
    if (!raw) continue;
    try {
      const url = new URL(raw);
      const host = url.hostname.toLowerCase().replace(/^www\./, '');
      const id = host === 'youtu.be'
        ? url.pathname.split('/').filter(Boolean)[0]
        : ['youtube.com', 'music.youtube.com', 'm.youtube.com'].includes(host)
          ? url.searchParams.get('v')
          : '';
      if (id && /^[A-Za-z0-9_-]{11}$/.test(id)) {
        return 'https://music.youtube.com/watch?v=' + id;
      }
    } catch { /* Try the next supported source URL. */ }
  }

  // BitChord's official MusicLink parser recognizes this YouTube Music search URL
  // and opens the matching in-app search when the source has no video ID.
  return 'https://music.youtube.com/search?q=' + encodeURIComponent([title, artist].filter(Boolean).join(' '));
}

export function buildMusCoverUrl(baseUrl, track = {}) {
  const base = safeHttpUrl(baseUrl);
  if (!base) return '';
  const url = new URL('/api/cover', base);
  url.searchParams.set('title', clean(track.title, 180));
  if (track.artist) url.searchParams.set('artist', clean(track.artist, 180));
  return url.toString();
}

export function tidalVideoCoverUrl(id) {
  const parts = clean(id, 128).split('-');
  if (parts.length !== 5 || parts.some((part) => !/^[a-z0-9]+$/i.test(part))) return '';
  return 'https://resources.tidal.com/videos/' + parts.join('/') + '/1280x1280.mp4';
}

export function resolveAppleCatalogLinks(track = {}, songAssets = {}, songMetadata = {}) {
  const apple = songAssets?.assets?.appleMusic || {};
  const song = songMetadata?.song || {};
  const attributes = song.attributes || {};
  const appleUrl = safeHttpUrl(apple.appleUrl) ||
    safeHttpUrl(track.appleUrl || track.appleMusicUrl || track.trackUrl) ||
    safeHttpUrl(attributes.url) ||
    'https://music.apple.com/us/search?term=' + encodeURIComponent([track.title, track.artist].filter(Boolean).join(' '));
  const trackId = extractAppleTrackId(apple.trackId) ||
    extractAppleTrackId(song.id) ||
    extractAppleTrackId(appleUrl);
  const albumId = clean(apple.albumId || relationId(song, 'albums'), 64);
  const artistId = relationId(song, 'artists');
  const artistResourceUrl = artistId
    ? resourceUrlIn(songMetadata?.resources, artistId, 'artist') ||
      resourceUrlIn(songMetadata?.data, artistId, 'artist')
    : '';
  const albumResourceUrl = albumId
    ? resourceUrlIn(songMetadata?.resources, albumId, 'album') ||
      resourceUrlIn(songMetadata?.data, albumId, 'album')
    : '';

  let albumFromSongUrl = '';
  try {
    const parsed = new URL(appleUrl);
    if (/\/album\//i.test(parsed.pathname)) {
      parsed.search = '';
      parsed.hash = '';
      albumFromSongUrl = parsed.toString();
    }
  } catch { /* The search fallback below remains valid. */ }

  const artistName = clean(attributes.artistName || track.artist || 'Unknown artist', 180);
  const albumName = clean(attributes.albumName || track.album, 180);
  const artistUrl = artistResourceUrl ||
    'https://music.apple.com/us/search?term=' + encodeURIComponent(artistName);
  const albumUrl = albumResourceUrl || albumFromSongUrl ||
    (albumName
      ? 'https://music.apple.com/us/search?term=' + encodeURIComponent([albumName, artistName].filter(Boolean).join(' '))
      : '');

  return { songUrl: appleUrl, artistUrl, artistName, albumUrl, albumName, trackId, albumId };
}

function relationId(song, relationName) {
  const relation = song?.relationships?.[relationName]?.data;
  const first = Array.isArray(relation) ? relation[0] : relation;
  return clean(first?.id, 64);
}

async function readBoundedBody(response, maximumBytes) {
  const declared = Number(response.headers.get('content-length') || 0);
  if (declared > maximumBytes) throw new Error('Animated artwork source exceeds the size limit.');
  if (!response.body) throw new Error('Animated artwork response has no body.');
  const chunks = [];
  let total = 0;
  for await (const chunk of response.body) {
    const buffer = Buffer.from(chunk);
    total += buffer.length;
    if (total > maximumBytes) {
      try { await response.body.cancel(); } catch {}
      throw new Error('Animated artwork source exceeds the size limit.');
    }
    chunks.push(buffer);
  }
  return Buffer.concat(chunks, total);
}

function transcodeMotionToGif(input, executable) {
  return new Promise((resolve, reject) => {
    const args = [
      '-hide_banner', '-loglevel', 'error',
      '-i', 'pipe:0', '-t', '3', '-an',
      '-vf', 'fps=8,scale=240:-1:flags=lanczos',
      '-loop', '0', '-f', 'gif', 'pipe:1',
    ];
    const child = spawn(executable, args, { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });
    const output = [];
    let outputBytes = 0;
    let stderr = '';
    let settled = false;
    let tooLarge = false;
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill('SIGKILL');
    }, 15000);
    const finish = (error, buffer) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (error) reject(error);
      else resolve(buffer);
    };
    child.stdout.on('data', (chunk) => {
      outputBytes += chunk.length;
      if (outputBytes > MAX_MOTION_GIF_BYTES) {
        tooLarge = true;
        child.kill('SIGKILL');
        return;
      }
      output.push(chunk);
    });
    child.stderr.on('data', (chunk) => {
      stderr = (stderr + chunk.toString()).slice(-1800);
    });
    child.on('error', (error) => finish(error));
    child.on('close', (code, signal) => {
      if (tooLarge) return finish(new Error('Animated GIF exceeds the Discord upload limit.'));
      if (timedOut) return finish(new Error('Animated cover conversion timed out.'));
      if (code !== 0) return finish(new Error('FFmpeg motion-art conversion failed (' + (signal || code) + '): ' + stderr.trim()));
      const gif = Buffer.concat(output, outputBytes);
      if (gif.length < 20 || gif.toString('ascii', 0, 3) !== 'GIF') {
        return finish(new Error('FFmpeg did not return a valid GIF.'));
      }
      return finish(null, gif);
    });
    child.stdin.on('error', () => {});
    child.stdin.end(input);
  });
}

function transcodeMotionUrlToGif(url, executable, extraHeaders = {}) {
  return new Promise((resolve, reject) => {
    const headers = {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/154.0.0.0 Safari/537.36',
      Referer: 'https://music.apple.com/',
      Origin: 'https://music.apple.com',
      ...extraHeaders,
    };
    const headerText = Object.entries(headers).map(([key, value]) => key + ': ' + value + '\r\n').join('');
    const args = [
      '-hide_banner', '-loglevel', 'error',
      '-user_agent', headers['User-Agent'],
      '-headers', headerText,
      '-i', url, '-t', '3', '-an',
      '-vf', 'fps=8,scale=240:-1:flags=lanczos',
      '-loop', '0', '-f', 'gif', 'pipe:1',
    ];
    const child = spawn(executable, args, { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
    const output = [];
    let outputBytes = 0;
    let stderr = '';
    let settled = false;
    let tooLarge = false;
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill('SIGKILL');
    }, MOTION_TIMEOUT_MS);
    const finish = (error, buffer) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (error) reject(error);
      else resolve(buffer);
    };
    child.stdout.on('data', (chunk) => {
      outputBytes += chunk.length;
      if (outputBytes > MAX_MOTION_GIF_BYTES) {
        tooLarge = true;
        child.kill('SIGKILL');
        return;
      }
      output.push(chunk);
    });
    child.stderr.on('data', (chunk) => {
      stderr = (stderr + chunk.toString()).slice(-1800);
    });
    child.on('error', (error) => finish(error));
    child.on('close', (code, signal) => {
      if (tooLarge) return finish(new Error('Animated GIF exceeds the Discord upload limit.'));
      if (timedOut) return finish(new Error('Animated cover conversion timed out.'));
      if (code !== 0) return finish(new Error('FFmpeg could not read motion artwork (' + (signal || code) + '): ' + stderr.trim()));
      const gif = Buffer.concat(output, outputBytes);
      if (gif.length < 20 || gif.toString('ascii', 0, 3) !== 'GIF') {
        return finish(new Error('FFmpeg did not return a valid GIF.'));
      }
      return finish(null, gif);
    });
  });
}

function allowedAppleMediaUrl(value, hls = false) {
  const raw = safeHttpsUrl(value);
  if (!raw) return '';
  try {
    const url = new URL(raw);
    const host = url.hostname.toLowerCase();
    const allowed = host === 'mvod.itunes.apple.com' ||
      host === 'itunes.apple.com' || host.endsWith('.itunes.apple.com') ||
      host === 'music.apple.com' || host.endsWith('.music.apple.com') ||
      host === 'mzstatic.com' || host.endsWith('.mzstatic.com');
    if (!allowed) return '';
    const extension = hls ? /\.m3u8(?:[?#]|$)/i : /\.(?:mp4|m4v|webm)(?:[?#]|$)/i;
    return extension.test(url.toString()) ? url.toString() : '';
  } catch {
    return '';
  }
}

function isVideoResponse(contentType) {
  const value = String(contentType || '').toLowerCase();
  return value.startsWith('video/') || value.includes('octet-stream') || value.includes('application/mp4');
}

function isPrivateLikeHost(hostname) {
  const host = String(hostname || '').toLowerCase();
  return host === 'localhost' || host === '::1' || host.endsWith('.local') ||
    host.endsWith('.internal') || host.startsWith('127.') || host.startsWith('10.') ||
    host.startsWith('192.168.') || host.startsWith('169.254.') ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(host);
}


export function formatTimelineTime(value) {
  const seconds = Math.max(0, Math.floor(Number(value) || 0));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const remainder = seconds % 60;
  return hours > 0
    ? hours + ':' + String(minutes).padStart(2, '0') + ':' + String(remainder).padStart(2, '0')
    : minutes + ':' + String(remainder).padStart(2, '0');
}

export function buildTimelineLine(durationSeconds, positionSeconds = 0) {
  const duration = Math.max(0, Number(durationSeconds) || 0);
  if (!duration) return '';
  const position = Math.min(duration, Math.max(0, Number(positionSeconds) || 0));
  const marker = Math.min(15, Math.floor((position / duration) * 16));
  const bar = Array.from({ length: 16 }, (_, index) =>
    index < marker ? '━' : index === marker ? '●' : '─'
  ).join('');
  return '**Progress**\n`' + formatTimelineTime(position) + '` ' + bar + ' `' + formatTimelineTime(duration) + '`';
}

export class RichPresenceService {
  constructor({ client, config, store, audio }) {
    this.client = client;
    this.config = config;
    this.store = store;
    this.audio = audio;
    this.panelMessage = null;
    this.panelKey = null;
    this.pendingKey = null;
    this.renderGeneration = 0;
    this.renderQueue = Promise.resolve();
    this.communityEntries = [];
    this.communityFetchedAt = 0;
    this.progressTimer = null;
    this.panelTrack = null;
    this.panelLinks = null;
    this.channelWarningShown = false;
    this.attachPermissionWarningShown = false;
    this.canAttachFiles = true;
    this.rpcPresentationKey = 'idle';
    this.rpcPresentation = null;
  }

  apiUrl(pathname) {
    const base = safeHttpUrl(this.config.musApiBaseUrl);
    if (!base) throw new Error('MUS_API_BASE_URL must be an HTTP(S) URL.');
    return new URL(pathname, base).toString();
  }

  updateActivity(track) {
    if (!this.client.user) return;
    const paused = this.audio?.player?.state?.status === 'paused';
    const activities = track ? [{
      name: clean(track.title || 'Unknown track', 128),
      type: ActivityType.Listening,
      state: clean((paused ? 'Paused · ' : '') + (track.artist || 'Unknown artist'), 128),
    }] : [];
    const result = this.client.user.setPresence({ status: 'online', activities });
    Promise.resolve(result).catch((error) => {
      console.warn('[presence] Could not update bot activity: ' + error.message);
    });
  }

  trackKey(track) {
    return track
      ? [track.id || '', track.title || '', track.artist || '', track.album || ''].join('|')
      : 'idle';
  }

  currentPositionSeconds(track, now = Date.now()) {
    const duration = Math.max(0, Number(track?.duration) || 0);
    const startedAt = Number(this.store.state.currentStartedAt) || 0;
    if (!startedAt) return 0;
    const pausedAt = Number(this.store.state.currentPausedAt) || 0;
    const endAt = pausedAt > 0 ? Math.min(pausedAt, now) : now;
    return Math.min(duration || Number.MAX_SAFE_INTEGER, Math.max(0, (endAt - startedAt) / 1000));
  }

  startProgressTicker() {
    if (this.progressTimer || !this.config.nowPlayingChannelId) return;
    this.progressTimer = setInterval(() => {
      const currentKey = this.trackKey(this.store.state.current || null);
      if (currentKey !== this.panelKey) {
        void this.sync();
        return;
      }
      this.renderQueue = this.renderQueue
        .then(() => this.updateProgress())
        .catch((error) => {
          console.warn('[presence] Timeline update failed: ' + error.message);
        });
    }, 15000);
    this.progressTimer.unref?.();
  }

  sync() {
    const track = this.store.state.current || null;
    this.updateActivity(track);
    return Promise.resolve();
  }

  getCompanionState() {
    const track = this.store.state.current || null;
    const applicationId = this.config.rpcApplicationId || this.config.clientId;
    if (!track) {
      this.rpcPresentation = null;
      this.rpcPresentationKey = 'idle';
      return { ok: true, applicationId, playing: false };
    }

    const key = this.trackKey(track);
    if (key !== this.rpcPresentationKey) {
      const links = resolveAppleCatalogLinks(track);
      const directArtwork = safeHttpsUrl(artworkAt(track.artwork || track.thumbnailUrl, PLAYER_ART_PX));
      const fallbackCover = directArtwork || safeHttpsUrl(buildMusCoverUrl(this.config.musApiBaseUrl, track));
      this.rpcPresentationKey = key;
      this.rpcPresentation = { links, coverUrl: fallbackCover };

      // Upgrade the immediate addon thumbnail to matched Apple catalog art and
      // catalog URLs in the background. The companion can display the fallback
      // cover immediately while this lookup runs.
      void this.resolveArtworkAndLinks(track).then((artwork) => {
        if (this.trackKey(this.store.state.current || null) !== key) return;
        this.rpcPresentation = {
          links: artwork.links || links,
          coverUrl: safeHttpsUrl(artwork.coverUrl) || fallbackCover,
        };
      }).catch((error) => {
        console.warn('[presence] Desktop RPC artwork enrichment failed: ' + error.message);
      });
    }

    const presentation = this.rpcPresentation || { links: resolveAppleCatalogLinks(track), coverUrl: '' };
    const links = presentation.links || resolveAppleCatalogLinks(track);
    const duration = Math.max(0, Number(track.duration) || 0);
    const paused = Boolean(Number(this.store.state.currentPausedAt)) ||
      this.audio?.player?.state?.status === 'paused';

    return {
      ok: true,
      applicationId,
      playing: true,
      paused,
      title: clean(track.title || 'Unknown title', 180),
      artist: clean(track.artist || links.artistName || 'Unknown artist', 180),
      album: clean(track.album || links.albumName || '', 180),
      duration,
      positionSeconds: this.currentPositionSeconds(track),
      coverUrl: presentation.coverUrl || '',
      songUrl: safeHttpsUrl(links.songUrl),
      artistUrl: safeHttpsUrl(links.artistUrl),
      albumUrl: safeHttpsUrl(links.albumUrl),
      playUrl: buildBitChordPlayUrl(track),
      songLinkUrl: buildSongLinkUrl(links.trackId, links.songUrl),
    };
  }

  async fetchJson(url, options = {}) {
    const { timeoutMs = 18000, ...fetchOptions } = options;
    const response = await fetch(url, {
      ...fetchOptions,
      headers: {
        accept: 'application/json',
        'user-agent': MEDIA_USER_AGENT,
        ...(fetchOptions.headers || {}),
      },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) throw new Error('HTTP ' + response.status + ' from ' + new URL(url).host + '.');
    return response.json();
  }

  async resolveBitChordStaticArtwork(track) {
    const candidate = artworkAt(track.artwork || track.thumbnailUrl, PLAYER_ART_PX);
    if (!candidate) return '';
    if (!isYouTubeThumbnailUrl(candidate)) return candidate;

    const fallback = youTubeThumbnailFallback(candidate);
    try {
      const response = await fetch(candidate, {
        method: 'HEAD',
        headers: { accept: 'image/*' },
        signal: AbortSignal.timeout(4000),
      });
      if (response.ok) return candidate;
      if (response.status === 404 && fallback) return fallback;
      return fallback || candidate;
    } catch {
      return fallback || candidate;
    }
  }

  async resolveArtworkAndLinks(track) {
    let appleArtwork = null;
    const appleLookup = new URL(this.apiUrl('/api/apple/animated'));
    appleLookup.searchParams.set('title', cleanMotionTitle(track.title));
    appleLookup.searchParams.set('artist', clean(track.artist, 180));
    if (track.album) appleLookup.searchParams.set('album', clean(track.album, 180));
    const suppliedAppleUrl = safeHttpUrl(track.appleUrl || track.appleMusicUrl || track.trackUrl);
    if (suppliedAppleUrl) appleLookup.searchParams.set('appleUrl', suppliedAppleUrl);
    const suppliedTrackId = extractAppleTrackId(track.appleUrl || track.appleMusicUrl);
    if (suppliedTrackId) appleLookup.searchParams.set('trackId', suppliedTrackId);
    if (track.isrc) appleLookup.searchParams.set('isrc', clean(track.isrc, 32));
    const storefront = this.storefrontFromAppleUrl(suppliedAppleUrl);
    if (storefront) appleLookup.searchParams.set('storefront', storefront);
    // Request motion artwork as well as the matching high-resolution static cover.
    appleLookup.searchParams.set('retryMotion', '1');

    try {
      const result = await this.fetchJson(appleLookup.toString(), { timeoutMs: 24000 });
      if (result?.ok && canvasArtworkMatches({
        title: result.title,
        artist: result.artist,
        album: result.album,
      }, track)) {
        appleArtwork = result;
      } else if (result?.ok) {
        console.warn('[presence] Rejected Apple artwork that did not match the playing track.');
      }
    } catch (error) {
      console.warn('[presence] Apple artwork lookup failed: ' + error.message);
    }

    const apple = appleArtwork || {};
    const appleTrackId = extractAppleTrackId(apple.trackId) ||
      extractAppleTrackId(apple.appleUrl) ||
      suppliedTrackId;
    let songMetadata = {};
    if (appleTrackId) {
      try {
        const metadataUrl = new URL(this.apiUrl('/api/apple/song-metadata'));
        metadataUrl.searchParams.set('id', appleTrackId);
        if (storefront) metadataUrl.searchParams.set('storefront', storefront);
        songMetadata = await this.fetchJson(metadataUrl.toString());
      } catch (error) {
        console.warn('[presence] Apple catalog relationship lookup failed: ' + error.message);
      }
    }

    const appleAssets = {
      assets: {
        appleMusic: {
          trackId: apple.trackId || appleTrackId || null,
          albumId: apple.albumId || null,
          appleUrl: apple.appleUrl || suppliedAppleUrl || null,
        },
      },
    };
    const links = resolveAppleCatalogLinks(track, appleAssets, songMetadata);
    const musApiCover = safeHttpUrl(apple.coverUrl || apple.posterUrl);
    const bitChordCover = await this.resolveBitChordStaticArtwork(track);
    // Prefer Mus-API's matched high-resolution Apple album artwork for every source.
    // If Apple has no catalog match, retain BitChord's 1200px source thumbnail.
    let coverUrl = musApiCover || bitChordCover;
    // The generic Spotify/Apple redirect is deliberately last: /api/cover can be
    // broader than the stricter Apple artwork resolver and may return a placeholder.
    if (!coverUrl && !bitChordCover) coverUrl = buildMusCoverUrl(this.config.musApiBaseUrl, track);
    return { links, coverUrl, appleArtwork };
  }


  async fetchMotionBuffer(url, { allowedOrigin = '', allowedHosts = [], headers = {} } = {}) {
    const safe = safeHttpsUrl(url);
    if (!safe) return null;
    const parsed = new URL(safe);
    if (isPrivateLikeHost(parsed.hostname)) return null;
    if (allowedOrigin && parsed.origin !== allowedOrigin) return null;
    if (allowedHosts.length && !allowedHosts.includes(parsed.hostname.toLowerCase())) return null;

    const response = await fetch(safe, {
      headers: {
        accept: 'video/mp4,video/*;q=0.9,application/octet-stream;q=0.8,*/*;q=0.1',
        'user-agent': MEDIA_USER_AGENT,
        ...headers,
      },
      signal: AbortSignal.timeout(MOTION_TIMEOUT_MS),
    });
    if (!response.ok || !isVideoResponse(response.headers.get('content-type'))) return null;
    return readBoundedBody(response, MAX_MOTION_SOURCE_BYTES);
  }

  async fetchAppleMotion(track, artwork) {
    const base = safeHttpUrl(this.config.musApiBaseUrl);
    if (!base) return null;
    let metadata = artwork?.appleArtwork || null;
    // Normally resolveArtworkAndLinks has already asked Mus-API for this data.
    // Retry only when that lookup failed, keeping Apple ahead of the other sources.
    if (!metadata) {
      const url = new URL('/api/apple/animated', base);
      url.searchParams.set('title', cleanMotionTitle(track.title));
      url.searchParams.set('artist', clean(track.artist, 180));
      if (track.album) url.searchParams.set('album', clean(track.album, 180));
      const appleUrl = safeHttpUrl(track.appleUrl || track.appleMusicUrl);
      if (appleUrl) url.searchParams.set('appleUrl', appleUrl);
      const trackId = extractAppleTrackId(appleUrl);
      if (trackId) url.searchParams.set('trackId', trackId);
      if (track.isrc) url.searchParams.set('isrc', clean(track.isrc, 32));
      const storefront = this.storefrontFromAppleUrl(appleUrl);
      if (storefront) url.searchParams.set('storefront', storefront);
      url.searchParams.set('retryMotion', '1');
      try {
        metadata = await this.fetchJson(url.toString(), { timeoutMs: 24000 });
      } catch (error) {
        console.info('[presence] Apple motion-art retry failed: ' + error.message);
        return null;
      }
    }

    if (!metadata?.ok || !canvasArtworkMatches({
      title: metadata.title,
      artist: metadata.artist,
      album: metadata.album,
    }, track)) return null;

    const baseOrigin = new URL(base).origin;
    const directCandidates = [
      metadata.animatedVideoUrl2160,
      metadata.animatedVideoUrlSquare,
      metadata.animatedVideoUrl1080,
      metadata.animatedVideoUrl,
      metadata.videoUrl1080,
      metadata.videoUrl,
      metadata.animatedUrl,
    ];
    for (const candidate of directCandidates) {
      const fileUrl = allowedAppleMediaUrl(candidate);
      if (!fileUrl) continue;
      const proxy = new URL('/api/apple/animated-media', base);
      proxy.searchParams.set('mediaUrl', fileUrl);
      return { url: proxy.toString(), source: 'Apple Music', allowedOrigin: baseOrigin };
    }

    const hlsCandidates = [
      metadata.animatedHlsSquare,
      metadata.animatedHls,
      metadata.animatedHlsTall,
    ];
    for (const candidate of hlsCandidates) {
      const hlsUrl = allowedAppleMediaUrl(candidate, true);
      if (hlsUrl) {
        return {
          url: hlsUrl,
          kind: 'hls',
          source: 'Apple Music',
          headers: { Referer: 'https://music.apple.com/', Origin: 'https://music.apple.com' },
        };
      }
    }
    return null;
  }


  storefrontFromAppleUrl(value) {
    try {
      const part = new URL(value).pathname.split('/').filter(Boolean)[0] || '';
      return /^[a-z]{2}$/i.test(part) ? part.toLowerCase() : '';
    } catch {
      return '';
    }
  }

  async fetchTidalMotion(track) {
    const query = [clean(track.album, 180), clean(track.artist, 180), cleanMotionTitle(track.title)]
      .filter(Boolean).join(' ');
    if (!query) return null;
    const url = new URL(TIDAL_SEARCH_URL);
    url.searchParams.set('query', query);
    url.searchParams.set('limit', '10');
    url.searchParams.set('types', 'TRACKS');
    url.searchParams.set('countryCode', 'US');

    let payload;
    try {
      payload = await this.fetchJson(url.toString(), {
        timeoutMs: 14000,
        headers: { 'X-Tidal-Token': TIDAL_EMBED_TOKEN },
      });
    } catch (error) {
      console.info('[presence] Tidal motion-art lookup failed: ' + error.message);
      return null;
    }

    const items = Array.isArray(payload?.tracks?.items) ? payload.tracks.items : [];
    for (const item of items) {
      const artists = Array.isArray(item?.artists)
        ? item.artists.map((artist) => clean(artist?.name, 180)).filter(Boolean).join(', ')
        : '';
      const album = clean(item?.album?.title, 180);
      if (!artists) continue;
      if (!canvasArtworkMatches({
        title: clean(item?.title, 180),
        artist: artists,
        album,
      }, track)) continue;

      const videoUrl = tidalVideoCoverUrl(item?.album?.videoCover);
      if (videoUrl) return { url: videoUrl, source: 'Tidal', allowedHosts: ['resources.tidal.com'] };
    }
    return null;
  }

  async getCommunityCanvasEntries() {
    const now = Date.now();
    if (now - this.communityFetchedAt < COMMUNITY_CANVAS_TTL_MS) return this.communityEntries;
    try {
      const payload = await this.fetchJson(COMMUNITY_CANVAS_URL, { timeoutMs: 12000 });
      const entries = Array.isArray(payload?.items) ? payload.items : [];
      this.communityEntries = entries.map((entry) => ({
        title: clean(entry?.song, 180),
        artist: clean(entry?.artist, 180),
        album: clean(entry?.album, 180),
        url: safeHttpsUrl(entry?.url),
      })).filter((entry) => entry.title && entry.artist && entry.url);
    } catch (error) {
      console.info('[presence] Community Canvas index unavailable: ' + error.message);
    } finally {
      this.communityFetchedAt = now;
    }
    return this.communityEntries;
  }

  async fetchCommunityMotion(track) {
    const entries = await this.getCommunityCanvasEntries();
    const hit = entries.find((entry) => canvasArtworkMatches(entry, track));
    return hit ? { url: hit.url, source: 'Community Canvas' } : null;
  }

  async fetchSpotifyMotion(track) {
    const base = safeHttpUrl(this.config.musApiBaseUrl);
    if (!base) return null;
    const lookup = new URL('/api/spotify/canvas', base);
    lookup.searchParams.set('title', cleanMotionTitle(track.title));
    lookup.searchParams.set('artist', clean(track.artist, 180));
    if (track.album) lookup.searchParams.set('album', clean(track.album, 180));
    if (track.isrc) lookup.searchParams.set('isrc', clean(track.isrc, 32));
    if (track.duration) lookup.searchParams.set('durationMs', String(Math.round(Number(track.duration) * 1000)));

    let mediaUrl = '';
    try {
      const payload = await this.fetchJson(lookup.toString(), { timeoutMs: 26000 });
      mediaUrl = clean(payload?.canvasMediaUrl, 4096);
    } catch (error) {
      console.info('[presence] Spotify Canvas lookup failed: ' + error.message);
    }
    if (!mediaUrl) return null;
    try {
      const resolved = new URL(mediaUrl, base);
      if (resolved.origin !== new URL(base).origin) return null;
      return { url: resolved.toString(), source: 'Spotify', allowedOrigin: new URL(base).origin };
    } catch {
      return null;
    }
  }


  async transcodeResolvedMotion(motion) {
    const executable = this.config.ffmpegPath || ffmpegStatic || 'ffmpeg';
    if (motion.kind === 'hls') {
      return transcodeMotionUrlToGif(motion.url, executable, motion.headers || {});
    }
    const bytes = await this.fetchMotionBuffer(motion.url, {
      allowedOrigin: motion.allowedOrigin || '',
      allowedHosts: motion.allowedHosts || [],
    });
    if (!bytes) return null;
    return transcodeMotionToGif(bytes, executable);
  }

  async fetchAnimatedGif(track, artwork) {
    // Mirror BitChord's default CanvasRepository order. Spotify is last because
    // its account-backed Web Player lookup is the heaviest source.
    const sources = [
      () => this.fetchAppleMotion(track, artwork),
      () => this.fetchTidalMotion(track),
      () => this.fetchCommunityMotion(track),
      () => this.fetchSpotifyMotion(track),
    ];
    for (const lookup of sources) {
      let motion = null;
      try {
        motion = await lookup();
        if (!motion?.url) continue;
        const gif = await this.transcodeResolvedMotion(motion);
        if (gif?.length) {
          console.info('[presence] Using ' + motion.source + ' animated cover for ' + clean(track.title, 100) + '.');
          return gif;
        }
      } catch (error) {
        console.info('[presence] ' + (motion?.source || 'Motion artwork') + ' failed: ' + error.message);
      }
    }
    console.info('[presence] No matching animated cover found for ' + clean(track.title, 100) + '.');
    return null;
  }

  async getChannel() {
    const channel = await this.client.channels.fetch(this.config.nowPlayingChannelId);
    if (!channel?.isTextBased?.() || typeof channel.send !== 'function' || !channel.guild) {
      throw new Error('DISCORD_NOW_PLAYING_CHANNEL_ID must point to a server text channel.');
    }
    if (channel.guildId && channel.guildId !== this.config.guildId()) {
      throw new Error('The now-playing channel must be inside DISCORD_GUILD_ID.');
    }

    const permissions = channel.permissionsFor?.(this.client.user);
    if (!permissions) throw new Error('Could not inspect the bot permissions in the Now Playing channel.');
    const required = [
      ['View Channel', PermissionFlagsBits.ViewChannel],
      ['Send Messages', PermissionFlagsBits.SendMessages],
      ['Embed Links', PermissionFlagsBits.EmbedLinks],
      ['Read Message History', PermissionFlagsBits.ReadMessageHistory],
    ];
    const missing = required.filter(([, flag]) => !permissions.has(flag)).map(([name]) => name);
    if (missing.length) {
      throw new Error('The bot is missing these Now Playing channel permissions: ' + missing.join(', ') + '.');
    }

    this.canAttachFiles = permissions.has(PermissionFlagsBits.AttachFiles);
    if (!this.canAttachFiles && !this.attachPermissionWarningShown) {
      console.warn('[presence] Attach Files is not allowed in the Now Playing channel; animated covers will be skipped, but static covers and controls will still be posted.');
      this.attachPermissionWarningShown = true;
    }
    return channel;
  }

  async getMessage(channel) {
    if (this.panelMessage?.channelId === channel.id) return this.panelMessage;
    const messageId = this.store.state.nowPlayingMessageId;
    if (messageId) {
      const saved = await channel.messages.fetch(messageId).catch(() => null);
      if (saved) {
        this.panelMessage = saved;
        return saved;
      }
    }
    return null;
  }

  async updateProgress() {
    const track = this.store.state.current || null;
    if (!track || !this.panelTrack || this.trackKey(track) !== this.panelKey) return;
    const channel = await this.getChannel();
    const message = this.panelMessage || await this.getMessage(channel);
    if (!message?.embeds?.length) return;

    const embed = new EmbedBuilder(message.embeds[0].toJSON());
    embed.setDescription(this.buildTrackDescription(
      track,
      this.panelLinks || resolveAppleCatalogLinks(track),
      this.currentPositionSeconds(track),
    ));
    this.panelMessage = await message.edit({ embeds: [embed] });
  }

  buildTrackDescription(track, links, positionSeconds = 0) {
    const escape = (value) => clean(value, 180).replace(/([*_~|>])/g, '\\$1');
    const artist = clean(links.artistName || track.artist || 'Unknown artist', 180);
    const artistUrl = safeHttpUrl(links.artistUrl) ||
      'https://music.apple.com/us/search?term=' + encodeURIComponent(artist);
    const album = clean(links.albumName || track.album, 180);
    const albumUrl = safeHttpUrl(links.albumUrl) ||
      (album ? 'https://music.apple.com/us/search?term=' + encodeURIComponent([album, artist].join(' ')) : '');
    const parts = ['**Artist:** [' + escape(artist) + '](' + artistUrl + ')'];
    if (album) parts.push('**EP / Album:** [' + escape(album) + '](' + albumUrl + ')');
    const timeline = buildTimelineLine(track.duration, positionSeconds);
    if (timeline) parts.push(timeline);
    return parts.join('\n\n');
  }

  buildIdlePayload() {
    const embed = new EmbedBuilder()
      .setColor(0xfd3f57)
      .setAuthor({ name: 'BitChord · Now Playing' })
      .setDescription('Nothing is playing right now.');
    return { embeds: [embed], components: [], files: [], attachments: [] };
  }

  buildTrackPayload(track, links, coverUrl, animatedGif, positionSeconds = 0) {
    const title = clean(track.title || 'Unknown title', 256);
    const songUrl = safeHttpUrl(links.songUrl) ||
      'https://music.apple.com/us/search?term=' + encodeURIComponent([title, track.artist || ''].filter(Boolean).join(' '));
    const resolvedCover = safeHttpUrl(coverUrl);
    const embed = new EmbedBuilder()
      .setColor(0xfd3f57)
      .setAuthor({ name: 'BitChord · Now Playing' })
      .setTitle(title)
      .setURL(songUrl)
      .setDescription(this.buildTrackDescription(track, links, positionSeconds));

    if (animatedGif?.length) {
      if (resolvedCover) embed.setThumbnail(resolvedCover);
      embed.setImage('attachment://motion-cover.gif');
    } else if (resolvedCover) {
      embed.setImage(resolvedCover);
    }

    const duration = Math.max(0, Math.floor(Number(track.duration) || 0));
    embed.setFooter({
      text: duration
        ? 'BitChord · ' + formatTimelineTime(duration)
        : 'BitChord · Playing in the voice channel',
    });

    const playUrl = buildBitChordPlayUrl(track);
    const songLink = buildSongLinkUrl(links.trackId, songUrl);
    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setLabel('Play in BitChord').setStyle(ButtonStyle.Link).setURL(playUrl),
      new ButtonBuilder().setLabel('song.link').setStyle(ButtonStyle.Link).setURL(songLink),
    );
    const files = animatedGif?.length
      ? [new AttachmentBuilder(animatedGif, { name: 'motion-cover.gif' })]
      : [];
    return { embeds: [embed], components: [row], files, attachments: [] };
  }

  async renderPanel(track, generation) {
    const channel = await this.getChannel();
    let payload = this.buildIdlePayload();
    let initialLinks = null;
    let fallbackCover = '';

    if (track) {
      // Publish useful content immediately. Apple catalog and animated-art
      // providers can be slow or unavailable, so they must never block the card.
      initialLinks = resolveAppleCatalogLinks(track);
      fallbackCover = safeHttpUrl(track.artwork || track.thumbnailUrl) ||
        buildMusCoverUrl(this.config.musApiBaseUrl, track);
      payload = this.buildTrackPayload(
        track,
        initialLinks,
        fallbackCover,
        null,
        this.currentPositionSeconds(track),
      );
    }

    if (generation !== this.renderGeneration) return;
    const message = await this.getMessage(channel);
    if (message) {
      try {
        this.panelMessage = await message.edit(payload);
      } catch (error) {
        if (Number(error.code) === 10008) {
          this.panelMessage = null;
        } else {
          throw new Error('Could not edit the existing Now Playing message (Discord ' +
            (error.code || error.status || 'unknown') + '): ' + error.message);
        }
      }
    }
    if (!this.panelMessage) {
      this.panelMessage = await channel.send(payload);
      await this.store.update((state) => { state.nowPlayingMessageId = this.panelMessage.id; });
    }

    this.panelTrack = track;
    this.panelLinks = initialLinks;
    if (track && generation === this.renderGeneration) {
      console.info('[presence] Initial Now Playing card published with controls and fallback artwork.');
      void this.enrichPanel(track, generation, fallbackCover).catch((error) => {
        console.warn('[presence] Now Playing card enrichment failed: ' + error.message);
      });
    }
  }

  async enrichPanel(track, generation, fallbackCover) {
    const isCurrent = () => generation === this.renderGeneration &&
      this.trackKey(this.store.state.current || null) === this.trackKey(track);
    let artwork;
    try {
      artwork = await this.resolveArtworkAndLinks(track);
    } catch (error) {
      console.warn('[presence] Static artwork / Apple links enrichment failed: ' + error.message);
      return;
    }
    if (!isCurrent()) return;

    const coverUrl = artwork.coverUrl || fallbackCover;
    this.panelLinks = artwork.links;
    await this.updateTrackPresentation(track, artwork.links, coverUrl, null, generation);

    // Motion lookup is intentionally last and asynchronous. If no GIF is found,
    // the already-published static card, links, buttons, and timeline remain live.
    if (!this.canAttachFiles || !isCurrent()) return;
    let animatedGif = null;
    try {
      animatedGif = await this.fetchAnimatedGif(track, artwork);
    } catch (error) {
      console.info('[presence] Animated cover resolution failed: ' + error.message);
    }
    if (animatedGif?.length && isCurrent()) {
      await this.updateTrackPresentation(track, artwork.links, coverUrl, animatedGif, generation);
    }
  }

  async updateTrackPresentation(track, links, coverUrl, animatedGif, generation) {
    if (generation !== this.renderGeneration ||
        this.trackKey(this.store.state.current || null) !== this.trackKey(track)) return;
    const channel = await this.getChannel();
    const message = this.panelMessage || await this.getMessage(channel);
    if (!message) return;
    const payload = this.buildTrackPayload(
      track,
      links,
      coverUrl,
      animatedGif,
      this.currentPositionSeconds(track),
    );
    this.panelMessage = await message.edit(payload);
    this.panelTrack = track;
    this.panelLinks = links;
    console.info(
      '[presence] Enriched Now Playing card: cover=' + Boolean(coverUrl) +
      ', songLink=' + Boolean(links?.songUrl) +
      ', artistLink=' + Boolean(links?.artistUrl) +
      ', albumLink=' + Boolean(links?.albumUrl || track.album) +
      ', animated=' + Boolean(animatedGif?.length) + '.'
    );
  }

}

export { transcodeMotionToGif, transcodeMotionUrlToGif };
