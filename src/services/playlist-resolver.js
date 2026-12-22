import { createRequire } from 'node:module';
import { sanitizeText } from '../utils.js';

const require = createRequire(import.meta.url);
const TIDAL_API_URL = 'https://gqlapi.tidal.com/';
const PLAYLIST_IMPORT_TIMEOUT_MS = 20000;

function asHttpsUrl(raw) {
  let url;
  try {
    url = new URL(String(raw || '').trim());
  } catch {
    throw new Error('Paste a valid public playlist URL.');
  }
  if (url.protocol !== 'https:' || url.username || url.password) {
    throw new Error('Playlist links must use a public HTTPS URL.');
  }
  return url;
}

function normalizeTrack({ title, artist, durationSeconds = null, sourceId = null }) {
  const cleanTitle = sanitizeText(title || '', 180);
  const cleanArtist = sanitizeText(artist || 'Unknown artist', 180);
  const duration = Number(durationSeconds);
  if (!cleanTitle) return null;
  return {
    title: cleanTitle,
    artist: cleanArtist,
    durationSeconds: Number.isFinite(duration) && duration > 0 ? duration : null,
    sourceId: sourceId ? String(sourceId) : null,
  };
}

function applePlaylistId(pathname) {
  const segments = pathname.split('/').filter(Boolean);
  const index = segments.findIndex((segment) => /^pl\./i.test(segment));
  return index >= 0 ? segments[index] : '';
}

function firstAppleLinkTitle(links) {
  return Array.isArray(links) ? sanitizeText(links.find((link) => link?.title)?.title || '', 180) : '';
}

function applePlaylistSections(payload) {
  const sections = [];
  const pending = [payload];
  const seen = new Set();
  let visited = 0;
  while (pending.length && visited < 20000) {
    const value = pending.pop();
    if (!value || typeof value !== 'object' || seen.has(value)) continue;
    seen.add(value);
    visited++;
    if (Array.isArray(value.sections)) sections.push(...value.sections.filter((section) =>
      section && typeof section === 'object'));
    if (Array.isArray(value)) {
      for (const item of value) pending.push(item);
    } else {
      for (const [key, child] of Object.entries(value)) {
        if (key !== 'sections' && child && typeof child === 'object') pending.push(child);
      }
    }
  }
  return sections;
}

