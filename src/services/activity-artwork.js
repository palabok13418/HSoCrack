// SPDX-License-Identifier: GPL-3.0-only; Activity artwork resolver ported from BitChord's CanvasRepository provider order.
import { isIP } from 'node:net';

const DEFAULT_MUS_API_BASE = 'https://mus-api.palabokmagtiis.workers.dev';
const TIDAL_SEARCH = 'https://api.tidal.com/v1/search';
const TIDAL_EMBED_TOKEN = 'vNVdglQOjFJJGG2U';
const COMMUNITY_MANIFEST = 'https://vivimusicanvas.mkmdevilmi.workers.dev/canvas.json';
const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36';

export function normalizeActivityCatalogText(value) {
  return String(value || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\([^)]*\)|\[[^\]]*\]/g, ' ')
    .replace(/&/g, ' and ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isPrivateHost(host) {
  const value = String(host || '').toLowerCase().replace(/^\[|\]$/g, '');
  if (!value || value === 'localhost' || value.endsWith('.localhost') ||
      value.endsWith('.local') || value.endsWith('.internal')) return true;
  const family = isIP(value);
  if (family === 4) {
    const [a, b, c] = value.split('.').map(Number);
    return a === 0 || a === 10 || a === 127 || a >= 224 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && (b === 0 || b === 168)) ||
      (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) ||
      (a === 203 && b === 0 && c === 113);
  }
  if (family === 6) {
    return value === '::' || value === '::1' ||
      value.startsWith('fc') || value.startsWith('fd') ||
      /^fe[89ab]/.test(value) || /^fec[0-9a-f]:/.test(value) ||
      value.startsWith('2001:db8:') || value.startsWith('2002:') ||
      value.includes('::ffff:');
  }
  return false;
}

export function safeActivityMediaUrl(value) {
  try {
    const url = new URL(String(value || ''));
    if (url.protocol !== 'https:' || url.username || url.password ||
        (url.port && url.port !== '443') || isPrivateHost(url.hostname)) return '';
    return url.toString();
  } catch {
    return '';
  }
}

export async function fetchSafeActivityResource(fetchImpl, input, options = {}, timeoutMs = 12_000) {
  let currentUrl = safeActivityMediaUrl(input);
  if (!currentUrl) throw new Error('UNSAFE_ACTIVITY_RESOURCE_URL');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  timer.unref?.();
  const redirectStatuses = new Set([301, 302, 303, 307, 308]);
  try {
    for (let redirects = 0; redirects <= 3; redirects += 1) {
      const response = await fetchImpl(currentUrl, {
        ...options,
        signal: controller.signal,
        redirect: 'manual',
      });
      if (!redirectStatuses.has(response.status)) return response;
      const location = response.headers.get('location');
      try { await response.body?.cancel(); } catch {}
      if (!location || redirects === 3) throw new Error('ACTIVITY_RESOURCE_REDIRECT_LIMIT');
      let nextUrl = '';
      try { nextUrl = safeActivityMediaUrl(new URL(location, currentUrl).toString()); } catch {}
      if (!nextUrl) throw new Error('UNSAFE_ACTIVITY_RESOURCE_REDIRECT');
      currentUrl = nextUrl;
    }
    throw new Error('ACTIVITY_RESOURCE_REDIRECT_LIMIT');
  } finally {
    clearTimeout(timer);
  }
}

