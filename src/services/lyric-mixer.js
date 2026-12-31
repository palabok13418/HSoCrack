import { LrclibService } from './lrclib.js';

const LRC_RED = 'https://lrc.red/';
const BINIMUM = 'https://lyrics-api.binimum.org/';
const BETTER_LYRICS = 'https://api.betterlyrics.org/';
const UNISON = 'https://unison.betterlyrics.org/';
const PAXSENIX = 'https://lyrics.paxsenix.org/';
const LYRICS_PLUS_MIRRORS = [
  'https://lyricsplus.binimum.org/',
  'https://lyricsplus.atomix.one/',
  'https://lyricsplus.prjktla.workers.dev/',
];

const REQUEST_TIMEOUT_MS = 1800;
const MAX_LYRIC_BYTES = 1_500_000;
const STOP_WORDS = new Set([
  'a', 'an', 'and', 'are', 'as', 'at', 'be', 'but', 'by', 'for', 'from',
  'i', 'if', 'in', 'into', 'is', 'it', 'me', 'my', 'of', 'on', 'or', 'our',
  'she', 'so', 'that', 'the', 'their', 'them', 'there', 'they', 'this', 'to',
  'up', 'us', 'was', 'we', 'were', 'with', 'you', 'your',
]);

function decodeEntities(value) {
  return String(value || '')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code) || 0xfffd))
    .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(parseInt(code, 16) || 0xfffd));
}

function attributes(source) {
  const result = {};
  for (const match of String(source || '').matchAll(/([:\w-]+)\s*=\s*["']([^"']*)["']/g)) {
    result[match[1].toLowerCase().split(':').at(-1)] = match[2];
  }
  return result;
}

export function parseLyricTime(value) {
  const input = String(value || '').trim();
  if (!input) return null;
  if (/^\d+(?:\.\d+)?ms$/i.test(input)) return Number.parseFloat(input);
  if (/^\d+(?:\.\d+)?s$/i.test(input)) return Number.parseFloat(input) * 1000;

  const clock = input.match(/^(?:(\d+):)?(\d{1,2}):(\d{2})(?:\.(\d+))?$/);
  if (clock) {
    const hours = Number(clock[1] || 0);
    const minutes = Number(clock[2] || 0);
    const seconds = Number(clock[3] || 0);
    const fraction = clock[4] ? Number('0.' + clock[4]) : 0;
    return ((hours * 60 + minutes) * 60 + seconds + fraction) * 1000;
  }

  const shortClock = input.match(/^(\d+):(\d{2})(?:\.(\d+))?$/);
  if (shortClock) {
    const minutes = Number(shortClock[1]);
    const seconds = Number(shortClock[2]);
    const fraction = shortClock[3] ? Number('0.' + shortClock[3]) : 0;
    return (minutes * 60 + seconds + fraction) * 1000;
  }

  if (/^\d+(?:\.\d+)?$/.test(input)) return Number(input) * 1000;
  return null;
}

