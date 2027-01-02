import { getAppleWebPlayerToken } from './apple-web-token.js';

const WEBPLAYBACK_URL = 'https://play.itunes.apple.com/WebObjects/MZPlay.woa/wa/webPlayback';
const WIDEVINE_CERT_URL = 'https://play.itunes.apple.com/WebObjects/MZPlay.woa/wa/widevineCert';
const LICENSE_URL = 'https://play.itunes.apple.com/WebObjects/MZPlay.woa/wa/acquireWebPlaybackLicense';
const APPLE_ORIGIN = 'https://music.apple.com';
const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/154.0 Safari/537.36';

function clean(value, max = 12000) { return String(value ?? '').trim().slice(0, max); }
function trackId(value) { const id = clean(value, 64); return /^\d+$/.test(id) ? id : ''; }
function language(value) {
  const raw = clean(value, 32).replace(/_/g, '-');
  return /^[A-Za-z]{2,3}(?:-[A-Za-z]{2,4})?$/.test(raw) ? raw : 'en-US';
}
function authHeaders(musicUserToken, bearer, jsonBody = false) {
  return {
    accept: 'application/json',
    authorization: 'Bearer ' + bearer,
    'media-user-token': musicUserToken,
    'Music-User-Token': musicUserToken,
    cookie: 'media-user-token=' + musicUserToken,
    origin: APPLE_ORIGIN,
    referer: APPLE_ORIGIN + '/',
    'user-agent': USER_AGENT,
    ...(jsonBody ? { 'content-type': 'application/json' } : {}),
  };
}
async function readJson(response) {
  const raw = await response.text().catch(() => '');
  let data = null;
  try { data = raw ? JSON.parse(raw) : null; } catch {}
  return data;
}
function assetList(value) {
  if (Array.isArray(value)) return value.filter(asset => asset && typeof asset === 'object');
  return value && typeof value === 'object' ? [value] : [];
}
function normalizePlayback(data, requestedId) {
  const nested = data?.data && typeof data.data === 'object' ? data.data : null;
  const playbackRoot = data?.playback && typeof data.playback === 'object' ? data.playback : null;
  const rawSongList = data?.songList ?? nested?.songList ?? playbackRoot?.songList;
  const songList = Array.isArray(rawSongList) ? rawSongList.filter(song => song && typeof song === 'object')
    : rawSongList && typeof rawSongList === 'object' ? [rawSongList] : [];
  const first = songList[0] || [data?.song, nested?.song, playbackRoot?.song].find(song => song && typeof song === 'object') || null;
  const rawAssets = [
    ...assetList(first?.assets), ...assetList(first?.asset), ...assetList(first?.audioAssets),
    ...assetList(data?.assets), ...assetList(data?.asset), ...assetList(data?.audioAssets),
    ...assetList(nested?.assets), ...assetList(nested?.asset), ...assetList(nested?.audioAssets),
    ...assetList(playbackRoot?.assets), ...assetList(playbackRoot?.asset), ...assetList(playbackRoot?.audioAssets),
  ];
  const seen = new Set();
  const assets = rawAssets.map(asset => ({
    flavor: clean(asset?.flavor || asset?.codec || asset?.kind || asset?.type, 64),
    url: clean(asset?.URL || asset?.url || asset?.mediaURL || asset?.mediaUrl || asset?.streamURL || asset?.streamUrl || asset?.downloadURL || asset?.downloadUrl || asset?.attributes?.URL || asset?.attributes?.url, 3000),
    mimeType: clean(asset?.mimeType || asset?.contentType || asset?.type, 128),
  })).filter(asset => {
    if (!/^https?:\/\//i.test(asset.url) || seen.has(asset.url)) return false;
    seen.add(asset.url);
    return true;
  });
  const directMp4 = assets.find(asset => /\.mp4(?:[?#]|$)/i.test(asset.url));
  const preferred = directMp4 || assets.find(asset => /ctrp/i.test(asset.flavor)) ||
    assets.find(asset => /(?:aac|audio|m4a)/i.test(asset.flavor + ' ' + asset.mimeType + ' ' + asset.url)) || assets[0] || null;
  return {
    trackId: requestedId,
    status: Number(data?.status ?? nested?.status ?? first?.status ?? 0) || 0,
    asset: preferred,
    assets,
    keyURLs: {
      'hls-key-cert-url': clean(first?.['hls-key-cert-url'] || nested?.['hls-key-cert-url'], 3000),
      'hls-key-server-url': clean(first?.['hls-key-server-url'] || nested?.['hls-key-server-url'] || LICENSE_URL, 3000),
      'widevine-cert-url': clean(first?.['widevine-cert-url'] || nested?.['widevine-cert-url'] || WIDEVINE_CERT_URL, 3000),
    },
    source: 'apple-private-webplayback',
  };
}

async function withAppleBearer(fetchImpl, musicUserToken, url, options = {}) {
  let bearer = await getAppleWebPlayerToken(fetchImpl);
  let response = await fetchImpl(url, {
    ...options,
    headers: { ...authHeaders(musicUserToken, bearer, Boolean(options.body)), ...(options.headers || {}) },
    cache: 'no-store',
    signal: options.signal || AbortSignal.timeout(18000),
  });
  if (response.status === 401 || response.status === 403) {
    bearer = await getAppleWebPlayerToken(fetchImpl, { forceRefresh: true });
    response = await fetchImpl(url, {
      ...options,
      headers: { ...authHeaders(musicUserToken, bearer, Boolean(options.body)), ...(options.headers || {}) },
      cache: 'no-store',
      signal: options.signal || AbortSignal.timeout(18000),
    });
  }
  return response;
}

export async function applePrivatePlayback(fetchImpl, musicUserToken, action, body = {}) {
  const token = clean(musicUserToken, 4096);
  if (token.length < 16) return { status: 401, body: { ok: false, error: 'APPLE_MUSIC_SESSION_REQUIRED' } };
  const selected = clean(action, 64).toLowerCase();
  if (selected === 'widevine-cert') {
    const response = await withAppleBearer(fetchImpl, token, WIDEVINE_CERT_URL + '?t=' + Date.now(), {
      method: 'GET', signal: AbortSignal.timeout(12000),
    });
    if (!response.ok) return { status: response.status, body: { ok: false, error: 'APPLE_WIDEVINE_CERT_FAILED' } };
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (!bytes.length || bytes.length > 256 * 1024) return { status: 502, body: { ok: false, error: 'APPLE_WIDEVINE_CERT_INVALID' } };
    return { status: 200, body: { ok: true, certificateBase64: Buffer.from(bytes).toString('base64') } };
  }
  if (selected === 'resolve') {
    const id = trackId(body.trackId || body.adamId || body.salableAdamId);
    if (!id) return { status: 400, body: { ok: false, error: 'APPLE_TRACK_ID_REQUIRED' } };
    const response = await withAppleBearer(fetchImpl, token, WEBPLAYBACK_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ salableAdamId: id, language: language(body.language || body.l) }),
    });
    const data = await readJson(response);
    if (!response.ok || !data) return { status: response.status || 502, body: { ok: false, error: 'APPLE_WEB_PLAYBACK_FAILED' } };
    const playback = normalizePlayback(data, id);
    if (!playback.asset?.url) return { status: 422, body: { ok: false, error: 'APPLE_PRIVATE_WEBPLAYBACK_PROGRESSIVE_ASSET_UNAVAILABLE', playback } };
    return { status: 200, body: { ok: true, playback } };
  }
  if (selected === 'license') {
    const id = trackId(body.trackId || body.adamId);
    const challenge = clean(body.challenge, 512 * 1024);
    const uri = clean(body.trackUri || body.uri, 512 * 1024);
    if (!id || !challenge || !/^data:/i.test(uri) || clean(body.keySystem || 'com.widevine.alpha', 128) !== 'com.widevine.alpha') {
      return { status: 400, body: { ok: false, error: 'APPLE_WIDEVINE_LICENSE_REQUEST_INVALID' } };
    }
    if (!/^[A-Za-z0-9+/_=-]+$/.test(challenge)) return { status: 400, body: { ok: false, error: 'APPLE_WIDEVINE_CHALLENGE_INVALID' } };
    const response = await withAppleBearer(fetchImpl, token, LICENSE_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        challenge,
        'key-system': 'com.widevine.alpha',
        uri,
        adamId: id,
        isLibrary: Boolean(body.isLibrary),
        'user-initiated': true,
      }),
    });
    const data = await readJson(response);
    if (!response.ok || !data) return { status: response.status || 502, body: { ok: false, error: 'APPLE_WIDEVINE_LICENSE_FAILED' } };
    if (data.status !== 0 && data.license == null) return { status: 502, body: { ok: false, error: 'APPLE_WIDEVINE_LICENSE_REFUSED', appleStatus: data.status ?? null } };
    return { status: 200, body: { ok: true, license: typeof data.license === 'string' ? data.license : null, renewAfter: Number(data.renewAfter || 0) || 0 } };
  }
  return { status: 400, body: { ok: false, error: 'APPLE_WEB_PLAYBACK_ACTION_INVALID' } };
}