function directVideoUrl(value) {
  const url = safeActivityMediaUrl(value);
  return url && /\.(?:mp4|m4v|webm)(?:[?#]|$)/i.test(url) ? url : '';
}

function imageUrl(value) {
  const url = safeActivityMediaUrl(value);
  return url && /\.(?:jpe?g|png|webp|avif)(?:[?#]|$)/i.test(url) ? url : '';
}

function artistCreditsMatch(wantedValue, actualValues) {
  const wanted = String(wantedValue || '').split(/\s*(?:,|;|&|\+|×)\s*|\s+(?:and|x|feat(?:uring)?\.?|ft\.?)\s+/i)
    .map(normalizeActivityCatalogText).filter(Boolean);
  const actual = (Array.isArray(actualValues) ? actualValues : [actualValues])
    .map(normalizeActivityCatalogText).filter(Boolean);
  return wanted.length > 0 && actual.length > 0 && wanted.every((name) =>
    actual.some((credit) => credit === name));
}

function exactTrackMatch(gotTitle, gotArtists, wantedTitle, wantedArtist) {
  return normalizeActivityCatalogText(gotTitle) === normalizeActivityCatalogText(wantedTitle) &&
    artistCreditsMatch(wantedArtist, gotArtists);
}

async function fetchWithTimeout(fetchImpl, url, options = {}, timeoutMs = 12_000) {
  return fetchSafeActivityResource(fetchImpl, url, options, timeoutMs);
}

async function responseJson(fetchImpl, url, options = {}, timeoutMs = 12_000) {
  const response = await fetchWithTimeout(fetchImpl, url, options, timeoutMs);
  if (!response.ok) return null;
  return response.json().catch(() => null);
}

function tidalVideoCover(id) {
  const parts = String(id || '').split('-');
  if (parts.length !== 5 || parts.some((part) => !/^[a-z0-9]+$/i.test(part))) return '';
  return 'https://resources.tidal.com/videos/' + parts.join('/') + '/1280x1280.mp4';
}

/**
 * Activity-specific port of BitChord's CanvasRepository provider order:
 * Apple motion artwork, then Tidal video covers, then the community index.
 * Spotify Canvas is intentionally omitted because BitChord requires a
 * listener-specific Spotify session for that source.
 */
export class ActivityArtworkService {
  constructor({
    fetchImpl = globalThis.fetch,
    musApiBaseUrl = DEFAULT_MUS_API_BASE,
    timeoutMs = 14_000,
    cacheTtlMs = 6 * 60 * 60 * 1000,
    missTtlMs = 30 * 60 * 1000,
  } = {}) {
    this.fetchImpl = fetchImpl;
    this.musApiBaseUrl = String(musApiBaseUrl || DEFAULT_MUS_API_BASE).replace(/\/$/, '');
    this.timeoutMs = timeoutMs;
    this.cacheTtlMs = cacheTtlMs;
    this.missTtlMs = missTtlMs;
    this.cache = new Map();
    this.inflight = new Map();
    this.communityEntries = null;
    this.communityFetchedAt = 0;
  }

  async lookup(track) {
    const title = String(track?.title || '').trim();
    const artist = String(track?.artist || '').trim();
    if (!title || !artist) return { staticUrl: '', animatedUrl: '', source: null };

    const key = String(track?.id || track?.videoId || title + '|' + artist);
    const cached = this.cache.get(key);
    if (cached && cached.expiresAt > Date.now()) return cached.value;
    if (this.inflight.has(key)) return this.inflight.get(key);

    const task = this.resolve(track).then((value) => {
      const hasAnyArtwork = Boolean(value.staticUrl || value.animatedUrl);
      this.cache.set(key, {
        value,
        expiresAt: Date.now() + (hasAnyArtwork ? this.cacheTtlMs : this.missTtlMs),
      });
      while (this.cache.size > 128) this.cache.delete(this.cache.keys().next().value);
      return value;
    }).finally(() => this.inflight.delete(key));
    this.inflight.set(key, task);
    return task;
  }

  async resolve(track) {
    const result = { staticUrl: imageUrl(track.artworkUrl), animatedUrl: '', source: null };
    const apple = await this.fromApple(track).catch(() => null);
    if (apple?.staticUrl) result.staticUrl = apple.staticUrl;
    if (apple?.animatedUrl) {
      result.animatedUrl = apple.animatedUrl;
      result.source = 'Apple Music';
      return result;
    }

    const tidal = await this.fromTidal(track).catch(() => null);
    if (tidal) {
      result.animatedUrl = tidal;
      result.source = 'Tidal';
      return result;
    }

    const community = await this.fromCommunity(track).catch(() => null);
    if (community) {
      result.animatedUrl = community;
      result.source = 'Community Canvas';
    }
    return result;
  }

  async fromApple(track) {
    const url = new URL('/api/apple/animated', this.musApiBaseUrl);
    url.searchParams.set('title', track.title);
    url.searchParams.set('artist', track.artist);
    if (track.album) url.searchParams.set('album', track.album);
    if (track.isrc) url.searchParams.set('isrc', track.isrc);
    if (track.videoId && /^\d+$/.test(String(track.videoId))) {
      url.searchParams.set('trackId', String(track.videoId));
    }
    url.searchParams.set('storefront', 'us');

    const payload = await responseJson(this.fetchImpl, url.toString(), {
      headers: { accept: 'application/json', 'user-agent': 'HSoCrack-Discord-Activity/1.0' },
    }, this.timeoutMs);
    if (!payload) return null;

    const staticUrl = imageUrl(payload.coverUrl || payload.posterUrl);
    const candidates = [
      payload.animatedVideoUrlSquare,
      payload.animatedVideoUrl,
      payload.animatedVideoUrl2160,
      payload.animatedVideoUrlTall,
      ...(Array.isArray(payload.mediaUrls) ? payload.mediaUrls : []),
    ];
    const animatedUrl = candidates.map(directVideoUrl).find(Boolean) || '';
    return { staticUrl, animatedUrl };
  }

  async fromTidal(track) {
    const query = [track.album, track.artist, track.title].filter(Boolean).join(' ');
    const url = new URL(TIDAL_SEARCH);
    url.searchParams.set('query', query);
    url.searchParams.set('limit', '10');
    url.searchParams.set('types', 'TRACKS');
    url.searchParams.set('countryCode', 'US');

    const payload = await responseJson(this.fetchImpl, url.toString(), {
      headers: {
        accept: 'application/json',
        'X-Tidal-Token': TIDAL_EMBED_TOKEN,
        'User-Agent': USER_AGENT,
      },
    }, this.timeoutMs);
    const items = Array.isArray(payload?.tracks?.items) ? payload.tracks.items : [];
    for (const item of items) {
      const title = item?.title;
      const artists = Array.isArray(item?.artists) ? item.artists.map((entry) => entry?.name || '') : [];
      if (!exactTrackMatch(title, artists, track.title, track.artist)) continue;
      const video = tidalVideoCover(item?.album?.videoCover);
      if (video) return video;
    }
    return '';
  }

  async getCommunityEntries() {
    const now = Date.now();
    if (this.communityEntries && now - this.communityFetchedAt < 30 * 60 * 1000) return this.communityEntries;
    const payload = await responseJson(this.fetchImpl, COMMUNITY_MANIFEST, {
      headers: { accept: 'application/json', 'User-Agent': USER_AGENT },
    }, this.timeoutMs).catch(() => null);
    if (!payload) {
      this.communityFetchedAt = now;
      return this.communityEntries || [];
    }
    const entries = Array.isArray(payload.items) ? payload.items.filter((item) =>
      typeof item?.song === 'string' && typeof item?.artist === 'string' &&
      typeof item?.url === 'string') : [];
    if (entries.length) this.communityEntries = entries;
    this.communityFetchedAt = now;
    return this.communityEntries || [];
  }

  async fromCommunity(track) {
    const entries = await this.getCommunityEntries();
    const title = normalizeActivityCatalogText(track.title);
    const artist = normalizeActivityCatalogText(track.artist);
    const album = normalizeActivityCatalogText(track.album);
    const hit = entries.find((entry) => {
      const song = normalizeActivityCatalogText(entry.song);
      const credited = normalizeActivityCatalogText(entry.artist);
      const listedAlbum = normalizeActivityCatalogText(entry.album);
      const titleMatch = song && (title === song || title.includes(song) || song.includes(title));
      const artistMatch = credited && (artist === credited || artist.includes(credited) || credited.includes(artist));
      const albumMatch = !listedAlbum || !album || listedAlbum === album;
      return titleMatch && artistMatch && albumMatch;
    });
    return directVideoUrl(hit?.url);
  }
}
