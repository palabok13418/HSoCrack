import { createHash } from 'node:crypto';

const YTM_ORIGIN = 'https://music.youtube.com';
const API_KEY = 'AIzaSyC9XL3ZjWddXya6X74dJoCTL-WEYFDNX30';
const CLIENT_VERSION = '1.20270102.01.00';
const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/154.0.0.0 Safari/537.36';
const SONGS_SEARCH_FILTER = 'EgWKAQIIAWoKEAkQBRAKEAMQBA==';

function clean(value, max = 2048) { return String(value ?? '').trim().slice(0, max); }

export function validateYtmCookieHeader(value) {
  const raw = clean(value, 24000);
  if (raw.length < 20 || raw.length > 24000 || /[\r\n\u0000]/.test(raw)) return '';
  const cookies = new Map();
  for (const part of raw.split(';')) {
    const at = part.indexOf('=');
    if (at <= 0) continue;
    const name = part.slice(0, at).trim();
    const content = part.slice(at + 1).trim();
    if (/^[A-Za-z0-9_-]{1,100}$/.test(name) && content && content.length <= 8192) cookies.set(name, content);
  }
  const signedIn = ['SAPISID', '__Secure-3PAPISID', '__Secure-1PAPISID'].some(name => cookies.has(name));
  return signedIn ? [...cookies].map(([name, content]) => name + '=' + content).join('; ') : '';
}

function sapisidHash(cookieHeader) {
  const map = new Map();
  for (const part of String(cookieHeader || '').split(';')) {
    const at = part.indexOf('=');
    if (at > 0) map.set(part.slice(0, at).trim(), part.slice(at + 1).trim());
  }
  let secret = '';
  for (const name of ['SAPISID', '__Secure-3PAPISID', '__Secure-1PAPISID']) {
    if (map.has(name)) { secret = map.get(name); break; }
  }
  if (!secret) return '';
  const timestamp = Math.floor(Date.now() / 1000);
  const digest = createHash('sha1').update(timestamp + ' ' + secret + ' ' + YTM_ORIGIN, 'utf8').digest('hex');
  return 'SAPISIDHASH ' + timestamp + '_' + digest;
}

function readText(value) {
  if (typeof value === 'string') return value.trim();
  if (!value || typeof value !== 'object') return '';
  if (typeof value.simpleText === 'string') return value.simpleText.trim();
  if (Array.isArray(value.runs)) return value.runs.map(run => String(run?.text || '')).join('').trim();
  if (typeof value.text === 'string') return value.text.trim();
  return '';
}

function deepFind(node, predicate, depth = 0) {
  if (!node || typeof node !== 'object' || depth > 14) return null;
  if (predicate(node)) return node;
  const values = Array.isArray(node) ? node : Object.values(node);
  for (const value of values) {
    const found = deepFind(value, predicate, depth + 1);
    if (found) return found;
  }
  return null;
}

function findVideoId(node) {
  const direct = node?.playlistItemData?.videoId ||
    node?.navigationEndpoint?.watchEndpoint?.videoId ||
    node?.overlay?.musicItemThumbnailOverlayRenderer?.content?.musicPlayButtonRenderer?.playNavigationEndpoint?.watchEndpoint?.videoId;
  if (direct) return clean(direct, 64);
  const found = deepFind(node, value => typeof value?.watchEndpoint?.videoId === 'string');
  return clean(found?.watchEndpoint?.videoId || '', 64);
}

function thumbnail(node) {
  const holder = deepFind(node, value => Array.isArray(value?.thumbnails) && value.thumbnails.some(item => item?.url));
  const rows = Array.isArray(holder?.thumbnails) ? holder.thumbnails.filter(item => item?.url) : [];
  rows.sort((a, b) => (Number(b.width) || 0) - (Number(a.width) || 0));
  return clean(rows[0]?.url || '', 2048);
}

