import { sanitizeText } from '../utils.js';

const LRC_LINE = /\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g;
const LRC_WORD = /<(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?>([^<]*)/g;

function fractionMs(value = '') {
  return value ? Number(value.padEnd(3, '0').slice(0, 3)) : 0;
}
function lrcTime(minutes, seconds, fraction = '') {
  return Number(minutes) * 60_000 + Number(seconds) * 1000 + fractionMs(fraction);
}
function decodeEntities(value) {
  return String(value || '')
    .replace(/&amp;/gi, '&').replace(/&lt;/gi, '<').replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"').replace(/&apos;|&#39;/gi, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(Number.parseInt(n, 16)));
}
function cleanLyricText(value) {
  return decodeEntities(String(value || '').replace(/<[^>]*>/g, ''))
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
    .replace(/\s+/g, ' ').trim();
}

/** TTML clock values are converted to milliseconds; bare numbers mean seconds. */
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

function xmlAttribute(attributes, name) {
  const expression = name + "\\s*=\\s*([\"'])(.*?)\\1";
  return new RegExp(expression, 'i').exec(attributes)?.[2] ?? '';
}

/** Parse standard LRC and enhanced LRC with per-word timestamps. */
export function parseLrc(input) {
  const parsed = [];
  let offsetMs = 0;
  for (const rawLine of String(input || '').replace(/^\uFEFF/, '').split(/\r?\n/)) {
    const offset = /^\s*\[offset\s*:\s*([+-]?\d+)\s*\]\s*$/i.exec(rawLine);
    if (offset) {
      offsetMs = Number(offset[1]);
      continue;
    }
    const stamps = [...rawLine.matchAll(LRC_LINE)];
    if (!stamps.length) continue;
    const lastStamp = stamps.at(-1);
    const body = rawLine.slice(lastStamp.index + lastStamp[0].length);
    const wordMarks = [...body.matchAll(LRC_WORD)];
    const text = cleanLyricText(body.replace(/<\d{1,3}:\d{2}(?:[.:]\d{1,3})?>/g, ' '));
    if (!text) continue;
    const words = wordMarks.map((mark) => ({
      startMs: Math.max(0, lrcTime(mark[1], mark[2], mark[3]) + offsetMs),
      endMs: 0,
      text: cleanLyricText(mark[4]),
    })).filter((word) => word.text);
    for (const stamp of stamps) {
      parsed.push({
        timeMs: Math.max(0, lrcTime(stamp[1], stamp[2], stamp[3]) + offsetMs),
        text,
        words: words.map((word) => ({ ...word })),
      });
    }
  }
  parsed.sort((a, b) => a.timeMs - b.timeMs);
  for (let index = 0; index < parsed.length; index++) {
    const line = parsed[index];
    const nextLineStart = parsed[index + 1]?.timeMs ?? line.timeMs + 5000;
    line.words.sort((a, b) => a.startMs - b.startMs);
    line.words = line.words.map((word, wordIndex) => ({
      ...word,
      endMs: Math.max(word.startMs, line.words[wordIndex + 1]?.startMs ?? nextLineStart),
    }));
  }
  return parsed.slice(0, 400);
}

function parseTtmlParagraphs(ttml) {
  const paragraphs = [...String(ttml || '').matchAll(/<p\b([^>]*)>([\s\S]*?)<\/p>/gi)];
  const lines = [];
  for (const paragraph of paragraphs) {
    const attributes = paragraph[1];
    const inner = paragraph[2];
    const spans = [...inner.matchAll(/<span\b([^>]*)>([\s\S]*?)<\/span>/gi)];
    const words = [];
    let pending = null;
    let previousEnd = 0;
    const flush = () => {
      if (pending?.text) words.push(pending);
      pending = null;
    };
    for (const span of spans) {
      const gap = inner.slice(previousEnd, span.index);
      const spanText = cleanLyricText(span[2]);
      const begin = parseTtmlTime(xmlAttribute(span[1], 'begin'));
      const end = parseTtmlTime(xmlAttribute(span[1], 'end'));
      if (!spanText || begin == null) {
        flush();
        previousEnd = span.index + span[0].length;
        continue;
      }
      const separated = /\s/.test(gap) || /^\s/.test(span[2]) || /\s$/.test(pending?.rawTail || '');
      if (pending && !separated) {
        pending.text += spanText;
        pending.endMs = Math.max(pending.endMs, end ?? begin);
        pending.rawTail = span[2];
      } else {
        flush();
        pending = { startMs: begin, endMs: Math.max(begin, end ?? begin), text: spanText, rawTail: span[2] };
      }
      if (/\s$/.test(span[2])) flush();
      previousEnd = span.index + span[0].length;
    }
    flush();
    const text = cleanLyricText(inner);
    if (!text) continue;
    const timeMs = parseTtmlTime(xmlAttribute(attributes, 'begin')) ?? words[0]?.startMs;
    if (timeMs == null) continue;
    lines.push({ timeMs, text, words: words.map(({ rawTail, ...word }) => word) });
  }
  return lines.sort((a, b) => a.timeMs - b.timeMs).slice(0, 400);
}

/** Parse TTML word/syllable timing used by BitChord's web lyrics renderer. */
export function parseTtml(ttml) {
  return parseTtmlParagraphs(ttml);
}

function extractLyricsPayload(value) {
  if (typeof value === 'string') return value.trim() || null;
  if (!value || typeof value !== 'object') return null;
  for (const key of ['ttml', 'lrc', 'syncedLyrics', 'lyrics', 'content', 'text']) {
    if (typeof value[key] === 'string' && value[key].trim()) return value[key].trim();
    if (value[key] && typeof value[key] === 'object') {
      const nested = extractLyricsPayload(value[key]);
      if (nested) return nested;
    }
  }
  return value.data ? extractLyricsPayload(value.data) : null;
}

export function parseLyricsDocument(raw) {
  const content = String(raw || '').replace(/^\uFEFF/, '').trim();
  if (!content) return [];
  if (/<tt(?:\s|>)/i.test(content) || /<p\b[^>]*\bbegin\s*=/i.test(content)) return parseTtml(content);
  return parseLrc(content);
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

/** Mark completed words and the currently sung word in a Discord embed. */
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
    const wordText = escapeLyricMarkdown(word.text);
    if (index < activeIndex) return '**' + wordText + '**';
    if (index === activeIndex) return '**__' + wordText + '__**';
    return wordText;
  }).join(' ');
}