export async function searchAppleMusic(fetchImpl, musicUserToken, query) {
  const term = clean(query, 100);
  if (term.length < 2) return { status: 200, body: { ok: true, results: [] } };
  const token = clean(musicUserToken, 4096);
  if (token.length < 16) return { status: 401, body: { ok: false, error: 'APPLE_MUSIC_SESSION_REQUIRED' } };
  const url = new URL('https://amp-api.music.apple.com/v1/catalog/us/search');
  url.searchParams.set('term', term);
  url.searchParams.set('types', 'songs,albums,artists,playlists');
  url.searchParams.set('limit', '20');
  const bearer = await getAppleWebPlayerToken(fetchImpl);
  const response = await fetchImpl(url, {
    headers: {
      accept: 'application/json',
      authorization: 'Bearer ' + bearer,
      'media-user-token': token,
      'Music-User-Token': token,
      cookie: 'media-user-token=' + token,
      origin: APPLE_ORIGIN,
      referer: APPLE_ORIGIN + '/',
      'user-agent': USER_AGENT,
    },
    cache: 'no-store',
    signal: AbortSignal.timeout(12000),
  });
  const data = await readJson(response);
  if (!response.ok || !data?.results) return { status: response.status || 502, body: { ok: false, error: 'APPLE_MUSIC_SEARCH_UNAVAILABLE' } };
  const groups = data.results;
  const results = [];
  for (const item of Array.isArray(groups.songs?.data) ? groups.songs.data : []) {
    const a = item.attributes || {};
    results.push({ id: String(item.id), type: 'track', provider: 'apple', appleCatalogId: String(item.id), title: String(a.name || 'Untitled track'), artist: String(a.artistName || 'Unknown artist'), artworkUrl: String(a.artwork?.url || '').replace('{w}', '600').replace('{h}', '600'), durationSeconds: Math.max(0, Math.floor((Number(a.durationInMillis) || 0) / 1000)), externalUrl: String(a.url || '') });
  }
  for (const item of Array.isArray(groups.albums?.data) ? groups.albums.data : []) {
    const a = item.attributes || {};
    results.push({ id: String(item.id), type: 'album', provider: 'apple', title: String(a.name || 'Album'), artist: String(a.artistName || 'Unknown artist'), artworkUrl: String(a.artwork?.url || '').replace('{w}', '600').replace('{h}', '600'), releaseDate: String(a.releaseDate || ''), trackCount: Number(a.trackCount) || 0, externalUrl: String(a.url || '') });
  }
  for (const item of Array.isArray(groups.artists?.data) ? groups.artists.data : []) {
    const a = item.attributes || {};
    results.push({ id: String(item.id), type: 'artist', provider: 'apple', title: String(a.name || 'Artist'), artist: String(a.name || 'Artist'), externalUrl: String(a.url || '') });
  }
  for (const item of Array.isArray(groups.playlists?.data) ? groups.playlists.data : []) {
    const a = item.attributes || {};
    results.push({ id: String(item.id), type: 'playlist', provider: 'apple', title: String(a.name || 'Playlist'), artist: String(a.curatorName || 'Apple Music'), artworkUrl: String(a.artwork?.url || '').replace('{w}', '600').replace('{h}', '600'), trackCount: Number(a.trackCount) || 0, externalUrl: String(a.url || '') });
  }
  return { status: 200, body: { ok: true, results: results.slice(0, 60) } };
}
