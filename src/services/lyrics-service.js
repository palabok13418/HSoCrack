import { sanitizeText } from '../utils.js';

export const LYRICS_PROVIDER_ORDER = Object.freeze([
  'lrc.red', 'PaxSenix', 'BiniLyrics', 'BetterLyrics', 'LyricsPlus', 'Unison',
]);

const LRC_RED = 'https://lrc.red';
const LRC_RED_ISRC = /^[A-Z]{2}[A-Z0-9]{3}\d{7}$/;
const APP_ID = 'HSoCrack/1.0.0';
const APP_URL = 'https://github.com/palabok13418/HSoCrack';
const LYRICSPLUS_HOSTS = ['https://lyricsplus.prjktla.my.id', 'https://lyricsplus.binimum.org'];

function fracMs(value = '') {
  return value ? Number(value.padEnd(3, '0').slice(0, 3)) : 0;
}
function lrcTime(m, s, f = '') {
  return Number(m) * 60000 + Number(s) * 1000 + fracMs(f);
}
function decodeEntities(value) {
  return String(value || '')
    .replace(/&amp;/gi, '&').replace(/&lt;/gi, '<').replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"').replace(/&apos;|&#39;/gi, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)));
}
function cleanText(value) {
  return decodeEntities(String(value || '').replace(/<[^>]*>/g, ''))
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
    .replace(/\s+/g, ' ').trim();
}
export function parseTtmlTime(value) {
  const raw = String(value || '').trim();
  if (!raw) return null;
  if (/ms$/i.test(raw)) {
    const ms = Number(raw.slice(0, -2));
    return Number.isFinite(ms) ? Math.max(0, Math.round(ms)) : null;
  }
  const parts = raw.replace(/s$/i, '').split(':');
  let seconds;
  if (parts.length === 1) seconds = Number(parts[0]);
  else if (parts.length === 2) seconds = Number(parts[0]) * 60 + Number(parts[1]);
  else if (parts.length === 3) seconds = Number(parts[0]) * 3600 + Number(parts[1]) * 60 + Number(parts[2]);
  else return null;
  return Number.isFinite(seconds) ? Math.max(0, Math.round(seconds * 1000)) : null;
}
function xmlAttr(attributes, name) {
  return new RegExp(name + "\\s*=\\s*([\"'])(.*?)\\1", 'i').exec(attributes)?.[2] ?? '';
}