function normalizeRenderer(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const columns = Array.isArray(raw.flexColumns) ? raw.flexColumns : [];
  const title = readText(raw.title) || readText(columns[0]?.musicResponsiveListItemFlexColumnRenderer?.text);
  const videoId = findVideoId(raw);
  if (!videoId || !title || /^(deleted video|private video|unavailable video)$/i.test(title)) return null;
  const subtitle = readText(columns[1]?.musicResponsiveListItemFlexColumnRenderer?.text);
  const parts = subtitle.split(/\s+[·•]\s+/).map(part => part.trim()).filter(Boolean);
  const artist = parts[0] || readText(raw.shortBylineText) || 'YouTube Music';
  const durationText = readText(raw.fixedColumns?.[0]?.musicResponsiveListItemFixedColumnRenderer?.text);
  const durationMatch = durationText.match(/^(?:(\d+):)?(\d{1,2}):(\d{2})$/);
  const durationSeconds = durationMatch
    ? Number(durationMatch[1] || 0) * 3600 + Number(durationMatch[2]) * 60 + Number(durationMatch[3])
    : Math.max(0, Number(raw.duration_seconds) || 0);
  return {
    id: videoId, videoId, type: 'track', provider: 'youtube',
    title: title.slice(0, 240), artist: artist.slice(0, 180), durationSeconds,
    artworkUrl: thumbnail(raw),
    externalUrl: 'https://www.youtube.com/watch?v=' + encodeURIComponent(videoId),
  };
}

function extractResults(node, out = [], seen = new Set(), depth = 0) {
  if (!node || typeof node !== 'object' || depth > 20 || out.length >= 60) return out;
  if (Array.isArray(node)) {
    for (const item of node) extractResults(item, out, seen, depth + 1);
    return out;
  }
  for (const key of ['musicResponsiveListItemRenderer', 'musicTwoRowItemRenderer']) {
    if (node[key] && typeof node[key] === 'object') {
      const item = normalizeRenderer(node[key]);
      if (item && !seen.has(item.id)) { seen.add(item.id); out.push(item); }
    }
  }
  for (const [key, value] of Object.entries(node)) {
    if (key !== 'musicResponsiveListItemRenderer' && key !== 'musicTwoRowItemRenderer') extractResults(value, out, seen, depth + 1);
  }
  return out;
}

