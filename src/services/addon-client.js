import { sanitizeText } from '../utils.js';

function asSettingString(value) {
  if (value == null) return null;
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return JSON.stringify(value);
}

export function isDolbyAtmos(item = {}) {
  if (item.atmos === true || item.atmos === 1 || String(item.atmos).toLowerCase() === 'true') return true;
  const metadata = [
    item.audioMode,
    ...(Array.isArray(item.audioModes) ? item.audioModes : []),
    item.codec,
    item.format,
    item.container,
    item.audioQuality,
    item.quality,
  ].filter(Boolean).join(' ').toLowerCase();
  return /dolby[\s_-]*atmos|\batmos\b|e-?ac-?3[\s_-]*joc|\bjoc\b/.test(metadata);
}

function qualityOptionScore(option) {
  const value = String(option?.value ?? '').toLowerCase();
  const label = String(option?.label ?? '').toLowerCase();
  const allText = value + ' ' + label;
  const atmospheric = /dolby[\s_-]*atmos|\batmos\b|e-?ac-?3|\bjoc\b/.test(allText);
  const valueHasAtmos = /dolby[\s_-]*atmos|\batmos\b|e-?ac-?3|\bjoc\b/.test(value);
  const valueHasStereoTier = /(max|maximum|best|highest|ultra|hi[ -]?res|high[ -]?res|lossless|flac|alac|wav|high|320)/.test(value);
  if (!value || (valueHasAtmos && !valueHasStereoTier)) return -Infinity;

  // Atmos may be mentioned as an optional rendition of a MAX/Hi-Res tier.
  // Keep that tier: we omit the atmos hint, then reject any Atmos stream response.
  const text = allText.replace(/dolby[\s_-]*atmos|\batmos\b|e-?ac-?3|\bjoc\b/g, ' ');
  if (/(^|[\s_-])(max|maximum|best|highest|ultra)([\s_-]|$)/.test(text)) return 100;
  if (/(hi[ -]?res|high[ -]?res|24[ -]?bit|192[ -]?khz)/.test(text)) return 95;
  if (/(lossless|flac|alac|wav)/.test(text)) return 90;
  if (/(320|high|hq|premium)/.test(text)) return 70;
  if (/(medium|normal)/.test(text)) return 45;
  if (/(low|economy|data[ -]?saver)/.test(text)) return 10;
  return atmospheric ? -Infinity : 30;
}

export function selectBestNonAtmosQuality(options = []) {
  const ranked = options
    .map((option, index) => ({ option, index, score: qualityOptionScore(option) }))
    .filter((entry) => Number.isFinite(entry.score))
    .sort((a, b) => b.score - a.score || a.index - b.index);
  return ranked[0]?.option || null;
}

function remoteHttpUrl(raw) {
  const url = new URL(raw);
  if (!['http:', 'https:'].includes(url.protocol)) throw new Error('The addon returned a non-HTTP stream URL.');
  if (['localhost', '127.0.0.1', '::1'].includes(url.hostname.toLowerCase()) || url.hostname.endsWith('.local')) {
    throw new Error('The addon returned a local-network stream URL, which the bot refuses to fetch.');
  }
  return url.toString();
}

export class AddonClient {
  constructor(manifestUrl) {
    const url = new URL(manifestUrl);
    if (!['http:', 'https:'].includes(url.protocol)) throw new Error('Addon manifest must use HTTP or HTTPS.');
    this.manifestUrl = url.toString();
    url.pathname = url.pathname.replace(/\/manifest\.json\/?$/i, '').replace(/\/$/, '');
    url.search = '';
    url.hash = '';
    this.baseUrl = url.toString().replace(/\/$/, '');
    this._manifestPromise = null;
    this._manifest = null;
    this.selectedQuality = '';
  }