export function parseLrc(input) {
  const out = [];
  let offset = 0;
  for (const raw of String(input || '').replace(/^\uFEFF/, '').split(/\r?\n/)) {
    const offsetMatch = /^\s*\[offset\s*:\s*([+-]?\d+)\s*\]\s*$/i.exec(raw);
    if (offsetMatch) { offset = Number(offsetMatch[1]); continue; }
    const stamps = [...raw.matchAll(/\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g)];
    if (!stamps.length) continue;
    const last = stamps.at(-1);
    const body = raw.slice(last.index + last[0].length);
    const marks = [...body.matchAll(/<(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?>([^<]*)/g)];
    const text = cleanText(body.replace(/<\d{1,3}:\d{2}(?:[.:]\d{1,3})?>/g, ' '));
    if (!text) continue;
    const words = marks.map((mark) => ({
      startMs: Math.max(0, lrcTime(mark[1], mark[2], mark[3]) + offset),
      endMs: 0,
      text: cleanText(mark[4]),
    })).filter((word) => word.text);
    for (const stamp of stamps) {
      out.push({
        timeMs: Math.max(0, lrcTime(stamp[1], stamp[2], stamp[3]) + offset),
        text,
        words: words.map((word) => ({ ...word })),
      });
    }
  }
  out.sort((a, b) => a.timeMs - b.timeMs);
  for (let i = 0; i < out.length; i++) {
    const line = out[i];
    const end = out[i + 1]?.timeMs ?? line.timeMs + 5000;
    line.words.sort((a, b) => a.startMs - b.startMs);
    line.words = line.words.map((word, j) => ({
      ...word,
      endMs: Math.max(word.startMs, line.words[j + 1]?.startMs ?? end),
    }));
  }
  return out.slice(0, 500);
}

export function parseTtml(ttml) {
  const lines = [];
  for (const paragraph of String(ttml || '').matchAll(/<p\b([^>]*)>([\s\S]*?)<\/p>/gi)) {
    const attrs = paragraph[1];
    const inner = paragraph[2];
    const spans = [...inner.matchAll(/<span\b([^>]*)>([\s\S]*?)<\/span>/gi)];
    const words = [];
    let pending = null;
    let previousEnd = 0;
    const flush = () => {
      if (pending?.text) {
        const { rawTail, ...word } = pending;
        words.push(word);
      }
      pending = null;
    };
    for (const span of spans) {
      const gap = inner.slice(previousEnd, span.index);
      const raw = span[2];
      const text = cleanText(raw);
      const begin = parseTtmlTime(xmlAttr(span[1], 'begin'));
      const end = parseTtmlTime(xmlAttr(span[1], 'end'));
      if (!text || begin == null) {
        flush();
        previousEnd = span.index + span[0].length;
        continue;
      }
      const separated = /\s/.test(gap) || /^\s/.test(raw) || /\s$/.test(pending?.rawTail || '');
      if (pending && !separated) {
        pending.text += text;
        pending.endMs = Math.max(pending.endMs, end ?? begin);
        pending.rawTail = raw;
      } else {
        flush();
        pending = { startMs: begin, endMs: Math.max(begin, end ?? begin), text, rawTail: raw };
      }
      if (/\s$/.test(raw)) flush();
      previousEnd = span.index + span[0].length;
    }
    flush();
    const text = cleanText(inner);
    const timeMs = parseTtmlTime(xmlAttr(attrs, 'begin')) ?? words[0]?.startMs;
    if (text && timeMs != null) lines.push({ timeMs, text, words });
  }
  return lines.sort((a, b) => a.timeMs - b.timeMs).slice(0, 500);
}

function extractPayload(value) {
  if (typeof value === 'string') return value.trim() || null;
  if (!value || typeof value !== 'object') return null;
  for (const key of ['ttml', 'lrc', 'syncedLyrics', 'lyrics', 'content', 'text', 'data', 'result', 'response']) {
    if (typeof value[key] === 'string' && value[key].trim()) return value[key].trim();
    if (value[key] && typeof value[key] === 'object') {
      const nested = extractPayload(value[key]);
      if (nested) return nested;
    }
  }
  return null;
}
export function parseLyricsDocument(raw) {
  const text = String(raw || '').replace(/^\uFEFF/, '').trim();
  if (!text) return [];
  return /<tt(?:\s|>)/i.test(text) || /<p\b[^>]*\bbegin\s*=/i.test(text) ? parseTtml(text) : parseLrc(text);
}
function synced(lines) {
  return Array.isArray(lines) && lines.some((line) =>
    line && (Number(line.timeMs) > 0 || (Array.isArray(line.words) && line.words.length)),
  );
}
function norm(value) {
  return String(value || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim().replace(/\s+/g, ' ');
}
function coreTitle(value) {
  return norm(String(value || '').replace(/[([][^)\]]*[)\]]/g, ' ').split(' - ')[0]);
}
const VERSION_WORDS = new Set(['live', 'remix', 'remastered', 'remaster', 'acoustic', 'instrumental', 'karaoke', 'demo', 'edit', 'cover', 'slowed', 'sped', 'nightcore', 'extended']);
function versionWords(value) {
  const text = String(value || '');
  const bracketed = (text.match(/[([][^)\]]*[)\]]/g) || []).join(' ');
  const suffix = text.includes(' - ') ? text.slice(text.indexOf(' - ') + 3) : '';
  return new Set(norm(bracketed + ' ' + suffix).split(' ').filter((word) => VERSION_WORDS.has(word)));
}
function artists(value) {
  return String(value || '').split(/\s*(?:,|&|;|\/|\band\b|\bfeat\.?\b|\bft\.?\b)\s*/i).map(norm).filter(Boolean);
}
function chooseLrcRedHit(hits, title, artist, duration) {
  const wantedTitle = coreTitle(title);
  const wantedVersions = versionWords(title);
  const wantedArtists = artists(artist);
  return (Array.isArray(hits) ? hits : []).filter((hit) => {
    const isrc = String(hit?.isrc || '').toUpperCase();
    if (!LRC_RED_ISRC.test(isrc) || !hit?.title || coreTitle(hit.title) !== wantedTitle) return false;
    const versions = versionWords(hit.title);
    if (versions.size !== wantedVersions.size || [...versions].some((word) => !wantedVersions.has(word))) return false;
    const hitArtists = artists(hit.artist);
    if (wantedArtists.length && !wantedArtists.some((name) => hitArtists.includes(name))) return false;
    return !(duration > 0 && Number.isFinite(Number(hit.duration)) && Math.abs(Number(hit.duration) - duration) > 3);
  }).sort((a, b) =>
    Math.abs(Number(a.duration || duration) - duration) - Math.abs(Number(b.duration || duration) - duration),
  )[0] || null;
}
function durationSeconds(track) {
  const seconds = Number(track?.duration);
  if (Number.isFinite(seconds) && seconds > 0) return seconds > 10000 ? seconds / 1000 : seconds;
  const ms = Number(track?.durationMs);
  return Number.isFinite(ms) && ms > 0 ? ms / 1000 : 0;
}
function safeExternalLyricsUrl(raw, allowed) {
  try {
    const url = new URL(String(raw || ''));
    return url.protocol === 'https:' && allowed.includes(url.hostname.toLowerCase()) ? url : null;
  } catch { return null; }
}
function parseJson(raw) {
  try { return JSON.parse(raw); } catch { return null; }
}
function wordRuns(syllabus) {
  const runs = (Array.isArray(syllabus) ? syllabus : [])
    .filter((run) => typeof run?.text === 'string' && Number.isFinite(Number(run.time)))
    .map((run) => ({
      startMs: Math.max(0, Number(run.time)),
      endMs: Math.max(0, Number(run.time) + Math.max(0, Number(run.duration) || 0)),
      raw: run.text,
    })).sort((a, b) => a.startMs - b.startMs);
  const words = [];
  let current = null;
  const flush = () => {
    if (current?.text) {
      const { rawTail, ...word } = current;
      words.push(word);
    }
    current = null;
  };
  for (const run of runs) {
    const text = run.raw.trim();
    if (!text) { flush(); continue; }
    const separated = /^\s/.test(run.raw) || /\s$/.test(current?.rawTail || '');
    if (current && !separated) {
      current.text += text;
      current.endMs = Math.max(current.endMs, run.endMs);
      current.rawTail = run.raw;
    } else {
      flush();
      current = { startMs: run.startMs, endMs: run.endMs, text, rawTail: run.raw };
    }
    if (/\s$/.test(run.raw)) flush();
  }
  flush();
  return words;
}
function parseLyricsPlus(payload) {
  if (!payload || !Array.isArray(payload.lyrics)) return [];
  const lines = payload.lyrics.map((item) => {
    const timeMs = Number(item.time);
    const text = cleanText(item.text);
    if (!Number.isFinite(timeMs) || !text) return null;
    return { timeMs: Math.max(0, timeMs), text, words: wordRuns(item.syllabus) };
  }).filter(Boolean).sort((a, b) => a.timeMs - b.timeMs);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const nextStart = lines[i + 1]?.timeMs ?? line.timeMs + 5000;
    line.words = line.words.map((word, j) => ({
      ...word,
      endMs: Math.max(word.startMs, line.words[j + 1]?.startMs ?? nextStart),
    }));
  }
  return lines;
}
function parseAppleMusicLyrics(raw) {
  const payload = parseJson(raw);
  if (!payload || typeof payload !== 'object') {
    const doc = extractPayload(raw);
    return doc ? parseLyricsDocument(doc) : [];
  }
  const content = Array.isArray(payload.content) ? payload.content : Array.isArray(payload.data?.content) ? payload.data.content : null;
  if (!content) {
    const doc = extractPayload(payload);
    return doc ? parseLyricsDocument(doc) : [];
  }
  const lines = content.map((item) => {
    const timeMs = Number(item?.timestamp);
    if (!Number.isFinite(timeMs)) return null;
    const parts = Array.isArray(item.text) ? item.text : [];
    const text = parts.length
      ? parts.map((part) => typeof part === 'string' ? part : String(part?.text || '')).join(' ')
      : String(item.text || '');
    if (!text.trim()) return null;
    const words = parts.filter((part) => part && typeof part === 'object' && Number.isFinite(Number(part.timestamp)))
      .map((part) => ({ startMs: Math.max(0, Number(part.timestamp)), endMs: 0, text: cleanText(part.text) }))
      .filter((word) => word.text);
    return { timeMs: Math.max(0, timeMs), text: cleanText(text), words };
  }).filter(Boolean).sort((a, b) => a.timeMs - b.timeMs);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const nextStart = lines[i + 1]?.timeMs ?? line.timeMs + 5000;
    line.words.sort((a, b) => a.startMs - b.startMs);
    line.words = line.words.map((word, j) => ({
      ...word,
      endMs: Math.max(word.startMs, line.words[j + 1]?.startMs ?? nextStart),
    }));
  }
  return lines;
}
function paxCandidates(node, output = []) {
  if (Array.isArray(node)) {
    for (const value of node) paxCandidates(value, output);
    return output;
  }
  if (!node || typeof node !== 'object') return output;
  const details = node.attributes && typeof node.attributes === 'object' ? node.attributes : node;
  const id = details.id ?? details.trackId ?? details.track_id ?? details.realId ?? node.id;
  const title = details.name ?? details.title ?? details.trackName ?? details.track_name;
  let artist = details.artistName ?? details.artist_name ?? '';
  const artistData = details.artists ?? details.artist;
  if (!artist && Array.isArray(artistData)) artist = artistData.map((item) => typeof item === 'string' ? item : item?.name || '').filter(Boolean).join(', ');
  if (!artist && artistData && typeof artistData === 'object') artist = artistData.name || '';
  if (id != null && title) {
    const rawDuration = Number(details.durationInMillis ?? details.durationMs ?? details.duration_ms ?? details.duration ?? 0);
    output.push({ id: String(id), title: String(title), artist: String(artist || ''), durationMs: rawDuration > 0 && rawDuration < 10000 ? rawDuration * 1000 : rawDuration });
  }
  for (const value of Object.values(node)) paxCandidates(value, output);
  return output;
}
function paxScore(candidate, title, artist, durationMs) {
  const actualTitle = norm(candidate.title);
  const wantedTitle = norm(title);
  const actualArtist = norm(candidate.artist);
  const wantedArtist = norm(artist);
  let score = 0;
  if (actualTitle === wantedTitle) score += 20;
  else if (actualTitle && wantedTitle && (actualTitle.includes(wantedTitle) || wantedTitle.includes(actualTitle))) score += 10;
  if (wantedArtist) {
    if (actualArtist === wantedArtist) score += 15;
    else if (actualArtist && (actualArtist.includes(wantedArtist) || wantedArtist.includes(actualArtist))) score += 5;
  }
  if (durationMs > 0 && candidate.durationMs > 0) {
    const diff = Math.abs(candidate.durationMs - durationMs);
    if (diff < 3000) score += 10;
    else if (diff < 10000) score += 5;
  }
  return score;
}

