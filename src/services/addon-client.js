import { sanitizeText } from '../utils.js';

function asSettingString(value) {
  if (value == null) return null;
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return JSON.stringify(value);
}

export function isDolbyAtmos(item = {}) {
  if (item.atmos === true || item.atmos === 1 || String(item.atmos).toLowerCase() === 'true') return true;
  const hasAtmos = (value) => /dolby[\s_-]*atmos|\batmos\b|e-?ac-?3[\s_-]*joc|\bjoc\b/i.test(String(value || ''));
  const audioMode = String(item.audioMode || '');
  const audioModes = Array.isArray(item.audioModes) ? item.audioModes : [];
  const codecMetadata = [item.codec, item.format, item.container].filter(Boolean).join(' ');
  if (hasAtmos(audioMode) || hasAtmos(codecMetadata)) return true;

  const hasAtmosMode = audioModes.some(hasAtmos);
  const hasStereoMode = audioModes.some((mode) => /stereo|pcm|aac|flac|alac|mp3|2[._ -]?0/i.test(String(mode)));
  if (hasAtmosMode && !hasStereoMode) return true;

  // Some addons mention Atmos as an optional rendition on a quality label.
  // Do not reject such a tier unless the label describes Atmos alone.
  const qualityLabel = [item.audioQuality, item.quality].filter(Boolean).join(' ');
  const hasNonAtmosQuality = /(lossless|flac|alac|wav|hi[ -]?res|high[ -]?res|stereo|320\s?kbps)/i.test(qualityLabel);
  return hasAtmos(qualityLabel) && !hasNonAtmosQuality;
}

