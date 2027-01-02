import { getAppleWebPlayerToken } from './apple-web-token.js';

const API_ORIGIN = 'https://amp-api.music.apple.com';
const API_ROOT = '/v1';
const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/154.0 Safari/537.36';

function clean(value, max = 240) {
  return String(value ?? '').trim().slice(0, max);
}

function safeResourceId(value) {
  const id = clean(value, 128);
  return /^[A-Za-z0-9.-]{1,128}$/.test(id) ? id : '';
}

function artwork(value, width = 600, height = 600) {
  return clean(value, 2048).replace('{w}', String(width)).replace('{h}', String(height));
}

function attributes(resource) {
  return resource?.attributes && typeof resource.attributes === 'object'
    ? resource.attributes
    : {};
}

function playCatalogId(resource) {
  const attrs = attributes(resource);
  const playParams = attrs.playParams && typeof attrs.playParams === 'object' ? attrs.playParams : {};
  const id = clean(playParams.catalogId || playParams.id || resource?.id, 64);
  return /^\d{1,20}$/.test(id) ? id : '';
}

function normalizeTrack(resource) {
  if (!resource || typeof resource !== 'object') return null;
  const attrs = attributes(resource);
  const catalogId = playCatalogId(resource);
  const title = clean(attrs.name || attrs.title, 240);
  if (!title) return null;
  const durationMillis = Number(attrs.durationInMillis || attrs.durationMillis || 0);
  return {
    id: catalogId || clean(resource.id, 128),
    libraryId: clean(resource.id, 128),
    appleCatalogId: catalogId,
    type: 'track',
    provider: 'apple',
    title,
    artist: clean(attrs.artistName || 'Unknown artist', 180),
    artists: Array.isArray(attrs.artistName) ? attrs.artistName : undefined,
    album: clean(attrs.albumName || '', 180),
    artworkUrl: artwork(attrs.artwork?.url || attrs.artworkUrl),
    hasLyrics: attrs.hasLyrics === true,
    durationSeconds: Math.max(0, Math.floor(durationMillis / 1000)),
    inLibrary: String(resource.type || '').startsWith('library-') || Boolean(resource.id && String(resource.id).startsWith('i.')),
    externalUrl: clean(attrs.url || '', 2048),
    uri: clean(attrs.playParams?.catalogId || '', 64),
  };
}

function normalizeResource(resource) {
  if (!resource || typeof resource !== 'object') return null;
  const type = clean(resource.type, 80).toLowerCase();
  const attrs = attributes(resource);
  if (type.includes('song') || type.includes('track')) return normalizeTrack(resource);
  const base = {
    id: clean(resource.id, 128),
    provider: 'apple',
    title: clean(attrs.name || attrs.title, 240),
    artist: clean(attrs.artistName || attrs.curatorName || attrs.name || 'Apple Music', 180),
    artworkUrl: artwork(attrs.artwork?.url || attrs.artworkUrl),
    externalUrl: clean(attrs.url || '', 2048),
    source: type.startsWith('library-') ? 'library' : 'catalog',
    type: 'album',
  };
  if (!base.id || !base.title) return null;
  if (type.includes('playlist')) {
    return {
      ...base,
      type: 'playlist',
      artist: clean(attrs.curatorName || attrs.name || 'Apple Music', 180),
      trackCount: Math.max(0, Number(attrs.trackCount || attrs.trackCountHint || 0)),
      source: type.startsWith('library-') ? 'library' : 'catalog',
    };
  }
  if (type.includes('artist')) {
    return {
      ...base,
      type: 'artist',
      name: base.title,
      image: base.artworkUrl,
    };
  }
  if (type.includes('station')) {
    return { ...base, type: 'station' };
  }
  return {
    ...base,
    type: 'album',
    releaseDate: clean(attrs.releaseDate || '', 32),
    trackCount: Math.max(0, Number(attrs.trackCount || 0)),
    source: type.startsWith('library-') ? 'library' : 'catalog',
  };
}

function resourceRows(payload) {
  if (Array.isArray(payload?.data)) return payload.data;
  if (Array.isArray(payload?.results?.data)) return payload.results.data;
  if (Array.isArray(payload?.included)) return payload.included;
  return [];
}