export function selectLyricFrame(lines, positionMs) {
  const usable = (Array.isArray(lines) ? lines : [])
    .filter((line) => line && typeof line.text === 'string' && Number.isFinite(Number(line.timeMs)))
    .sort((a, b) => a.timeMs - b.timeMs);
  if (!usable.length) return { index: -1, previous: null, current: null, next: null, progress: 0, lineEndMs: 0 };
  const position = Math.max(0, Number(positionMs) || 0);
  const nextIndex = usable.findIndex((line) => line.timeMs > position);
  const index = nextIndex === -1 ? usable.length - 1 : Math.max(0, nextIndex - 1);
  const current = usable[index];
  const previous = usable.slice(0, index).reverse().find((line) => line.text.trim()) || null;
  const next = usable.slice(index + 1).find((line) => line.text.trim()) || null;
  const lineEndMs = next?.timeMs > current.timeMs ? next.timeMs : current.timeMs + 4000;
  const progress = Math.min(1, Math.max(0, (position - current.timeMs) / Math.max(1, lineEndMs - current.timeMs)));
  return { index, previous, current, next, progress, lineEndMs };
}

function escapeLyricMarkdown(value) {
  return sanitizeText(value, 180).replace(/([*_~])/g, '\\$1');
}

export function formatLyricWords(line, positionMs) {
  if (!line) return '';
  if (!Array.isArray(line.words) || !line.words.length) return '**' + escapeLyricMarkdown(line.text) + '**';
  const words = [...line.words].sort((a, b) => a.startMs - b.startMs);
  let activeIndex = words.findIndex((word) => positionMs >= word.startMs && positionMs < word.endMs);
  if (activeIndex < 0) {
    activeIndex = words.findIndex((word) => word.startMs > positionMs);
    if (activeIndex < 0) activeIndex = words.length - 1;
    else if (activeIndex > 0) activeIndex -= 1;
  }
  return words.map((word, index) => {
    const value = escapeLyricMarkdown(word.text);
    if (index < activeIndex) return '**' + value + '**';
    if (index === activeIndex) return '**__' + value + '__**';
    return value;
  }).join(' ');
}