function applePageTitle(html) {
  const tags = String(html || '').match(/<meta\b[^>]*>/gi) || [];
  for (const tag of tags) {
    if (!/\bproperty\s*=\s*(['"])og:title\1/i.test(tag)) continue;
    const content = tag.match(/\bcontent\s*=\s*(['"])(.*?)\1/i)?.[2];
    if (content) {
      return sanitizeText(content.replace(/\s+-\s+Apple Music\s*$/i, ''), 180);
    }
  }
  return '';
}

export function parseAppleMusicPlaylistPage(html) {
  const source = String(html || '');
  const scripts = [...source.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)];
  const serialized = scripts.find((match) =>
    /\bid\s*=\s*(['"])serialized-server-data\1/i.test(match[1]));
  if (!serialized) {
    throw new Error('Apple Music’s public page did not include its playlist data. The playlist may be private, unavailable in this storefront, or Apple may have changed the page format.');
  }

  let payload;
  try {
    payload = JSON.parse(serialized[2].trim());
  } catch {
    throw new Error('Apple Music’s public playlist data could not be decoded. Try the playlist’s Share link again.');
  }

  const sections = applePlaylistSections(payload);
  let title = '';
  const tracks = [];
  for (const section of sections) {
    const items = Array.isArray(section.items) ? section.items : [];
    if (section.itemKind === 'containerDetailHeaderLockup' && !title) {
      title = sanitizeText(items[0]?.title || section.title || '', 180);
      continue;
    }
    if (section.itemKind !== 'trackLockup') continue;

    for (const item of items) {
      const trackTitle = item?.title;
      if (!trackTitle) continue;
      const duration = Number(item.duration ?? item.durationInMillis);
      const identifiers = item.contentDescriptor?.identifiers || item.identifiers || {};
      const track = normalizeTrack({
        title: trackTitle,
        artist: item.artistName || firstAppleLinkTitle(item.subtitleLinks),
        durationSeconds: Number.isFinite(duration) && duration > 1000 ? duration / 1000 : duration,
        sourceId: identifiers.storeAdamID || item.id || null,
      });
      if (track) tracks.push(track);
    }
  }

  if (!tracks.length) {
    throw new Error('Apple Music’s public page loaded, but it did not expose any playlist tracks. Make sure the playlist is public/shareable and try its Share link.');
  }
  return {
    title: title || applePageTitle(source) || 'Apple Music playlist',
    tracks,
  };
}

export function identifyPlaylistProvider(rawUrl) {
  const url = asHttpsUrl(rawUrl);
  const host = url.hostname.toLowerCase();
  const segments = url.pathname.split('/').filter(Boolean);

  const spotifyPlaylistIndex = segments.indexOf('playlist');
  const spotifyPrefix = segments.slice(0, spotifyPlaylistIndex);
  const validSpotifyPrefix = spotifyPlaylistIndex >= 0 && (
    spotifyPrefix.length === 0 ||
    (spotifyPrefix.length === 1 && /^intl-[a-z]{2}$/i.test(spotifyPrefix[0])) ||
    (spotifyPrefix.length === 2 && spotifyPrefix[0] === 'user')
  );
  if (host === 'open.spotify.com' && validSpotifyPrefix &&
      /^[A-Za-z0-9]+$/.test(segments[spotifyPlaylistIndex + 1] || '')) {
    return { provider: 'Spotify', url: url.toString(), id: segments[spotifyPlaylistIndex + 1] };
  }
  if (host === 'spotify.link') {
    return { provider: 'Spotify', url: url.toString(), shortLink: true };
  }

  if (['music.apple.com', 'classical.music.apple.com'].includes(host)) {
    const id = applePlaylistId(url.pathname);
    if (id) {
      const storefront = /^[a-z]{2}$/i.test(segments[0] || '') ? segments[0].toLowerCase() : 'us';
      return { provider: 'Apple Music', url: url.toString(), id, storefront };
    }
  }

  if (['tidal.com', 'www.tidal.com', 'listen.tidal.com'].includes(host)) {
    const playlistIndex = segments.indexOf('playlist');
    const id = playlistIndex >= 0 ? segments[playlistIndex + 1] : '';
    if (id && /^[A-Za-z0-9-]+$/.test(id)) {
      return { provider: 'Tidal', url: url.toString(), id };
    }
  }

  if (['youtube.com', 'www.youtube.com', 'music.youtube.com', 'm.youtube.com'].includes(host)) {
    const id = url.searchParams.get('list') || '';
    if ((segments[0] === 'playlist' || segments[0] === 'watch') && /^[A-Za-z0-9_-]{8,}$/.test(id)) {
      return { provider: 'YouTube Music', url: url.toString(), id };
    }
  }

  throw new Error('Unsupported playlist link. Use a Spotify, Apple Music, YouTube Music, or Tidal playlist URL.');
}

export function shufflePlaylistTail(tracks, random = Math.random) {
  const shuffled = [...tracks];
  for (let index = shuffled.length - 1; index > 0; index--) {
    const sample = Number(random());
    const bounded = Number.isFinite(sample) ? Math.max(0, Math.min(0.999999999, sample)) : 0;
    const swap = Math.floor(bounded * (index + 1));
    [shuffled[index], shuffled[swap]] = [shuffled[swap], shuffled[index]];
  }
  return shuffled;
}

async function readJsonResponse(response, label) {
  const body = await response.text();
  let payload;
  try {
    payload = body ? JSON.parse(body) : {};
  } catch {
    throw new Error(label + ' returned an unreadable response.');
  }
  if (!response.ok) {
    const detail = payload?.errors?.[0]?.detail || payload?.errors?.[0]?.title ||
      payload?.error?.message || payload?.message;
    throw new Error(label + ' request failed (HTTP ' + response.status + ')' +
      (detail ? ': ' + sanitizeText(detail, 180) : '.') );
  }
  return payload;
}

export class PlaylistResolver {
  constructor({
    fetchImpl = globalThis.fetch,
    spotifyClientFactory = null,
    youtubeClientFactory = null,
  } = {}) {
    if (typeof fetchImpl !== 'function') throw new Error('Playlist imports require a working fetch implementation.');
    this.fetch = fetchImpl;
    this.spotifyClientFactory = spotifyClientFactory || ((fetchAgent) => {
      let factory;
      try {
        factory = require('spotify-url-info');
      } catch {
        throw new Error('Spotify playlist support is missing its spotify-url-info dependency. Reinstall the bot dependencies.');
      }
      return factory(fetchAgent);
    });
    this.youtubeClientFactory = youtubeClientFactory || (async () => {
      let module;
      try {
        module = await import('youtubei.js');
      } catch {
        throw new Error('YouTube Music playlist support is missing its youtubei.js dependency. Reinstall the bot dependencies.');
      }
      return module.Innertube.create();
    });
    this.spotifyClient = null;
    this.youtubeClient = null;
  }

  async resolve(rawUrl, { limit = 101 } = {}) {
    const request = identifyPlaylistProvider(rawUrl);
    const safeLimit = Math.max(1, Math.min(501, Math.trunc(Number(limit) || 101)));
    switch (request.provider) {
      case 'Spotify':
        return this.resolveSpotify(request, safeLimit);
      case 'Apple Music':
        return this.resolveAppleMusic(request, safeLimit);
      case 'YouTube Music':
        return this.resolveYouTubeMusic(request, safeLimit);
      case 'Tidal':
        return this.resolveTidal(request, safeLimit);
      default:
        throw new Error('This playlist provider is not supported.');
    }
  }

  async resolveSpotify(request, limit) {
    let playlistUrl = request.url;
    if (request.shortLink) {
      const redirect = await this.fetch(playlistUrl, {
        method: 'GET',
        headers: { range: 'bytes=0-0' },
        redirect: 'follow',
        signal: AbortSignal.timeout(PLAYLIST_IMPORT_TIMEOUT_MS),
      });
      playlistUrl = redirect.url || '';
      await Promise.resolve(redirect.body?.cancel?.()).catch(() => {});
      const resolved = identifyPlaylistProvider(playlistUrl);
      if (resolved.provider !== 'Spotify' || resolved.shortLink) {
        throw new Error('That Spotify short link did not resolve to a public Spotify playlist.');
      }
    }

    this.spotifyClient ||= this.spotifyClientFactory(this.fetch);
    let details;
    try {
      details = await this.spotifyClient.getDetails(playlistUrl, {
        signal: AbortSignal.timeout(PLAYLIST_IMPORT_TIMEOUT_MS),
      });
    } catch (error) {
      throw new Error('Could not read that Spotify playlist. Make sure it is public and try again. ' +
        sanitizeText(error?.message || error, 160));
    }
    const sourceTracks = Array.isArray(details?.tracks) ? details.tracks : [];
    const tracks = sourceTracks.map((track) => normalizeTrack({
      title: track.name || track.title,
      artist: track.artist || track.artists?.map?.((artist) => artist.name).filter(Boolean).join(', '),
      durationSeconds: Number(track.duration) > 1000 ? Number(track.duration) / 1000 : track.duration,
      sourceId: track.uri,
    })).filter(Boolean).slice(0, limit);
    if (!tracks.length) throw new Error('That Spotify playlist did not return any playable track metadata.');
    return {
      provider: 'Spotify',
      title: sanitizeText(details?.preview?.title || 'Spotify playlist', 180),
      tracks,
      totalCount: null,
      truncated: sourceTracks.length >= 100 || sourceTracks.length > tracks.length,
    };
  }

  async resolveAppleMusic(request, limit) {
    const response = await this.fetch(request.url, {
      redirect: 'follow',
      headers: {
        accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'accept-language': 'en-US,en;q=0.9',
        'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      },
      signal: AbortSignal.timeout(PLAYLIST_IMPORT_TIMEOUT_MS),
    });
    if (!response.ok) {
      throw new Error('Apple Music public playlist page request failed (HTTP ' + response.status + '). The playlist may be private, deleted, or unavailable in this storefront.');
    }

    const finalUrl = new URL(response.url || request.url);
    if (!['music.apple.com', 'classical.music.apple.com'].includes(finalUrl.hostname.toLowerCase())) {
      throw new Error('Apple Music redirected the playlist link to an unexpected website; the import was stopped.');
    }

    const page = parseAppleMusicPlaylistPage(await response.text());
    const tracks = page.tracks.slice(0, limit);
    return {
      provider: 'Apple Music',
      title: page.title,
      tracks,
      totalCount: page.tracks.length,
      truncated: page.tracks.length > tracks.length,
    };
  }

  async resolveTidal(request, limit) {
    const query = `query ($playlistId: String!, $countryCode: String!) {
      playlist(uuid: $playlistId) {
        title
        numberOfTracks
        tracks(countryCode: $countryCode) {
          id
          title
          duration
          artists { name }
        }
      }
    }`;
    const response = await this.fetch(TIDAL_API_URL, {
      method: 'POST',
      headers: { accept: 'application/json', 'content-type': 'application/json' },
      body: JSON.stringify({
        query,
        variables: { playlistId: request.id, countryCode: 'US' },
      }),
      signal: AbortSignal.timeout(PLAYLIST_IMPORT_TIMEOUT_MS),
    });
    const payload = await readJsonResponse(response, 'Tidal');
    if (Array.isArray(payload.errors) && payload.errors.length) {
      throw new Error('Tidal could not read that playlist: ' + sanitizeText(payload.errors[0]?.message || 'unknown GraphQL error', 180));
    }
    const playlist = payload?.data?.playlist;
    if (!playlist) throw new Error('Tidal could not find that public playlist.');
    const sourceTracks = Array.isArray(playlist.tracks) ? playlist.tracks : [];
    const tracks = sourceTracks.map((track) => normalizeTrack({
      title: track.title,
      artist: track.artists?.map?.((artist) => artist.name).filter(Boolean).join(', '),
      durationSeconds: track.duration,
      sourceId: track.id,
    })).filter(Boolean).slice(0, limit);
    if (!tracks.length) throw new Error('That Tidal playlist did not return any tracks.');
    const totalCount = Number(playlist.numberOfTracks) || null;
    return {
      provider: 'Tidal',
      title: sanitizeText(playlist.title || 'Tidal playlist', 180),
      tracks,
      totalCount,
      truncated: sourceTracks.length > tracks.length || (totalCount != null && totalCount > tracks.length),
    };
  }

  async resolveYouTubeMusic(request, limit) {
    this.youtubeClient ||= await this.youtubeClientFactory();
    let page;
    try {
      page = await this.youtubeClient.music.getPlaylist(request.id);
    } catch (error) {
      throw new Error('Could not read that YouTube Music playlist. It must be public or unlisted. ' +
        sanitizeText(error?.message || error, 160));
    }
    const tracks = [];
    let title = 'YouTube Music playlist';
    let pagesRead = 0;
    let hasContinuation = false;

    while (page && tracks.length < limit && pagesRead < 100) {
      pagesRead++;
      title = sanitizeText(page.header?.title?.toString?.() || title, 180);
      for (const item of Array.from(page.items || [])) {
        if (!['song', 'video', 'non_music_track'].includes(item?.item_type)) continue;
        const artist = item.artists?.map?.((entry) => entry.name).filter(Boolean).join(', ') ||
          item.authors?.map?.((entry) => entry.name).filter(Boolean).join(', ') || '';
        const track = normalizeTrack({
          title: item.title,
          artist,
          durationSeconds: item.duration?.seconds,
          sourceId: item.id,
        });
        if (track) tracks.push(track);
        if (tracks.length >= limit) break;
      }
      hasContinuation = Boolean(page.has_continuation);
      if (!hasContinuation || tracks.length >= limit) break;
      try {
        page = await page.getContinuation();
      } catch (error) {
        throw new Error('YouTube Music stopped while loading the next playlist page: ' +
          sanitizeText(error?.message || error, 160));
      }
    }

    if (!tracks.length) throw new Error('That YouTube Music playlist did not return any songs.');
    const totalCount = Number(page?.header?.item_count) || null;
    return {
      provider: 'YouTube Music',
      title,
      tracks: tracks.slice(0, limit),
      totalCount,
      truncated: hasContinuation && tracks.length >= limit || pagesRead >= 100,
    };
  }
}