function plainText(fragment) {
  return decodeEntities(String(fragment || '')
    .replace(/<br\b[^>]*\/?>/gi, ' ')
    .replace(/<\/(?:span|ruby|rt|rp|p)>/gi, ' ')
    .replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
}

function hasTrailingWordSpace(fragment) {
  const value = decodeEntities(String(fragment || '')
    .replace(/<br\b[^>]*\/?>/gi, ' ')
    .replace(/<\/(?:span|ruby|rt|rp|p)>/gi, ' ')
    .replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ');
  return /\s$/u.test(value);
}

function splitTimedText(text, startMs, endMs, lineIndex) {
  const words = String(text || '').trim();
  if (!words || !Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) return [];
  // Keep the provider's actual timed span intact. Never manufacture per-word
  // timing by dividing a phrase's interval into estimated slices.
  return [{ text: words, startMs, endMs, lineIndex }];
}

export function parseSyllableTtml(xml) {
  const source = String(xml || '');
  if (!/<(?:[\w.-]+:)?tt\b/i.test(source)) return [];
  const paragraphs = [...source.matchAll(/<(?:[\w.-]+:)?p\b([^>]*)>([\s\S]*?)<\/(?:[\w.-]+:)?p>/gi)];
  const tokens = [];

  paragraphs.forEach((paragraph, lineIndex) => {
    const lineAttributes = attributes(paragraph[1]);
    const body = paragraph[2];
    const lineStart = parseLyricTime(lineAttributes.begin);
    const lineEnd = parseLyricTime(lineAttributes.end) ??
      (lineStart == null || parseLyricTime(lineAttributes.dur) == null
        ? null
        : lineStart + parseLyricTime(lineAttributes.dur));
    const spans = [...body.matchAll(/<(?:[\w.-]+:)?span\b([^>]*)>([\s\S]*?)<\/(?:[\w.-]+:)?span>/gi)];

    if (spans.length) {
      const prepared = spans.map((span, index) => {
        const end = span.index + span[0].length;
        const nextStart = spans[index + 1]?.index ?? body.length;
        const betweenSpans = body.slice(end, nextStart);
        const separatorAfter = /<br\b/i.test(betweenSpans) || /^[\t ]+$/u.test(betweenSpans);
        return {
          attrs: attributes(span[1]),
          text: plainText(span[2]),
          // Some providers place word-separating whitespace between TTML spans
          // instead of inside the span text. Preserve both forms.
          endsWord: hasTrailingWordSpace(span[2]) || separatorAfter,
        };
      }).filter((span) => span.text);
      let cursor = lineStart ?? 0;
      for (let index = 0; index < prepared.length; index++) {
        const span = prepared[index];
        const explicitStart = parseLyricTime(span.attrs.begin);
        const explicitEnd = parseLyricTime(span.attrs.end);
        const explicitDuration = parseLyricTime(span.attrs.dur);
        const nextStart = prepared.slice(index + 1)
          .map((next) => parseLyricTime(next.attrs.begin))
          .find((time) => Number.isFinite(time));
        const start = explicitStart ?? cursor;
        const end = explicitEnd ?? (explicitDuration != null ? start + explicitDuration :
          (nextStart != null ? nextStart : lineEnd));
        if (end != null && end > start) {
          tokens.push(...splitTimedText(span.text, start, end, lineIndex).map((token) => ({
            ...token,
            endsWord: span.endsWord,
          })));
          cursor = end;
        }
      }
      return;
    }

    // Line-only TTML
    // The paragraph callback ends here; no syllable timings are invented. is not fine-grained enough for lyric mixing. We deliberately
    // do not invent syllable times from the enclosing paragraph.
  });

  return tokens
    .filter((token) => Number.isFinite(token.startMs) && Number.isFinite(token.endMs) &&
      token.startMs >= 0 && token.endMs > token.startMs && token.text)
    .sort((a, b) => a.startMs - b.startMs);
}

function normalizeWords(text) {
  return String(text || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('en-US').match(/[\p{L}\p{N}]+/gu) || [];
}

function timedWords(tokens) {
  const result = [];
  let active = null;

  const flush = () => {
    if (!active) return;
    for (const word of normalizeWords(active.text)) {
      result.push({
        text: word,
        startMs: active.startMs,
        endMs: active.endMs,
        lineIndex: active.lineIndex,
      });
    }
    active = null;
  };

  for (const token of tokens) {
    if (active && active.lineIndex !== token.lineIndex) flush();
    if (!active) {
      active = {
        text: token.text,
        startMs: token.startMs,
        endMs: token.endMs,
        lineIndex: token.lineIndex,
      };
    } else {
      active.text += token.text;
      active.endMs = Math.max(active.endMs, token.endMs);
    }
    if (token.endsWord) flush();
  }
  flush();
  return result;
}

export function formatLiveLyricLines(result) {
  if (!Array.isArray(result?.tokens) || !result.tokens.length) return [];

  const grouped = new Map();
  result.tokens.forEach((token, index) => {
    if (!Number.isFinite(Number(token?.startMs)) || !Number.isFinite(Number(token?.endMs))) return;
    const key = Number.isInteger(token.lineIndex) ? token.lineIndex : index;
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key).push(token);
  });

  return [...grouped.entries()]
    .map(([lineIndex, tokens]) => {
      const ordered = tokens.slice().sort((a, b) => a.startMs - b.startMs);
      const hasExplicitWordBoundaries = ordered.some((token) => token.endsWord === true);
      const text = ordered.map((token, index) => {
        const next = ordered[index + 1];
        const inferredWordBoundary = !hasExplicitWordBoundaries && next &&
          Number(next.startMs) - Number(token.endMs) >= 90;
        return String(token.text || '') + (token.endsWord === true || inferredWordBoundary ? ' ' : '');
      }).join('')
        .replace(/\s+/g, ' ')
        .trim();
      const startMs = Math.min(...ordered.map((token) => Number(token.startMs)));
      const endMs = Math.max(...ordered.map((token) => Number(token.endMs)));
      if (!text || !Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) return null;
      return { lineIndex, startMs, endMs, text };
    })
    .filter(Boolean)
    .sort((a, b) => a.startMs - b.startMs);
}

export function formatSyncedLyricPages(result, maxChars = 3400) {
  if (!Array.isArray(result?.tokens) || !result.tokens.length) return [];

  const grouped = new Map();
  result.tokens.forEach((token, index) => {
    if (!Number.isFinite(Number(token?.startMs)) || !Number.isFinite(Number(token?.endMs))) return;
    const key = Number.isInteger(token.lineIndex) ? token.lineIndex : index;
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key).push(token);
  });

  const lines = [...grouped.values()]
    .map((tokens) => {
      const ordered = tokens.slice().sort((a, b) => a.startMs - b.startMs);
      const hasWordBoundaries = ordered.some((token) => typeof token.endsWord === 'boolean');
      const text = (hasWordBoundaries
        ? ordered.map((token) => String(token.text || '') + (token.endsWord ? ' ' : '')).join('')
        : ordered.map((token) => String(token.text || '')).join(' '))
        .replace(/\s+/g, ' ')
        .trim();
      const startMs = Math.min(...ordered.map((token) => Number(token.startMs)));
      if (!text || !Number.isFinite(startMs)) return null;
      const totalSeconds = Math.max(0, Math.floor(startMs / 1000));
      const minutes = Math.floor(totalSeconds / 60);
      const seconds = String(totalSeconds % 60).padStart(2, '0');
      return { startMs, text: '[' + String(minutes).padStart(2, '0') + ':' + seconds + '] ' + text };
    })
    .filter(Boolean)
    .sort((a, b) => a.startMs - b.startMs)
    .map((line) => line.text);

  const limit = Math.max(500, Math.min(3900, Number(maxChars) || 3400));
  const pages = [];
  let page = '';
  for (const line of lines) {
    if (!page) page = line;
    else if (page.length + 1 + line.length <= limit) page += '\n' + line;
    else {
      pages.push(page);
      page = line;
    }
  }
  if (page) pages.push(page);
  return pages;
}

function normalizedTitle(value) {
  return normalizeWords(value).join('');
}

function trackDurationSeconds(track) {
  const seconds = Number(track?.duration ?? (Number(track?.durationMs) / 1000));
  return Number.isFinite(seconds) && seconds > 0 ? seconds : 0;
}

function trackContext(track) {
  return {
    title: String(track?.title || track?.name || '').trim(),
    artist: String(track?.artist || track?.artists || '').trim(),
    album: String(track?.album || track?.albumTitle || '').trim(),
    duration: trackDurationSeconds(track),
    videoId: String(track?.videoId || ''),
    appleMusicId: String(
      track?.appleMusicId || track?.apple_music_id || track?.appleMusicTrackId ||
      track?.catalogId || (
        /apple/i.test(String(track?.provider || track?.source || track?.platform || '')) &&
        /^\\d{5,20}$/.test(String(track?.id || '')) ? track.id : ''
      ),
    ).trim(),
  };
}

function extractTtml(payload) {
  if (typeof payload === 'string') {
    const trimmed = payload.trim();
    if (/<(?:tt:)?tt\b/i.test(trimmed)) return trimmed;
    try { return extractTtml(JSON.parse(trimmed)); } catch { return null; }
  }
  if (!payload || typeof payload !== 'object') return null;
  for (const key of ['ttml', 'ttmlContent', 'lyricsTtml', 'content']) {
    if (typeof payload[key] === 'string' && /<(?:tt:)?tt\b/i.test(payload[key])) return payload[key];
  }
  if (typeof payload.lyrics === 'string' && /<(?:tt:)?tt\b/i.test(payload.lyrics)) return payload.lyrics;
  for (const key of ['data', 'result', 'results', 'lyrics', 'payload']) {
    const nested = payload[key];
    if (Array.isArray(nested)) {
      for (const item of nested) {
        const found = extractTtml(item);
        if (found) return found;
      }
    } else if (nested && typeof nested === 'object') {
      const found = extractTtml(nested);
      if (found) return found;
    }
  }
  return null;
}

function safeLyricsUrl(value, allowedHosts) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && allowedHosts.includes(url.hostname) ? url.href : null;
  } catch {
    return null;
  }
}