export class LyricsService {
  constructor({ lrcRedContactEmail = '', paxsenixApiKey = '', timeoutMs = 9000, fetchImpl = (...args) => fetch(...args) } = {}) {
    this.lrcRedContactEmail = String(lrcRedContactEmail || '').trim();
    this.paxsenixApiKey = String(paxsenixApiKey || '').trim();
    this.timeoutMs = timeoutMs;
    this.fetchImpl = fetchImpl;
  }

  lrcRedHeaders() {
    if (!this.lrcRedContactEmail) throw new Error('Set LRC_RED_CONTACT_EMAIL in FadeHost to identify this app to lrc.red.');
    const clientId = APP_ID + ' (' + APP_URL + '; contact: ' + this.lrcRedContactEmail + ')';
    return { 'user-agent': clientId, 'x-client-id': clientId };
  }

  async requestText(url, extraHeaders = {}) {
    const response = await this.fetchImpl(url, {
      method: 'GET',
      redirect: 'follow',
      headers: { accept: 'application/json, text/plain, application/xml, text/xml', 'user-agent': APP_ID + ' (' + APP_URL + ')', ...extraHeaders },
      signal: AbortSignal.timeout(this.timeoutMs),
    });
    if (!response.ok) throw new Error('HTTP ' + response.status);
    const body = await response.text();
    if (body.length > 1500000) throw new Error('Lyrics provider response exceeded 1.5 MB.');
    return body;
  }