async function requestAppleApi(fetchImpl, musicUserToken, path, options = {}) {
  const token = clean(musicUserToken, 4096);
  if (token.length < 16) {
    return { ok: false, status: 401, error: 'APPLE_MUSIC_SESSION_REQUIRED', data: null };
  }
  const pathname = String(path || '');
  if (!pathname.startsWith(API_ROOT + '/') || pathname.startsWith('//') || pathname.includes('..')) {
    return { ok: false, status: 400, error: 'APPLE_MUSIC_RESOURCE_INVALID', data: null };
  }
  const url = new URL(pathname, API_ORIGIN);
  if (options.query && typeof options.query === 'object') {
    for (const [key, value] of Object.entries(options.query)) {
      if (value !== undefined && value !== null && String(value) !== '') url.searchParams.set(key, String(value));
    }
  }
  let bearer = await getAppleWebPlayerToken(fetchImpl);
  const send = (developerToken) => fetchImpl(url, {
    method: options.method || 'GET',
    headers: {
      accept: 'application/json',
      authorization: 'Bearer ' + developerToken,
      'media-user-token': token,
      'Music-User-Token': token,
      cookie: 'media-user-token=' + token,
      origin: 'https://music.apple.com',
      referer: 'https://music.apple.com/',
      'user-agent': USER_AGENT,
      ...(options.body ? { 'content-type': 'application/json' } : {}),
    },
    ...(options.body ? { body: JSON.stringify(options.body) } : {}),
    cache: 'no-store',
    signal: AbortSignal.timeout(options.timeoutMs || 15000),
  });
  let response = await send(bearer);
  if (response.status === 401 || response.status === 403) {
    bearer = await getAppleWebPlayerToken(fetchImpl, { forceRefresh: true });
    response = await send(bearer);
  }
  const raw = await response.text().catch(() => '');
  let data = null;
  try { data = raw ? JSON.parse(raw) : null; } catch {}
  if (!response.ok) {
    const providerCode = clean(data?.errors?.[0]?.code || data?.errors?.[0]?.title || '', 100);
    return {
      ok: false,
      status: response.status,
      error: response.status === 401 || response.status === 403
        ? 'APPLE_MUSIC_SESSION_REAUTHORIZATION_REQUIRED'
        : 'APPLE_MUSIC_API_UNAVAILABLE',
      providerCode,
      data,
    };
  }
  return { ok: true, status: 200, data };
}

function normalizeTrackList(resources) {
  const seen = new Set();
  return (Array.isArray(resources) ? resources : [])
    .map(normalizeTrack)
    .filter((track) => {
      if (!track || !track.id || seen.has(track.id)) return false;
      seen.add(track.id);
      return true;
    });
}

function normalizeItemList(resources) {
  const seen = new Set();
  return (Array.isArray(resources) ? resources : [])
    .map(normalizeResource)
    .filter((item) => {
      if (!item || !item.id || seen.has(item.id)) return false;
      seen.add(item.id);
      return true;
    });
}

async function readRelationship(fetchImpl, token, root, resource, relationship, catalog = false) {
  const embedded = resource?.relationships?.[relationship]?.data;
  if (Array.isArray(embedded) && embedded.length) return embedded;
  const id = safeResourceId(resource?.id);
  if (!id) return [];
  const prefix = catalog ? '/v1/catalog/us/' : '/v1/me/library/';
  const resourceType = String(resource.type || '').replace(/^(?:library|catalog)-/, '');
  const kind = resourceType.includes('artist') ? 'artists'
    : resourceType.includes('playlist') ? 'playlists'
      : 'albums';
  const response = await requestAppleApi(fetchImpl, token, prefix + kind + '/' + encodeURIComponent(id) + '/' + relationship, {
    query: { limit: 100, offset: 0 },
  });
  return response.ok ? resourceRows(response.data) : [];
}

function collectRecommendationResources(data) {
  const found = [];
  const seen = new Set();
  const add = (resource) => {
    const normalized = normalizeResource(resource);
    if (!normalized || !normalized.id) return;
    const key = normalized.type + ':' + normalized.id;
    if (seen.has(key)) return;
    seen.add(key);
    found.push(normalized);
  };
  for (const group of Array.isArray(data?.data) ? data.data : []) {
    const contents = group?.relationships?.contents?.data ||
      group?.relationships?.recommendation?.data ||
      group?.relationships?.items?.data;
    if (Array.isArray(contents)) contents.forEach(add);
    else add(group);
  }
  for (const resource of Array.isArray(data?.included) ? data.included : []) add(resource);
  return found.slice(0, 80);
}