  async requestJson(url, options = {}) {
    const response = await fetch(url, {
      ...options,
      headers: { 'accept': 'application/json', 'user-agent': 'BitChord-Discord-Bot/1.0', ...(options.headers || {}) },
      signal: AbortSignal.timeout(options.timeoutMs || 20000),
    });
    const text = await response.text();
    let json;
    try { json = text ? JSON.parse(text) : {}; }
    catch { throw new Error(\`Addon returned invalid JSON (HTTP \${response.status}).\`); }
    if (!response.ok) {
      const message = json?.message || json?.error || \`HTTP \${response.status}\`;
      throw new Error(\`Addon request failed: \${sanitizeText(message, 220)}\`);
    }
    return json;
  }

  async manifest({ refresh = false } = {}) {
    if (refresh) this._manifestPromise = null;
    if (!this._manifestPromise) {
      this._manifestPromise = this.requestJson(this.manifestUrl).then((manifest) => {
        if (!manifest || typeof manifest !== 'object' || !manifest.id) throw new Error('The supplied URL did not return a valid BitChord addon manifest.');
        this._manifest = manifest;
        return manifest;
      }).catch((error) => {
        this._manifestPromise = null;
        throw error;
      });
    }
    return this._manifestPromise;
  }

  async defaultSettings() {
    const manifest = await this.manifest();
    const output = {};
    for (const setting of manifest.settings || []) {
      if (setting?.key && setting.default != null && setting.key !== 'quality' && !/atmos|dolby/i.test(setting.key)) {
        output[setting.key] = asSettingString(setting.default);
      }
    }

    const qualitySetting = (manifest.settings || []).find((item) => String(item?.key).toLowerCase() === 'quality');
    const options = Array.isArray(qualitySetting?.options) ? qualitySetting.options : [];
    const selected = options.find((item) => asSettingString(item?.value) === this.selectedQuality && Number.isFinite(qualityOptionScore(item)))
      || selectBestNonAtmosQuality(options);

    // Prefer the best declared non-Atmos option. If the addon has no custom
    // quality picker, request BitChord's highest standard tier (LOSSLESS).
    const requestedQuality = selected?.value ?? qualitySetting?.default ?? (options.length ? null : 'LOSSLESS');
    if (requestedQuality != null && !isDolbyAtmos({ quality: asSettingString(requestedQuality) })) {
      output.quality = asSettingString(requestedQuality);
    }
    // Intentionally omit every Atmos-related parameter: Discord's output path is stereo.
    for (const key of Object.keys(output)) {
      if (/atmos|dolby/i.test(key)) delete output[key];
    }
    return output;
  }

  async qualityOptions() {
    const manifest = await this.manifest();
    const setting = (manifest.settings || []).find((item) => String(item?.key).toLowerCase() === 'quality');
    return (setting?.options || []).map((option) => ({
      value: asSettingString(option?.value),
      label: sanitizeText(asSettingString(option?.label) || asSettingString(option?.value) || '', 90),
      score: qualityOptionScore(option),
    })).filter((item) => item.value && Number.isFinite(item.score))
      .sort((a, b) => b.score - a.score)
      .slice(0, 25)
      .map(({ value, label }) => ({ value, label }));
  }

  setQuality(value) {
    const clean = String(value || '').trim();
    if (isDolbyAtmos({ quality: clean })) {
      console.warn('[addon] Ignoring a saved Dolby Atmos quality because Discord voice playback is stereo-only.');
      this.selectedQuality = '';
      return;
    }
    this.selectedQuality = clean;
  }

  async search(query, limit = 8) {
    const clean = sanitizeText(query, 180);
    if (!clean) throw new Error('Enter a song or artist to search for.');
    const params = new URLSearchParams(await this.defaultSettings());
    params.set('q', clean);
    const result = await this.requestJson(\`\${this.baseUrl}/search?\${params.toString()}\`, { timeoutMs: 30000 });
    const tracks = Array.isArray(result.tracks) ? result.tracks : [];
    return tracks.map((track) => ({
      id: String(track.id || ''),
      title: sanitizeText(track.title || 'Unknown title', 180),
      artist: sanitizeText(track.artist || 'Unknown artist', 180),
      album: sanitizeText(track.album || '', 180),
      duration: Number.isFinite(Number(track.duration)) ? Number(track.duration) : null,
      artwork: track.artworkURL || track.albumArtworkURL || null,
      format: sanitizeText(track.format || '', 50),
      audioQuality: sanitizeText(track.audioQuality || '', 80),
      audioMode: sanitizeText(track.audioMode || '', 50),
      audioModes: Array.isArray(track.audioModes) ? track.audioModes : [],
      atmos: track.atmos === true || track.atmos === 1 || String(track.atmos).toLowerCase() === 'true',
      codec: sanitizeText(track.codec || '', 50),
      streamURL: track.streamURL || null,
    })).filter((track) => (track.id || track.streamURL) && !isDolbyAtmos(track)).slice(0, limit);
  }

  async stream(track) {
    if (isDolbyAtmos(track)) throw new Error('This result is Dolby Atmos. The Discord bot only plays stereo audio.');
    if (track.streamURL) return { url: remoteHttpUrl(track.streamURL), details: null };
    if (!track.id) throw new Error('This search result has no addon track ID.');
    const params = new URLSearchParams(await this.defaultSettings());
    const url = \`\${this.baseUrl}/stream/\${encodeURIComponent(track.id)}\${params.size ? \`?\${params}\` : ''}\`;
    const result = await this.requestJson(url, { timeoutMs: 30000 });
    if (result.error) throw new Error(sanitizeText(result.error, 220));
    if (isDolbyAtmos(result)) throw new Error('The addon returned a Dolby Atmos stream. A stereo rendition is required for Discord.');
    if (!result.url) throw new Error('The addon did not return a playable stream URL.');
    if (result.encrypted && result.encrypted !== false && result.encrypted !== 'none') throw new Error('The addon returned an encrypted stream that this bot cannot decode.');
    return { url: remoteHttpUrl(result.url), details: result };
  }
}