  async requestJson(url, headers = {}) {
    const payload = parseJson(await this.requestText(url, headers));
    if (payload == null) throw new Error('Provider returned invalid JSON.');
    return payload;
  }

  async fetchLrcRed(query) {
    const headers = this.lrcRedHeaders();
    const known = String(query.isrc || '').toUpperCase();
    if (LRC_RED_ISRC.test(known)) {
      try {
        const lines = parseLyricsDocument(await this.requestText(LRC_RED + '/s/' + encodeURIComponent(known) + '.ttml', headers));
        if (synced(lines)) return { lines, source: 'lrc.red', attributionUrl: LRC_RED };
      } catch { /* Continue to title/artist search for a stale ISRC. */ }
    }
    const url = new URL(LRC_RED + '/search.json');
    url.searchParams.set('q', query.title + ' ' + query.artist);
    const response = await this.requestJson(url, headers);
    const hit = chooseLrcRedHit(response?.hits, query.title, query.artist, query.durationSeconds);
    if (!hit?.isrc) return null;
    const lines = parseLyricsDocument(await this.requestText(LRC_RED + '/s/' + encodeURIComponent(String(hit.isrc).toUpperCase()) + '.ttml', headers));
    return synced(lines) ? { lines, source: 'lrc.red', attributionUrl: LRC_RED } : null;
  }

