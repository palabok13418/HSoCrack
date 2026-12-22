import { sanitizeText } from '../utils.js';

const BASE_URL = 'https://lrclib.net';
const USER_AGENT = 'HSoCrack/1.0 (https://github.com/palabok13418/HSoCrack)';
const MAX_RESPONSE_BYTES = 512 * 1024;

function normalize(value) {
  return String(value || '').normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

function trackDetails(track = {}) {
  return {
    title: sanitizeText(track.title || track.name || '', 180),
    artist: sanitizeText(track.artist || track.artistName || '', 180),
    album: sanitizeText(track.album || track.albumName || '', 180),
    duration: Number(track.duration) > 0 ? Number(track.duration) : null,
  };
}

function matchesRecord(record, track) {
  const title = normalize(record?.trackName || record?.name);
  const artist = normalize(record?.artistName);
  const wantedTitle = normalize(track.title);
  const wantedArtist = normalize(track.artist);
  if (!title || !artist || !wantedTitle || !wantedArtist) return false;
  const titleMatch = title === wantedTitle ||
    title.startsWith(wantedTitle + ' ') ||
    wantedTitle.startsWith(title + ' ');
  const artistMatch = artist === wantedArtist ||
    artist.includes(wantedArtist) || wantedArtist.includes(artist);
  if (!titleMatch || !artistMatch) return false;
  const duration = Number(record.duration);
  if (track.duration && Number.isFinite(duration) &&
      Math.abs(duration - track.duration) > 2.5) return false;
  return true;
}

export function formatLrclibLyrics(record) {
  const source = String(record?.syncedLyrics || record?.plainLyrics || '').trim();
  if (!source) return '';
  return source
    .replace(/^\s*\[(?:ar|ti|al|by|re|ve|length|offset):[^\]]*\]\s*$/gim, '')
    .replace(/\[(\d{1,2}):\d{2}(?:\.\d+)?\]/g, '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .join('\n')
    .trim();
}

export function splitLyricsIntoPages(text, maxLength = 3600) {
  const source = String(text || '').trim();
  if (!source) return [];
  const pages = [];
  let page = '';
  for (const line of source.split(/\r?\n/)) {
    const parts = line.length <= maxLength
      ? [line]
      : line.match(new RegExp('.{1,' + maxLength + '}', 'g')) || [];
    for (const part of parts) {
      const next = page ? page + '\n' + part : part;
      if (next.length > maxLength && page) {
        pages.push(page);
        page = part;
      } else {
        page = next;
      }
    }
  }
  if (page) pages.push(page);
  return pages;
}

export class LrclibService {
  constructor({ fetchImpl = globalThis.fetch, timeoutMs = 8000 } = {}) {
    this.fetchImpl = fetchImpl;
    this.timeoutMs = timeoutMs;
    this.cache = new Map();
  }

  async requestJson(url) {
    const response = await this.fetchImpl(url, {
      method: 'GET',
      headers: {
        'User-Agent': USER_AGENT,
        'Accept': 'application/json',
      },
      signal: AbortSignal.timeout(this.timeoutMs),
    });
    if (response.status === 404) return null;
    if (response.status === 429) {
      const retryAfter = Number(response.headers?.get?.('retry-after'));
      throw new Error('LRCLIB is rate-limiting requests' +
        (Number.isFinite(retryAfter) && retryAfter > 0
          ? '; try again in ' + Math.ceil(retryAfter) + ' seconds.'
          : '.'));
    }
    if (!response.ok) throw new Error('LRCLIB returned HTTP ' + response.status + '.');
    const text = await response.text();
    if (Buffer.byteLength(text, 'utf8') > MAX_RESPONSE_BYTES) {
      throw new Error('LRCLIB returned a response that was too large.');
    }
    try { return JSON.parse(text); }
    catch { throw new Error('LRCLIB returned invalid JSON.'); }
  }

  async getLyrics(track) {
    const details = trackDetails(track);
    if (!details.title || !details.artist) {
      throw new Error('There is no current song with enough information to look up lyrics.');
    }
    const key = [details.title, details.artist, details.album, details.duration || ''].join('|').toLowerCase();
    if (this.cache.has(key)) return this.cache.get(key);

    const task = this.lookup(details);
    this.cache.set(key, task);
    try {
      const record = await task;
      if (!record) {
        this.cache.delete(key);
        return null;
      }
      return record;
    } catch (error) {
      this.cache.delete(key);
      throw error;
    }
  }

  async lookup(details) {
    const exact = new URL('/api/get', BASE_URL);
    exact.searchParams.set('track_name', details.title);
    exact.searchParams.set('artist_name', details.artist);
    if (details.album) exact.searchParams.set('album_name', details.album);
    if (details.duration) exact.searchParams.set('duration', String(Math.round(details.duration)));

    const exactResult = await this.requestJson(exact);
    if (exactResult && matchesRecord(exactResult, details) &&
        (exactResult.syncedLyrics || exactResult.plainLyrics)) return exactResult;

    const search = new URL('/api/search', BASE_URL);
    search.searchParams.set('track_name', details.title);
    search.searchParams.set('artist_name', details.artist);
    if (details.album) search.searchParams.set('album_name', details.album);
    const results = await this.requestJson(search);
    const candidates = Array.isArray(results) ? results : [];
    return candidates
      .filter((record) => matchesRecord(record, details) &&
        (record.syncedLyrics || record.plainLyrics))
      .sort((a, b) =>
        Number(Boolean(b.syncedLyrics)) - Number(Boolean(a.syncedLyrics)))[0] || null;
  }

  clear() {
    this.cache.clear();
  }
}