function lyricMatchScore(hit, context) {
  const title = normalizedTitle(hit?.title);
  const wantedTitle = normalizedTitle(context.title);
  const artist = normalizedTitle(hit?.artist);
  const wantedArtist = normalizedTitle(context.artist);
  if (!title || !wantedTitle || !artist || !wantedArtist) return -1;
  if (!(title === wantedTitle || title.includes(wantedTitle) || wantedTitle.includes(title))) return -1;
  if (!(artist.includes(wantedArtist) || wantedArtist.includes(artist))) return -1;
  const duration = Number(hit?.duration);
  if (context.duration && Number.isFinite(duration) && Math.abs(duration - context.duration) > 3) return -1;
  return (title === wantedTitle ? 2 : 1) + (artist === wantedArtist ? 2 : 1);
}

function parsePayloadObject(text) {
  try { return JSON.parse(text); } catch { return null; }
}

export class LyricMixerService {
  constructor({ fetchImpl = globalThis.fetch, timeoutMs = REQUEST_TIMEOUT_MS } = {}) {
    this.fetchImpl = fetchImpl;
    this.timeoutMs = timeoutMs;
    this.lrclib = new LrclibService({ fetchImpl, timeoutMs: Math.max(timeoutMs, 4500) });
    this.cache = new Map();
    this.lastProvider = null;
  }