export class LyricsService {
  constructor({ endpoint = '', token = '', timeoutMs = 12000 } = {}) {
    this.endpoint = String(endpoint || '').trim();
    this.token = String(token || '').trim();
    this.timeoutMs = timeoutMs;
  }

  async lookup(track) {
    if (!this.endpoint) throw new Error('No authorized lyrics provider is configured. Set LYRICS_PROVIDER_URL to your licensed synced-lyrics endpoint, then restart the bot.');
    if (!track?.title) throw new Error('There is no current song to look up lyrics for.');
    let url;
    try { url = new URL(this.endpoint); }
    catch { throw new Error('LYRICS_PROVIDER_URL is not a valid URL.'); }
    if (url.protocol !== 'https:') throw new Error('The lyrics provider must use HTTPS.');
    url.searchParams.set('title', sanitizeText(track.title, 180));
    url.searchParams.set('artist', sanitizeText(track.artist || '', 180));
    url.searchParams.set('duration', String(Math.max(0, Number(track.duration) || 0)));
    url.searchParams.set('videoId', sanitizeText(track.videoId || track.id || '', 160));
    const headers = { accept: 'application/json, text/plain, application/xml, text/xml' };
    if (this.token) headers.authorization = 'Bearer ' + this.token;
    let response;
    try {
      response = await fetch(url, { headers, signal: AbortSignal.timeout(this.timeoutMs), redirect: 'follow' });
    } catch (error) {
      throw new Error('Lyrics provider could not be reached: ' + sanitizeText(error?.message || error, 180));
    }
    if (!response.ok) throw new Error('Lyrics provider returned HTTP ' + response.status + '.');
    const body = await response.text();
    if (body.length > 1_500_000) throw new Error('Lyrics provider response exceeded the 1.5 MB limit.');
    let payload = body;
    try { payload = JSON.parse(body); } catch { /* Raw LRC or TTML body. */ }
    const document = extractLyricsPayload(payload);
    if (!document) throw new Error('Lyrics provider returned no LRC or TTML content.');
    const lines = parseLyricsDocument(document);
    if (!lines.length || !lines.some((line) => line.timeMs > 0 || line.words.length)) throw new Error('No synchronized lyrics were found for the current song.');
    const source = sanitizeText(payload?.source || payload?.provider || 'Configured lyrics provider', 80);
    return { lines, source };
  }
}