export async function searchYtmMusic(query, cookieHeader, fetchImpl = fetch) {
  const term = clean(query, 100);
  const cookies = validateYtmCookieHeader(cookieHeader);
  if (!cookies) return { status: 401, body: { ok: false, error: 'YOUTUBE_MUSIC_SESSION_REQUIRED' } };
  if (term.length < 2) return { status: 200, body: { ok: true, results: [] } };
  const authorization = sapisidHash(cookies);
  if (!authorization) return { status: 401, body: { ok: false, error: 'YOUTUBE_MUSIC_SESSION_INVALID' } };
  const url = new URL(YTM_ORIGIN + '/youtubei/v1/search');
  url.searchParams.set('key', API_KEY);
  url.searchParams.set('prettyPrint', 'false');
  const response = await fetchImpl(url, {
    method: 'POST',
    headers: {
      accept: 'application/json', 'content-type': 'application/json',
      authorization, cookie: cookies, origin: YTM_ORIGIN, referer: YTM_ORIGIN + '/',
      'user-agent': USER_AGENT, 'x-goog-authuser': '0',
      'x-youtube-client-name': 'WEB_REMIX', 'x-youtube-client-version': CLIENT_VERSION,
    },
    body: JSON.stringify({
      context: { client: { clientName: 'WEB_REMIX', clientVersion: CLIENT_VERSION, hl: 'en', gl: 'US' }, user: {} },
      query: term, params: SONGS_SEARCH_FILTER,
    }),
    cache: 'no-store',
    signal: AbortSignal.timeout(12000),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) return { status: response.status === 401 || response.status === 403 ? 401 : 502, body: { ok: false, error: response.status === 401 || response.status === 403 ? 'YOUTUBE_MUSIC_SESSION_INVALID' : 'YOUTUBE_MUSIC_SEARCH_UNAVAILABLE' } };
  return { status: 200, body: { ok: true, provider: 'youtube', results: extractResults(data).slice(0, 60) } };
}

export async function resolveYtmAudio(videoId, cookieHeader, fetchImpl = fetch) {
  const id = clean(videoId, 11);
  if (!/^[A-Za-z0-9_-]{11}$/.test(id)) {
    return { status: 400, body: { ok: false, error: 'INVALID_YOUTUBE_VIDEO_ID' } };
  }
  const cookies = validateYtmCookieHeader(cookieHeader);
  if (!cookies) return { status: 401, body: { ok: false, error: 'YOUTUBE_MUSIC_SESSION_REQUIRED' } };
  const authorization = sapisidHash(cookies);
  if (!authorization) return { status: 401, body: { ok: false, error: 'YOUTUBE_MUSIC_SESSION_INVALID' } };

  const url = new URL(YTM_ORIGIN + '/youtubei/v1/player');
  url.searchParams.set('key', API_KEY);
  url.searchParams.set('prettyPrint', 'false');
  const response = await fetchImpl(url, {
    method: 'POST',
    headers: {
      accept: 'application/json', 'content-type': 'application/json',
      authorization, cookie: cookies, origin: YTM_ORIGIN, referer: YTM_ORIGIN + '/',
      'user-agent': USER_AGENT, 'x-goog-authuser': '0',
      'x-youtube-client-name': 'WEB_REMIX', 'x-youtube-client-version': CLIENT_VERSION,
    },
    body: JSON.stringify({
      context: { client: { clientName: 'WEB_REMIX', clientVersion: CLIENT_VERSION, hl: 'en', gl: 'US' }, user: {} },
      videoId: id,
      contentCheckOk: true,
      racyCheckOk: true,
    }),
    cache: 'no-store',
    signal: AbortSignal.timeout(12000),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const unauthorized = response.status === 401 || response.status === 403;
    return { status: unauthorized ? 401 : 502, body: { ok: false, error: unauthorized ? 'YOUTUBE_MUSIC_SESSION_INVALID' : 'YOUTUBE_MUSIC_PLAYBACK_UNAVAILABLE' } };
  }
  if (data?.playabilityStatus?.status && data.playabilityStatus.status !== 'OK') {
    return { status: 409, body: { ok: false, error: 'YOUTUBE_MUSIC_TRACK_UNAVAILABLE' } };
  }

  // HSoCrack only accepts an already-resolved, direct audio file URL. It does
  // not decode signatureCipher, DASH/HLS manifests, SABR responses or DRM.
  const formats = Array.isArray(data?.streamingData?.adaptiveFormats) ? data.streamingData.adaptiveFormats : [];
  const candidates = formats.flatMap((format) => {
    const mimeType = clean(format?.mimeType, 160);
    const rawUrl = clean(format?.url, 4096);
    if (!mimeType.toLowerCase().startsWith('audio/') || !rawUrl ||
        format?.signatureCipher || format?.cipher || format?.drmFamilies?.length ||
        format?.isEncrypted === true || format?.hasDrm === true) return [];
    let parsed;
    try { parsed = new URL(rawUrl); } catch { return []; }
    const host = parsed.hostname.toLowerCase();
    if (parsed.protocol !== 'https:' || parsed.username || parsed.password ||
        !(host === 'googlevideo.com' || host.endsWith('.googlevideo.com')) ||
        /\.(?:m3u8|mpd)$/i.test(parsed.pathname)) return [];
    return [{
      url: parsed.toString(),
      mimeType,
      bitrate: Math.max(0, Number(format.bitrate) || 0),
      quality: clean(format.audioQuality || format.qualityLabel || '', 80),
    }];
  }).sort((a, b) => b.bitrate - a.bitrate);

  const selected = candidates[0];
  if (!selected) {
    return { status: 409, body: { ok: false, error: 'YOUTUBE_MUSIC_DIRECT_AUDIO_UNAVAILABLE' } };
  }
  const details = data.videoDetails || {};
  return {
    status: 200,
    body: {
      ok: true,
      provider: 'youtube',
      audioUrl: selected.url,
      mimeType: selected.mimeType,
      bitrate: selected.bitrate || null,
      quality: selected.quality,
      title: clean(details.title, 200),
      artist: clean(details.author, 160),
      durationSeconds: Math.max(0, Number(details.lengthSeconds) || 0),
    },
  };
}