  async request(url, { headers = {}, expect = 'text' } = {}) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    timer.unref?.();
    try {
      const response = await this.fetchImpl(url, {
        method: 'GET',
        headers: {
          'User-Agent': 'HSoCrack/1.0 (+https://github.com/palabok13418/HSoCrack)',
          Accept: expect === 'json' ? 'application/json' : 'application/ttml+xml, application/xml, text/xml, application/json',
          ...headers,
        },
        signal: controller.signal,
      });
      if (!response?.ok) throw new Error('HTTP ' + (response?.status ?? 'failure'));
      const text = await response.text();
      if (Buffer.byteLength(text, 'utf8') > MAX_LYRIC_BYTES) throw new Error('Lyric response exceeded the size limit.');
      if (expect === 'json') {
        const parsed = parsePayloadObject(text);
        if (!parsed) throw new Error('Provider returned invalid JSON.');
        return parsed;
      }
      return text;
    } finally {
      clearTimeout(timer);
    }
  }

  async fromLrclib(context) {
    const record = await this.lrclib.getLyrics(context);
    const source = String(record?.syncedLyrics || '').trim();
    if (!source) return null;
    const rows = [];
    for (const line of source.split(/\r?\n/)) {
      const timestamps = [...line.matchAll(/\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]/g)];
      const text = line.replace(/\[[^\]]+\]/g, '').trim();
      if (!text) continue;
      for (const match of timestamps) {
        const fraction = String(match[3] || '').padEnd(3, '0').slice(0, 3);
        const startMs = (Number(match[1]) * 60 + Number(match[2])) * 1000 + Number(fraction || 0);
        if (Number.isFinite(startMs) && startMs >= 0) {
          rows.push({ text, startMs, endMs: 0, lineIndex: rows.length, endsWord: true });
        }
      }
    }
    rows.sort((a, b) => a.startMs - b.startMs);
    const durationMs = Math.max(0, Number(context.duration) * 1000 || 0);
    const tokens = rows.map((row, index) => {
      const next = rows[index + 1];
      const endMs = next?.startMs || (durationMs > row.startMs ? durationMs : row.startMs + 5000);
      return endMs > row.startMs ? { ...row, endMs } : null;
    }).filter(Boolean);
    return tokens.length >= 3 ? { tokens } : null;
  }

  async fromLrcRed(context) {
    if (!context.title || !context.artist) return null;
    const query = encodeURIComponent(context.title + ' ' + context.artist);
    const payload = await this.request(LRC_RED + 'search.json?q=' + query, { expect: 'json' });
    const hits = Array.isArray(payload.hits) ? payload.hits : [];
    const match = hits
      .filter((hit) => /^[A-Z0-9]{12}$/.test(String(hit.isrc || '')))
      .map((hit) => ({ hit, score: lyricMatchScore(hit, context) }))
      .filter((item) => item.score >= 0)
      .sort((a, b) => b.score - a.score)[0]?.hit;
    if (!match) return null;
    return this.request(LRC_RED + 's/' + encodeURIComponent(match.isrc) + '.ttml');
  }

  async resolveAppleMusicId(context) {
    if (context.appleMusicId) return context.appleMusicId;
    if (!context.title || !context.artist) return null;
    const term = encodeURIComponent(context.title + ' ' + context.artist);
    const catalog = await this.request(
      'https://itunes.apple.com/search?term=' + term + '&entity=song&limit=8',
      { expect: 'json' },
    );
    const match = (catalog.results || [])
      .map((item) => ({
        item,
        score: lyricMatchScore({
          title: item.trackName,
          artist: item.artistName,
          duration: Number(item.trackTimeMillis) / 1000,
        }, context),
      }))
      .filter((item) => item.score >= 0 && item.item.trackId)
      .sort((a, b) => b.score - a.score)[0]?.item;
    return match?.trackId ? String(match.trackId) : null;
  }

  async fromPaxsenix(context) {
    const appleMusicId = await this.resolveAppleMusicId(context);
    if (!appleMusicId) return null;
    return this.request(PAXSENIX + 'apple-music/lyrics?id=' +
      encodeURIComponent(appleMusicId) + '&ttml=true');
  }

  async fromZarz(context) {
    const appleMusicId = await this.resolveAppleMusicId(context);
    if (!appleMusicId) return null;
    const payload = await this.request(
      'https://api.zarz.moe/apple-music/lyrics?id=' +
      encodeURIComponent(appleMusicId) + '&v=1',
      { expect: 'json' },
    );
    return extractTtml(payload);
  }

  async fromAmllTtmlDb(context) {
    const appleMusicId = await this.resolveAppleMusicId(context);
    if (!appleMusicId) return null;
    const payload = await this.request(
      'https://api.amll.dev/v1/lyrics/get?appleMusicId=' +
      encodeURIComponent(appleMusicId),
      { expect: 'json' },
    );
    return extractTtml(payload);
  }

  async fromBinimum(context) {
    if (!context.title || !context.artist) return null;
    const url = new URL(BINIMUM);
    url.searchParams.set('track', context.title);
    url.searchParams.set('artist', context.artist);
    if (context.album) url.searchParams.set('album', context.album);
    if (context.duration) url.searchParams.set('duration', String(Math.round(context.duration)));
    const payload = await this.request(url.href, { expect: 'json' });
    const matches = Array.isArray(payload.results) ? payload.results : [];
    const match = matches
      .filter((item) => lyricMatchScore({
        title: item.title || context.title,
        artist: item.artist || context.artist,
        duration: item.duration,
      }, context) >= 0)
      .sort((a, b) => Number(b.timing_type === 'word') - Number(a.timing_type === 'word'))[0];
    const lyricsUrl = safeLyricsUrl(match?.lyricsUrl, ['lyrics-api.binimum.org']);
    if (!lyricsUrl) return null;
    return this.request(lyricsUrl);
  }

  async fromBetterLyrics(context) {
    if (!context.title || !context.artist) return null;
    const url = new URL('getLyrics', BETTER_LYRICS);
    url.searchParams.set('s', context.title);
    url.searchParams.set('a', context.artist);
    url.searchParams.set('al', context.album || '');
    url.searchParams.set('d', String(Math.round(context.duration || 0)));
    return this.request(url.href, { expect: 'json' });
  }

  async fromLyricsPlus(context) {
    if (!context.title || !context.artist) return null;
    for (const base of LYRICS_PLUS_MIRRORS) {
      const url = new URL('v2/lyrics/get', base);
      url.searchParams.set('title', context.title);
      url.searchParams.set('artist', context.artist);
      if (context.album) url.searchParams.set('album', context.album);
      if (context.duration) url.searchParams.set('duration', String(Math.round(context.duration)));
      try {
        const payload = await this.request(url.href, { expect: 'json' });
        const ttml = extractTtml(payload);
        if (ttml) return ttml;
      } catch {
        // Try the next LyricsPlus mirror.
      }
    }
    return null;
  }

  async fromUnison(context) {
    if (!context.title || !context.artist) return null;
    const makeResult = (entry) => {
      if (entry?.format !== 'ttml' || entry?.syncType !== 'richsync') return null;
      const ttml = extractTtml(entry.lyrics);
      if (!ttml) return null;
      return {
        ttml,
        attribution: {
          videoId: String(entry.videoId || context.videoId || ''),
          submitter: entry.submitter && typeof entry.submitter === 'object'
            ? {
                displayName: String(entry.submitter.displayName || ''),
                keyId: String(entry.submitter.keyId || ''),
              }
            : null,
        },
      };
    };

    const takeResult = (payload) => {
      const entries = Array.isArray(payload?.data) ? payload.data : [payload?.data];
      for (const entry of entries) {
        const result = makeResult(entry);
        if (result) return result;
      }
      return null;
    };

    const base = new URL('lyrics', UNISON);
    if (/^[A-Za-z0-9_-]{11}$/.test(context.videoId)) {
      base.searchParams.set('v', context.videoId);
    } else {
      base.searchParams.set('song', context.title);
      base.searchParams.set('artist', context.artist);
      if (context.album) base.searchParams.set('album', context.album);
      if (context.duration) base.searchParams.set('duration', String(Math.round(context.duration)));
    }
    const payload = await this.request(base.href, { expect: 'json' });
    return takeResult(payload);
  }

  async fetchTrack(track, { providerOrder = null } = {}) {
    const context = trackContext(track);
    if (!context.title || !context.artist) return null;
    const key = String(track?.id || track?.videoId || '') ||
      (context.title + '|' + context.artist + '|' + context.duration);
    const selectedOrder = Array.isArray(providerOrder) ? providerOrder.map((name) => String(name || '').trim()) : null;
    const cacheKey = key + '|providers:' + (selectedOrder ? selectedOrder.join(',') : 'default');
    if (this.cache.has(cacheKey)) return this.cache.get(cacheKey);

    const available = {
      'lrc.red': () => this.fromLrcRed(context),
      PaxSenix: () => this.fromPaxsenix(context),
      'AMLL TTML DB': () => this.fromAmllTtmlDb(context),
      Zarz: () => this.fromZarz(context),
      'LRCLIB (LYRICSFILE FORMAT)': () => this.fromLrclib(context),
      'LRCLIB (LYRICSFILE)': () => this.fromLrclib(context),
      'BetterLyrics Portato': () => this.fromBetterLyrics(context),
      BetterLyrics: () => this.fromBetterLyrics(context),
      LyricsPlus: () => this.fromLyricsPlus(context),
      Unison: () => this.fromUnison(context),
    };
    const defaultProviders = [
      ['lrc.red', () => this.fromLrcRed(context)],
      ['PaxSenix', () => this.fromPaxsenix(context)],
      ['BiniLyrics', () => this.fromBinimum(context)],
      ['BetterLyrics', () => this.fromBetterLyrics(context)],
      ['LyricsPlus', () => this.fromLyricsPlus(context)],
      ['Unison', () => this.fromUnison(context)],
      ['AMLL TTML DB', () => this.fromAmllTtmlDb(context)],
      ['Zarz', () => this.fromZarz(context)],
    ];
    const providers = selectedOrder
      ? [...new Set(selectedOrder.filter((name) => available[name]))].map((name) => [name, available[name]])
      : defaultProviders;
    const task = (async () => {
      for (const [provider, load] of providers) {
        try {
          const payload = await load();
          const suppliedTokens = Array.isArray(payload?.tokens) ? payload.tokens : null;
          const ttml = suppliedTokens ? null : extractTtml(payload);
          const tokens = suppliedTokens || (ttml ? parseSyllableTtml(ttml) : []);
          if (tokens.length >= 3) {
            const result = {
              provider,
              tokens,
              duration: context.duration,
              videoId: context.videoId,
              attribution: payload && typeof payload === 'object' ? payload.attribution || null : null,
              timingFormat: suppliedTokens ? 'line-synced' : 'ttml',
            };
            this.lastProvider = provider;
            return result;
          }
        } catch (error) {
          console.info('[lyrics] ' + provider + ' unavailable: ' + String(error?.message || error).slice(0, 140));
        }
      }
      return null;
    })();

    this.cache.set(cacheKey, task);
    try {
      const result = await task;
      if (!result && this.cache.get(cacheKey) === task) this.cache.delete(cacheKey);
      while (this.cache.size > 24) this.cache.delete(this.cache.keys().next().value);
      return result;
    } catch (error) {
      if (this.cache.get(cacheKey) === task) this.cache.delete(cacheKey);
      throw error;
    }
  }

  async analyzePair(outgoingTrack, incomingTrack, beatAnalysis = {}) {
    const [outgoing, incoming] = await Promise.all([
      this.fetchTrack(outgoingTrack),
      this.fetchTrack(incomingTrack),
    ]);
    if (!outgoing || !incoming) return null;

    const meaningful = (entry) => timedWords(entry.tokens)
      .map((token) => token.text)
      .filter((word) => word.length > 1 && !STOP_WORDS.has(word));
    const outgoingWords = meaningful(outgoing);
    const incomingWords = meaningful(incoming);
    const outgoingSet = new Set(outgoingWords);
    const incomingSet = new Set(incomingWords);
    const sharedWords = [...outgoingSet].filter((word) => incomingSet.has(word));
    const outgoingOnly = [...outgoingSet].filter((word) => !incomingSet.has(word));
    const incomingOnly = [...incomingSet].filter((word) => !outgoingSet.has(word));
    const union = new Set([...outgoingSet, ...incomingSet]);
    const similarity = union.size ? sharedWords.length / union.size : 0;

    const outgoingDurationMs = trackDurationSeconds(outgoingTrack) * 1000;
    const outgoingTail = outgoing.tokens.filter((token) =>
      token.startMs >= Math.max(0, outgoingDurationMs - 24_000) &&
      token.startMs <= outgoingDurationMs);
    const incomingIntro = incoming.tokens.filter((token) => token.startMs <= 24_000);
    const outgoingTimedWords = timedWords(outgoingTail)
      .filter((token) => token.text.length > 1 && !STOP_WORDS.has(token.text));
    const incomingTimedWords = timedWords(incomingIntro)
      .filter((token) => token.text.length > 1 && !STOP_WORDS.has(token.text));
    const outgoingText = outgoingTimedWords.map((token) => token.text);
    const incomingText = incomingTimedWords.map((token) => token.text);

    let bestMatch = { length: 0, text: '', incomingStartMs: null };
    let previous = new Uint16Array(incomingText.length + 1);
    for (let leftIndex = 0; leftIndex < outgoingText.length; leftIndex++) {
      const left = outgoingText[leftIndex];
      const current = new Uint16Array(incomingText.length + 1);
      for (let index = 1; index <= incomingText.length; index++) {
        if (left && left === incomingText[index - 1]) {
          current[index] = previous[index - 1] + 1;
          if (current[index] > bestMatch.length) {
            const length = current[index];
            bestMatch = {
              length,
              text: outgoingText.slice(leftIndex - length + 1, leftIndex + 1).join(' '),
              incomingStartMs: incomingTimedWords[index - length].startMs,
            };
          }
        }
      }
      previous = current;
    }

    const outgoingLines = new Map();
    for (const token of outgoingTail) {
      const previousLine = outgoingLines.get(token.lineIndex);
      outgoingLines.set(token.lineIndex, Math.max(previousLine || 0, token.endMs));
    }
    const durationSeconds = trackDurationSeconds(outgoingTrack);
    const safeLineEnds = [...outgoingLines.values()]
      .filter((endMs) => endMs >= Math.max(0, (durationSeconds - 24) * 1000) &&
        endMs <= (durationSeconds - 5) * 1000)
      .sort((a, b) => b - a);
    const outgoingDownbeats = Array.isArray(beatAnalysis.outgoing?.downbeats)
      ? beatAnalysis.outgoing.downbeats
      : [];
    let outgoingSafeStart = null;
    if (safeLineEnds.length && outgoingDownbeats.length) {
      const phraseEnd = safeLineEnds[0] / 1000;
      const candidates = outgoingDownbeats.filter((time) =>
        time >= phraseEnd && time >= durationSeconds - 24 && time <= durationSeconds - 5);
      if (candidates.length) outgoingSafeStart = candidates[0];
    }

    const incomingLines = new Map();
    const earlyIncomingWords = timedWords(incoming.tokens).filter((token) => token.startMs <= 18_000);
    for (const token of earlyIncomingWords) {
      if (!incomingLines.has(token.lineIndex)) incomingLines.set(token.lineIndex, token.startMs);
    }
    const firstLyricStart = [...incomingLines.values()].sort((a, b) => a - b)[0];
    const phraseCueTarget = bestMatch.length >= 2 &&
      Number.isFinite(bestMatch.incomingStartMs) &&
      bestMatch.incomingStartMs <= 18_000
      ? bestMatch.incomingStartMs
      : firstLyricStart;
    const incomingDownbeats = Array.isArray(beatAnalysis.incoming?.downbeats)
      ? beatAnalysis.incoming.downbeats
      : [];
    let incomingCue = null;
    if (Number.isFinite(phraseCueTarget) && incomingDownbeats.length) {
      const nearest = incomingDownbeats
        .filter((time) => time >= 0 && time <= 18)
        .sort((a, b) => Math.abs(a * 1000 - phraseCueTarget) - Math.abs(b * 1000 - phraseCueTarget))[0];
      if (nearest != null && Math.abs(nearest * 1000 - phraseCueTarget) <= 1800) incomingCue = nearest;
    }

    return {
      outgoingProvider: outgoing.provider,
      incomingProvider: incoming.provider,
      outgoingTokenCount: outgoing.tokens.length,
      incomingTokenCount: incoming.tokens.length,
      sharedWordCount: sharedWords.length,
      outgoingUniqueWordCount: outgoingOnly.length,
      incomingUniqueWordCount: incomingOnly.length,
      commonRatio: similarity,
      sharedWords: sharedWords.slice(0, 16),
      sharedSequence: bestMatch.length >= 2 ? bestMatch.text : null,
      sharedSequenceLength: bestMatch.length,
      style: bestMatch.length >= 2 ? 'call-and-response' : 'phrase-contrast',
      outgoingSafeStart,
      incomingCue,
    };
  }

  clear() {
    this.cache.clear();
  }
}