  async fetchPaxsenix(query) {
    if (!this.paxsenixApiKey) throw new Error('Skipped: PAXSENIX_API_KEY is not configured.');
    const headers = { authorization: 'Bearer ' + this.paxsenixApiKey };
    const searchUrl = new URL('https://api.paxsenix.org/apple-music/search');
    searchUrl.searchParams.set('q', query.title + ' ' + query.artist);
    const candidates = paxCandidates(await this.requestJson(searchUrl, headers));
    const selected = candidates
      .map((candidate) => ({ candidate, score: paxScore(candidate, query.title, query.artist, query.durationMs) }))
      .filter((item) => item.score >= 10)
      .sort((a, b) => b.score - a.score)[0]?.candidate;
    if (!selected) return null;
    const lyricsUrl = new URL('https://api.paxsenix.org/lyrics/applemusic');
    lyricsUrl.searchParams.set('id', selected.id);
    const lines = parseAppleMusicLyrics(await this.requestText(lyricsUrl, headers));
    return synced(lines) ? { lines, source: 'PaxSenix' } : null;
  }

  async fetchBiniLyrics(query) {
    const url = new URL('https://lyrics-api.binimum.org/');
    if (query.isrc) url.searchParams.set('isrc', query.isrc);
    else {
      url.searchParams.set('track', query.title);
      url.searchParams.set('artist', query.artist);
      if (query.album) url.searchParams.set('album', query.album);
      if (query.durationSeconds > 0) url.searchParams.set('duration', String(Math.floor(query.durationSeconds)));
    }
    const payload = await this.requestJson(url);
    const candidates = Array.isArray(payload?.results) ? payload.results : [];
    const best = candidates.map((candidate) => {
      const titleScore = norm(candidate.track_name || candidate.title) === norm(query.title) ? 3 : 0;
      const artistText = norm(candidate.artist_name || candidate.artist);
      const artistScore = artistText && artistText.includes(norm(query.artist)) ? 2 : 0;
      const seconds = Number(candidate.duration || 0);
      const durationScore = query.durationSeconds > 0 && seconds > 0 && Math.abs(seconds - query.durationSeconds) <= 3 ? 2 : 0;
      return { candidate, score: titleScore + artistScore + durationScore };
    }).sort((a, b) => b.score - a.score)[0]?.candidate;
    if (!best?.lyricsUrl) return null;
    const target = safeExternalLyricsUrl(best.lyricsUrl, ['lrc.red', 'lyrics-api.binimum.org']);
    if (!target) throw new Error('BiniLyrics returned an untrusted lyrics URL.');
    const usesLrcRed = target.hostname.toLowerCase() === 'lrc.red';
    const headers = usesLrcRed ? this.lrcRedHeaders() : {};
    const lines = parseLyricsDocument(await this.requestText(target, headers));
    if (!synced(lines)) return null;
    return {
      lines,
      source: usesLrcRed ? 'BiniLyrics via lrc.red' : 'BiniLyrics',
      ...(usesLrcRed ? { attributionUrl: LRC_RED } : {}),
    };
  }

