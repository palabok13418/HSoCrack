import { sanitizeText } from '../utils.js';

function asSettingString(value) {
  if (value == null) return null;
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return JSON.stringify(value);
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
    catch { throw new Error(`Addon returned invalid JSON (HTTP ${response.status}).`); }
    if (!response.ok) {
      const message = json?.message || json?.error || `HTTP ${response.status}`;
      throw new Error(`Addon request failed: ${sanitizeText(message, 220)}`);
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
      if (setting?.key && setting.default != null) output[setting.key] = asSettingString(setting.default);
    }
    return output;
  }

  async qualityOptions() {
    const manifest = await this.manifest();
    const setting = (manifest.settings || []).find((item) => String(item?.key).toLowerCase() === 'quality');
    return (setting?.options || []).map((option) => ({
      value: asSettingString(option?.value),
      label: sanitizeText(asSettingString(option?.label) || asSettingString(option?.value) || '', 90),
    })).filter((item) => item.value).slice(0, 25);
  }

  setQuality(value) { this.selectedQuality = String(value || '').trim(); }

  async search(query, limit = 8) {
    const clean = sanitizeText(query, 180);
    if (!clean) throw new Error('Enter a song or artist to search for.');
    const params = new URLSearchParams(await this.defaultSettings());
    const chosenQuality = this.selectedQuality;
    if (chosenQuality) params.set('quality', chosenQuality);
    params.set('q', clean);
    const result = await this.requestJson(`${this.baseUrl}/search?${params.toString()}`, { timeoutMs: 30000 });
    const tracks = Array.isArray(result.tracks) ? result.tracks : [];
    return tracks.slice(0, limit).map((track) => ({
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
      streamURL: track.streamURL || null,
    })).filter((track) => track.id || track.streamURL);
  }

  async stream(track) {
    if (track.streamURL) return { url: remoteHttpUrl(track.streamURL), details: null };
    if (!track.id) throw new Error('This search result has no addon track ID.');
    const params = new URLSearchParams(await this.defaultSettings());
    if (this.selectedQuality) params.set('quality', this.selectedQuality);
    const url = `${this.baseUrl}/stream/${encodeURIComponent(track.id)}${params.size ? `?${params}` : ''}`;
    const result = await this.requestJson(url, { timeoutMs: 30000 });
    if (result.error) throw new Error(sanitizeText(result.error, 220));
    if (!result.url) throw new Error('The addon did not return a playable stream URL.');
    if (result.encrypted && result.encrypted !== false && result.encrypted !== 'none') throw new Error('The addon returned an encrypted stream that this bot cannot decode.');
    return { url: remoteHttpUrl(result.url), details: result };
  }
}