function qualityOptionScore(option) {
  const value = String(option?.value ?? '').toLowerCase();
  const label = String(option?.label ?? '').toLowerCase();
  const allText = value + ' ' + label;
  const atmospheric = /dolby[\s_-]*atmos|\batmos\b|e-?ac-?3|\bjoc\b/.test(allText);
  const valueHasAtmos = /dolby[\s_-]*atmos|\batmos\b|e-?ac-?3|\bjoc\b/.test(value);
  if (!value || valueHasAtmos) return -Infinity;

  // A normal MAX/Hi-Res value can mention that Atmos exists as an optional
  // rendition. Keep the ordinary tier, omit the Atmos hint, and validate the
  // actual returned stream metadata before passing audio to Discord.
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

const BITCHORD_COMPAT_USER_AGENT = 'BitChord/v1.0.0 (HSoCrack Discord Bot; addon-protocol-compatible)';

function retryDelay(response, attempt) {
  const retryAfter = Number(response.headers.get('retry-after'));
  const milliseconds = Number.isFinite(retryAfter) && retryAfter > 0
    ? retryAfter * 1000
    : 500 * (2 ** attempt);
  return Math.min(8000, Math.max(500, milliseconds));
}

function sleep(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

export class AddonClient {
  constructor(manifestUrl) {
    const url = new URL(manifestUrl);
    if (!['http:', 'https:'].includes(url.protocol)) throw new Error('Addon manifest must use HTTP or HTTPS.');

    // BitChord accepts either an addon root or its explicit manifest URL.
    // Normalise roots to /manifest.json instead of requesting the host root,
    // which may return 404 or be protected by a different access rule.
    url.hash = '';
    url.pathname = url.pathname.replace(/\/+$/, '') || '/';
    if (!/\/manifest\.json$/i.test(url.pathname)) {
      url.pathname = (url.pathname === '/' ? '' : url.pathname) + '/manifest.json';
    }
    this.manifestUrl = url.toString();

    const baseUrl = new URL(url);
    baseUrl.pathname = baseUrl.pathname.replace(/\/manifest\.json$/i, '').replace(/\/+$/, '');
    this.baseSearchParams = new URLSearchParams(baseUrl.searchParams);
    baseUrl.search = '';
    baseUrl.hash = '';
    this.baseUrl = baseUrl.toString().replace(/\/$/, '');
    this._manifestPromise = null;
    this._manifest = null;
    this.selectedQuality = '';
  }

  endpointUrl(endpoint, params = new URLSearchParams()) {
    const endpointPath = String(endpoint).replace(/^\/+/, '');
    const url = new URL(this.baseUrl + '/' + endpointPath);
    // Private addon URLs may carry access credentials in their query string.
    // Preserve those on /search and /stream; protocol settings take precedence
    // if an addon happens to use the same parameter names.
    const merged = new URLSearchParams(this.baseSearchParams);
    for (const [key, value] of params) merged.set(key, value);
    url.search = merged.toString();
    return url.toString();
  }
  async requestJson(url, options = {}) {
    const { timeoutMs = 20000, ...fetchOptions } = options;
    for (let attempt = 0; ; attempt++) {
      let response;
      try {
        response = await fetch(url, {
          ...fetchOptions,
          method: fetchOptions.method || 'GET',
          redirect: 'follow',
          headers: {
            'accept': 'application/json',
            'user-agent': BITCHORD_COMPAT_USER_AGENT,
            ...(fetchOptions.headers || {}),
          },
          signal: AbortSignal.timeout(timeoutMs),
        });
      } catch (error) {
        const retryable = error instanceof TypeError ||
          error?.name === 'AbortError' ||
          error?.name === 'TimeoutError' ||
          ['ECONNRESET', 'ETIMEDOUT', 'EAI_AGAIN', 'ENOTFOUND', 'ECONNREFUSED', 'EHOSTUNREACH', 'ENETUNREACH'].includes(error?.cause?.code || error?.code);
        if (retryable && attempt < 2) {
          await sleep(500 * (2 ** attempt));
          continue;
        }
        let host = 'addon host';
        try { host = new URL(url).host; } catch { /* Keep the generic label. */ }
        const code = error?.cause?.code || error?.code;
        const reason = code || (error?.name === 'TimeoutError' || error?.name === 'AbortError' ? 'request timed out' : 'network request failed');
        throw new Error(`Addon connection failed (${host}; ${sanitizeText(reason, 80)}). Check FadeHost DNS/network access and confirm the addon server is online.`);
      }

      if (response.status === 429 && attempt < 2) {
        await sleep(retryDelay(response, attempt));
        continue;
      }

      const text = await response.text();
      const challenge = /^BitChord(?:\s|$)/i.test(response.headers.get('www-authenticate') || '');
      if (response.status === 401 && challenge) {
        throw new Error('This addon requires genuine BitChord device attestation (bitchordAuth). HSoCrack cannot generate the Android hardware-backed proof.');
      }

      if (!response.ok) {
        let payload = null;
        try { payload = text ? JSON.parse(text) : null; } catch { /* Non-JSON error pages are normal for proxies and access gateways. */ }
        const detail = payload?.message || payload?.error || payload?.detail;
        if (response.status === 403) {
          throw new Error(detail
            ? `Addon access denied (HTTP 403): ${sanitizeText(detail, 180)}. Check the addon host's access rules and any required credentials.`
            : 'Addon access denied (HTTP 403). The server or its access gateway refused this host/request. Check its allowlist, access rules, and required credentials.');
        }
        const message = detail || `HTTP ${response.status}`;
        throw new Error(`Addon request failed (HTTP ${response.status}): ${sanitizeText(message, 220)}.`);
      }

      let json;
      try { json = text ? JSON.parse(text) : {}; }
      catch {
        throw new Error(`Addon returned invalid JSON (HTTP ${response.status}).`);
      }
      return json;
    }
  }

  async manifest({ refresh = false, timeoutMs = 20000 } = {}) {
    if (refresh) this._manifestPromise = null;
    if (!this._manifestPromise) {
      this._manifestPromise = this.requestJson(this.manifestUrl, { timeoutMs }).then((manifest) => {
        if (!manifest || typeof manifest !== 'object' || !manifest.id) throw new Error('The supplied URL did not return a valid BitChord addon manifest.');
        if (manifest.bitchordAuth === true || manifest.requiresBitChordAuth === true) {
          throw new Error('This addon declares bitchordAuth and requires genuine BitChord Android device attestation. HSoCrack cannot fake that hardware-backed identity.');
        }
        if (Array.isArray(manifest.resources)) {
          const resources = manifest.resources.map((item) => String(item).toLowerCase());
          if (!resources.includes('search') || !resources.includes('stream')) {
            throw new Error('This addon does not declare both required resources: search and stream.');
          }
        }
        this._manifest = manifest;
        return manifest;
      }).catch((error) => {
        this._manifestPromise = null;
        throw error;
      });
    }
    return this._manifestPromise;
  }

  async defaultSettings({ timeoutMs = 20000 } = {}) {
    const manifest = await this.manifest({ timeoutMs });
    const output = {};
    for (const setting of manifest.settings || []) {
      const defaultValue = setting?.default ?? setting?.defaultValue;
      if (!setting?.key || defaultValue == null) continue;
      if (String(setting.key).toLowerCase() === 'quality') continue;
      if (/^(atmos|dolby.?atmos)$/i.test(String(setting.key))) {
        // Discord playback is stereo-only. Pin declared Atmos selectors to an
        // explicit off value rather than forwarding a manifest default of auto.
        const off = (setting.options || []).find((option) =>
          /^(0|false|off|no|none|never|stereo)$/i.test(asSettingString(option?.value) || ''));
        output[setting.key] = asSettingString(off?.value ?? '0');
        continue;
      }
      output[setting.key] = asSettingString(defaultValue);
    }

    const qualitySetting = (manifest.settings || []).find((item) => String(item?.key).toLowerCase() === 'quality');
    const options = Array.isArray(qualitySetting?.options) ? qualitySetting.options : [];
    const selected = options.find((item) => asSettingString(item?.value) === this.selectedQuality && Number.isFinite(qualityOptionScore(item)))
      || selectBestNonAtmosQuality(options);

    // Prefer the best declared non-Atmos option. If the addon has no custom
    // quality picker, request BitChord's highest standard tier (LOSSLESS).
    const requestedQuality = selected?.value ?? qualitySetting?.default ?? qualitySetting?.defaultValue ?? (options.length ? null : 'LOSSLESS');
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

  async search(query, limit = 8, { timeoutMs = 30000 } = {}) {
    const clean = sanitizeText(query, 180);
    if (!clean) throw new Error('Enter a song or artist to search for.');
    const params = new URLSearchParams(await this.defaultSettings({ timeoutMs }));
    params.set('q', clean);
    const result = await this.requestJson(this.endpointUrl('search', params), { timeoutMs });
    const tracks = Array.isArray(result.tracks) ? result.tracks : [];
    return tracks.map((track) => ({
      id: String(track.id || ''),
      videoId: String(track.videoId || track.youtubeId || track.video_id || ''),
      youtubeUrl: track.youtubeUrl || track.youtubeURL || null,
      title: sanitizeText(track.title || 'Unknown title', 180),
      artist: sanitizeText(track.artist || 'Unknown artist', 180),
      album: sanitizeText(track.album || track.albumName || '', 180),
      duration: Number.isFinite(Number(track.duration)) ? Number(track.duration) : null,
      artwork: track.artworkURL || track.albumArtworkURL || track.artwork || track.thumbnailUrl || track.thumbnail || null,
      isrc: sanitizeText(track.isrc || '', 32),
      appleUrl: track.appleUrl || track.appleMusicUrl || track.trackUrl || null,
      format: sanitizeText(track.format || '', 50),
      audioQuality: sanitizeText(track.audioQuality || '', 80),
      audioMode: sanitizeText(track.audioMode || '', 50),
      audioModes: Array.isArray(track.audioModes) ? track.audioModes : [],
      atmos: track.atmos === true || track.atmos === 1 || String(track.atmos).toLowerCase() === 'true',
      codec: sanitizeText(track.codec || '', 50),
      streamURL: track.streamURL || null,
    })).filter((track) => (track.id || track.streamURL) && !isDolbyAtmos(track)).slice(0, limit);
  }

  async stream(track, { timeoutMs = 30000 } = {}) {
    if (isDolbyAtmos(track)) throw new Error('This result is Dolby Atmos. The Discord bot only plays stereo audio.');
    if (track.streamURL) return { url: remoteHttpUrl(track.streamURL), details: null };
    if (!track.id) throw new Error('This search result has no addon track ID.');
    const params = new URLSearchParams(await this.defaultSettings({ timeoutMs }));
    const url = this.endpointUrl(`stream/${encodeURIComponent(track.id)}`, params);
    const result = await this.requestJson(url, { timeoutMs });
    if (result.error) throw new Error(sanitizeText(result.error, 220));
    if (isDolbyAtmos(result)) throw new Error('The addon returned a Dolby Atmos stream. A stereo rendition is required for Discord.');
    if (!result.url) throw new Error('The addon did not return a playable stream URL.');
    if (result.encrypted && result.encrypted !== false && result.encrypted !== 'none') throw new Error('The addon returned an encrypted stream that this bot cannot decode.');
    return { url: remoteHttpUrl(result.url), details: result };
  }
}


function normalizeTrackText(value) {
  return String(value || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().replace(/\s+/g, ' ');
}

function partyTitleMatches(candidateTitle, wantedTitle) {
  const candidate = normalizeTrackText(candidateTitle);
  const wanted = normalizeTrackText(wantedTitle);
  if (!candidate || !wanted) return false;
  if (candidate === wanted) return true;
  if (!candidate.startsWith(wanted + ' ')) return false;
  const suffix = candidate.slice(wanted.length).trim();
  // Accept credited features and common version labels, not unrelated titles.
  return /^(feat(?:uring)?|ft|with|remix|radio edit|single version|album version|remaster(?:ed)?)\b/.test(suffix);
}

function partyArtistMatches(candidateArtist, wantedArtist) {
  const candidate = normalizeTrackText(candidateArtist);
  const wanted = normalizeTrackText(wantedArtist);
  if (!wanted) return true;
  if (!candidate) return false;
  // Addons often append featured artists or group names to the main credit.
  return candidate === wanted || candidate.includes(wanted) || wanted.includes(candidate);
}

/** Ordered addon chain: primary + two optional fallback addons. */
export class AddonChain {
  constructor(manifestUrls = []) {
    this.clients = manifestUrls.filter(Boolean).map((url) => new AddonClient(url));
    if (!this.clients.length) throw new Error('At least one addon manifest URL is required.');
    this.lastUsedIndex = 0;
  }

  setQuality(value) { for (const client of this.clients) client.setQuality(value); }
  async qualityOptions() { return this.clients[0].qualityOptions(); }
  async manifest(options) { return this.clients[0].manifest(options); }

  async testAll({ query = '', timeoutMs = 7000 } = {}) {
    const cleanQuery = sanitizeText(query, 180) || 'Never Gonna Give You Up Rick Astley';
    return Promise.all(Array.from({ length: 3 }, async (_, index) => {
      const client = this.clients[index];
      if (!client) return { index: index + 1, status: 'not-configured', name: 'Not configured' };
      const startedAt = Date.now();
      let stage = 'manifest';
      let manifest = null;
      try {
        manifest = await client.manifest({ refresh: true, timeoutMs });
        stage = 'search';
        const tracks = await client.search(cleanQuery, 3, { timeoutMs });
        const identity = {
          index: index + 1,
          name: sanitizeText(manifest.name || manifest.id || `Addon ${index + 1}`, 70),
          version: sanitizeText(manifest.version || 'unknown', 32),
          elapsedMs: Date.now() - startedAt,
        };
        if (!tracks.length) {
          return {
            ...identity,
            status: 'reachable',
            stage,
            detail: 'Manifest and search endpoint responded, but no result matched the test query; stream was not tested.',
          };
        }
        stage = 'stream';
        const stream = await client.stream(tracks[0], { timeoutMs });
        let streamHost = 'stream URL returned';
        try { streamHost = new URL(stream.url).host; } catch { /* stream() validates the URL */ }
        return { ...identity, status: 'pass', stage, streamHost, detail: `Manifest, search, and stream resolution passed (${streamHost}).` };
      } catch (error) {
        return {
          index: index + 1,
          name: sanitizeText(manifest?.name || manifest?.id || `Addon ${index + 1}`, 70),
          version: sanitizeText(manifest?.version || 'unknown', 32),
          status: 'failed',
          stage,
          elapsedMs: Date.now() - startedAt,
          detail: sanitizeText(error?.message || error, 220),
        };
      }
    }));
  }

  async search(query, limit = 8) {
    const failures = [];
    for (let index = 0; index < this.clients.length; index++) {
      try {
        const tracks = await this.clients[index].search(query, limit);
        if (!tracks.length) { failures.push((index + 1) + ': no results'); continue; }
        this.lastUsedIndex = index;
        return tracks.map((track) => ({ ...track, _addonIndex: index }));
      } catch (error) {
        failures.push((index + 1) + ': ' + sanitizeText(error.message, 160));
        console.warn('[addon] Source ' + (index + 1) + ' search failed; trying the next configured source.');
      }
    }
    throw new Error('All ' + this.clients.length + ' configured addons failed to find "' + sanitizeText(query, 100) + '". ' + failures.join(' | '));
  }

  async findMatchingTrack(title, artist = '', { durationMs = null } = {}) {
    const cleanTitle = sanitizeText(title, 180);
    const cleanArtist = sanitizeText(artist, 180);
    if (!cleanTitle) throw new Error('The BitChord party track does not include a searchable title.');

    const combinedQuery = [cleanTitle, cleanArtist].filter(Boolean).join(' ');
    const queries = [
      { value: combinedQuery, label: 'title + artist' },
      ...(cleanArtist ? [{ value: cleanTitle, label: 'title only' }] : []),
    ];
    const attempts = [];

    for (let index = 0; index < this.clients.length; index++) {
      const client = this.clients[index];
      for (const query of queries) {
        let candidates;
        try {
          candidates = await client.search(query.value, 12);
        } catch (error) {
          attempts.push(`source ${index + 1} (${query.label}): ${sanitizeText(error.message, 140)}`);
          // 403/404/network failures apply to this source, not this search phrase.
          break;
        }

        const matches = candidates.filter((candidate) =>
          partyTitleMatches(candidate.title, cleanTitle) &&
          partyArtistMatches(candidate.artist, cleanArtist));
        if (!matches.length) {
          attempts.push(`source ${index + 1} (${query.label}): no title/artist match`);
          continue;
        }

        if (Number.isFinite(Number(durationMs)) && Number(durationMs) > 0) {
          const wantedSeconds = Number(durationMs) / 1000;
          matches.sort((a, b) =>
            Math.abs((Number(a.duration) || 0) - wantedSeconds) -
            Math.abs((Number(b.duration) || 0) - wantedSeconds));
        }
        this.lastUsedIndex = index;
        return { ...matches[0], _addonIndex: index };
      }
    }

    throw new Error(
      `No addon match was found for party track “${cleanTitle}${cleanArtist ? ` — ${cleanArtist}` : ''}”. ` +
      attempts.join(' | '),
    );
  }

  async stream(track) {
    const preferred = Number.isInteger(track?._addonIndex) ? track._addonIndex : this.lastUsedIndex;
    const attempts = [];
    const order = [preferred, ...this.clients.map((_, index) => index).filter((index) => index !== preferred)];
    for (const index of order) {
      const client = this.clients[index];
      try {
        if (index === preferred) {
          const stream = await client.stream(track);
          this.lastUsedIndex = index;
          return stream;
        }
        // Track IDs are provider-specific; re-search and verify title + artist.
        const query = (track.title || '') + ' ' + (track.artist || '');
        const candidates = await client.search(query.trim(), 8);
        const wantedTitle = normalizeTrackText(track.title);
        const wantedArtist = normalizeTrackText(track.artist);
        const match = candidates.find((candidate) =>
          normalizeTrackText(candidate.title) === wantedTitle &&
          normalizeTrackText(candidate.artist) === wantedArtist);
        if (!match) { attempts.push('source ' + (index + 1) + ': matching track not found'); continue; }
        const stream = await client.stream(match);
        this.lastUsedIndex = index;
        console.info('[addon] Playback recovered with fallback source ' + (index + 1) + '.');
        return stream;
      } catch (error) {
        attempts.push('source ' + (index + 1) + ': ' + sanitizeText(error.message, 160));
        console.warn('[addon] Source ' + (index + 1) + ' stream failed; trying the next configured source.');
      }
    }
    throw new Error('Playback failed on all ' + this.clients.length + ' configured addons. ' + attempts.join(' | '));
  }
}