export async function fetchAppleMusicLibrary(fetchImpl, musicUserToken, view, options = {}) {
  const selected = clean(view, 40).toLowerCase();
  const id = safeResourceId(options.id || '');
  const limit = Math.max(1, Math.min(100, Number(options.limit) || 50));
  const offset = Math.max(0, Math.min(5000, Number(options.offset) || 0));

  const views = {
    playlists: ['/v1/me/library/playlists', 'playlists'],
    songs: ['/v1/me/library/songs', 'tracks'],
    albums: ['/v1/me/library/albums', 'items'],
    artists: ['/v1/me/library/artists', 'items'],
    recent: ['/v1/me/recent/played/tracks', 'tracks'],
    'heavy-rotation': ['/v1/me/history/heavy-rotation', 'items'],
    recommendations: ['/v1/me/recommendations', 'recommendations'],
  };

  if (views[selected]) {
    const [path, kind] = views[selected];
    const response = await requestAppleApi(fetchImpl, musicUserToken, path, {
      query: { limit, offset, l: 'en-us', ...(selected === 'recommendations' ? { include: 'contents' } : {}) },
    });
    if (!response.ok) return { status: response.status, body: { ok: false, error: response.error, providerCode: response.providerCode || '' } };
    const resources = resourceRows(response.data);
    const items = kind === 'tracks'
      ? normalizeTrackList(resources)
      : kind === 'recommendations'
        ? collectRecommendationResources(response.data)
        : normalizeItemList(resources);
    return {
      status: 200,
      body: {
        ok: true,
        provider: 'apple',
        view: selected,
        items,
        next: clean(response.data?.next || response.data?.meta?.next || '', 2048),
      },
    };
  }

  if (!id) return { status: 400, body: { ok: false, error: 'APPLE_MUSIC_RESOURCE_ID_REQUIRED' } };

  if (selected === 'playlist' || selected === 'catalog-playlist' || selected === 'album' || selected === 'catalog-album') {
    const catalog = selected.startsWith('catalog-');
    const kind = selected.endsWith('playlist') ? 'playlists' : 'albums';
    const base = catalog ? '/v1/catalog/us/' : '/v1/me/library/';
    const detailPath = base + kind + '/' + encodeURIComponent(id);
    const detail = await requestAppleApi(fetchImpl, musicUserToken, detailPath, {
      query: { include: 'tracks', l: 'en-us' },
    });
    if (!detail.ok) return { status: detail.status, body: { ok: false, error: detail.error, providerCode: detail.providerCode || '' } };
    const resource = resourceRows(detail.data)[0] || null;
    if (!resource) return { status: 404, body: { ok: false, error: 'APPLE_MUSIC_RESOURCE_NOT_FOUND' } };
    const embeddedTracks = resource?.relationships?.tracks?.data;
    const tracks = Array.isArray(embeddedTracks) && embeddedTracks.length
      ? embeddedTracks
      : await readRelationship(fetchImpl, musicUserToken, detailPath, resource, 'tracks', catalog);
    const normalized = normalizeTrackList(tracks);
    const item = normalizeResource(resource);
    return {
      status: 200,
      body: {
        ok: true,
        collection: {
          id: clean(resource.id, 128),
          type: kind === 'playlists' ? 'playlist' : 'album',
          provider: 'apple',
          title: item?.title || clean(attributes(resource).name || 'Untitled'),
          artist: item?.artist || 'Apple Music',
          artworkUrl: item?.artworkUrl || '',
          externalUrl: item?.externalUrl || '',
          releaseDate: clean(attributes(resource).releaseDate || '', 32),
          trackCount: normalized.length || Math.max(0, Number(attributes(resource).trackCount) || 0),
          tracks: normalized,
        },
      },
    };
  }

  if (selected === 'artist' || selected === 'catalog-artist') {
    const catalog = selected === 'catalog-artist';
    const base = catalog ? '/v1/catalog/us/artists/' : '/v1/me/library/artists/';
    const detail = await requestAppleApi(fetchImpl, musicUserToken, base + encodeURIComponent(id), {
      query: { include: 'albums', l: 'en-us' },
    });
    if (!detail.ok) return { status: detail.status, body: { ok: false, error: detail.error, providerCode: detail.providerCode || '' } };
    const artist = resourceRows(detail.data)[0];
    if (!artist) return { status: 404, body: { ok: false, error: 'APPLE_MUSIC_ARTIST_NOT_FOUND' } };
    const albums = await readRelationship(fetchImpl, musicUserToken, base, artist, 'albums', catalog);
    const attrs = attributes(artist);
    return {
      status: 200,
      body: {
        ok: true,
        artist: {
          id: clean(artist.id, 128),
          name: clean(attrs.name || 'Artist', 200),
          image: artwork(attrs.artwork?.url, 800, 800),
          externalUrl: clean(attrs.url || '', 2048),
          provider: 'apple',
          albums: normalizeItemList(albums),
          topTracks: [],
        },
      },
    };
  }

  return { status: 400, body: { ok: false, error: 'APPLE_MUSIC_VIEW_INVALID' } };
}