  async fetchBetterLyrics(query) {
    const url = new URL('https://lyrics-api.boidu.dev/getLyrics');
    url.searchParams.set('s', query.title);
    url.searchParams.set('a', query.artist);
    if (query.durationSeconds > 0) url.searchParams.set('d', String(Math.floor(query.durationSeconds)));
    if (query.album) url.searchParams.set('al', query.album);
    const raw = await this.requestText(url);
    const document = extractPayload(parseJson(raw) ?? raw);
    if (!document) return null;
    const lines = parseLyricsDocument(document);
    return synced(lines) ? { lines, source: 'BetterLyrics' } : null;
  }

  async fetchLyricsPlus(query) {
    for (const host of LYRICSPLUS_HOSTS) {
      try {
        const url = new URL(host + '/v2/lyrics/get');
        url.searchParams.set('title', query.title);
        url.searchParams.set('artist', query.artist);
        if (query.durationSeconds > 0) url.searchParams.set('duration', String(Math.floor(query.durationSeconds)));
        if (query.album) url.searchParams.set('album', query.album);
        if (query.isrc) url.searchParams.set('isrc', query.isrc);
        const lines = parseLyricsPlus(await this.requestJson(url));
        if (synced(lines)) return { lines, source: 'LyricsPlus' };
      } catch { /* Try the next currently configured LyricsPlus mirror. */ }
    }
    return null;
  }

  async fetchUnison(query) {
    const url = new URL('https://unison.boidu.dev/lyrics');
    url.searchParams.set('song', query.title);
    url.searchParams.set('artist', query.artist);
    if (query.album) url.searchParams.set('album', query.album);
    if (query.durationSeconds > 0) url.searchParams.set('duration', String(Math.floor(query.durationSeconds)));
    const payload = await this.requestJson(url);
    if (payload?.success !== true || !payload?.data?.lyrics) return null;
    const lines = parseLyricsDocument(String(payload.data.lyrics));
    return synced(lines) ? { lines, source: 'Unison' } : null;
  }

  async lookup(track) {
    if (!track?.title) throw new Error('There is no current song to look up lyrics for.');
    const seconds = durationSeconds(track);
    const query = {
      title: sanitizeText(track.title, 180),
      artist: sanitizeText(String(track.artist || '').replace(/ - Topic$/i, ''), 180),
      album: sanitizeText(track.album || '', 180),
      durationSeconds: seconds,
      durationMs: Math.round(seconds * 1000),
      videoId: sanitizeText(track.videoId || track.id || '', 160),
      isrc: sanitizeText(track.isrc || '', 32).toUpperCase(),
    };
    const providers = [
      ['lrc.red', () => this.fetchLrcRed(query)],
      ['PaxSenix', () => this.fetchPaxsenix(query)],
      ['BiniLyrics', () => this.fetchBiniLyrics(query)],
      ['BetterLyrics', () => this.fetchBetterLyrics(query)],
      ['LyricsPlus', () => this.fetchLyricsPlus(query)],
      ['Unison', () => this.fetchUnison(query)],
    ];
    const attempts = [];
    for (const [name, fetcher] of providers) {
      try {
        const result = await fetcher();
        if (result && synced(result.lines)) {
          console.info('[lyrics] Using synchronized lyrics from ' + result.source + '.');
          return { ...result, source: result.source || name };
        }
        attempts.push(name + ': no synchronized match');
      } catch (error) {
        const detail = sanitizeText(error?.message || error, 180);
        attempts.push(name + ': ' + detail);
        console.warn('[lyrics] ' + name + ' fallback failed: ' + detail);
      }
    }
    throw new Error('No synchronized lyrics were found. Provider checks: ' + attempts.join(' | '));
  }
}
