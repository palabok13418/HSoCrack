import { spawn } from 'node:child_process';
import {
  ActivityType,
  ActionRowBuilder,
  AttachmentBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
} from 'discord.js';
import ffmpegStatic from 'ffmpeg-static';

const MAX_MOTION_SOURCE_BYTES = 6 * 1024 * 1024;
const MAX_MOTION_GIF_BYTES = 6 * 1024 * 1024;
const MOTION_TIMEOUT_MS = 18000;

function clean(value, max = 512) {
  return String(value ?? '').trim().slice(0, max);
}

function safeHttpUrl(value) {
  try {
    const url = new URL(String(value || '').trim());
    return ['http:', 'https:'].includes(url.protocol) ? url.toString() : '';
  } catch {
    return '';
  }
}

function escapeMarkdown(value) {
  return String(value || '').replace(/([*_~|>])/g, '\\$1');
}

function relationId(song, relationName) {
  const relation = song?.relationships?.[relationName]?.data;
  const first = Array.isArray(relation) ? relation[0] : relation;
  return clean(first?.id, 64);
}

function resourceUrlIn(value, id, expectedType, depth = 0, seen = new Set()) {
  if (!value || typeof value !== 'object' || depth > 12 || seen.has(value)) return '';
  seen.add(value);
  if (String(value.id || '') === String(id) &&
      (!value.type || String(value.type).toLowerCase().includes(expectedType)) &&
      value.attributes?.url) {
    return safeHttpUrl(value.attributes.url);
  }
  if (Array.isArray(value)) {
    for (const item of value) {
      const found = resourceUrlIn(item, id, expectedType, depth + 1, seen);
      if (found) return found;
    }
    return '';
  }
  for (const child of Object.values(value)) {
    const found = resourceUrlIn(child, id, expectedType, depth + 1, seen);
    if (found) return found;
  }
  return '';
}

export function extractAppleTrackId(value) {
  const raw = clean(value, 2048);
  if (/^\d+$/.test(raw)) return raw;
  try {
    const url = new URL(raw);
    const queryId = url.searchParams.get('i');
    if (queryId && /^\d+$/.test(queryId)) return queryId;
    const songMatch = url.pathname.match(/\/song\/[^/]+\/(\d+)(?:\/|$)/i);
    return songMatch?.[1] || '';
  } catch {
    return '';
  }
}

export function buildSongLinkUrl(trackId, appleUrl = '') {
  const id = extractAppleTrackId(trackId) || extractAppleTrackId(appleUrl);
  if (id) return 'https://song.link/i/' + encodeURIComponent(id);
  const url = safeHttpUrl(appleUrl);
  return url ? 'https://song.link/' + url : 'https://song.link/';
}

export function buildBitChordPlayUrl(track = {}) {
  const title = clean(track.title, 180);
  const artist = clean(track.artist, 180);
  const candidate = clean(track.videoId || track.youtubeId || track.video_id, 64);
  if (/^[A-Za-z0-9_-]{11}$/.test(candidate)) {
    return 'https://music.youtube.com/watch?v=' + candidate;
  }

  for (const candidateUrl of [track.youtubeUrl, track.youtubeURL, track.watchUrl]) {
    const raw = safeHttpUrl(candidateUrl);
    if (!raw) continue;
    try {
      const url = new URL(raw);
      const host = url.hostname.toLowerCase().replace(/^www\./, '');
      const id = host === 'youtu.be'
        ? url.pathname.split('/').filter(Boolean)[0]
        : ['youtube.com', 'music.youtube.com', 'm.youtube.com'].includes(host)
          ? url.searchParams.get('v')
          : '';
      if (id && /^[A-Za-z0-9_-]{11}$/.test(id)) {
        return 'https://music.youtube.com/watch?v=' + id;
      }
    } catch { /* Try the next supported source URL. */ }
  }

  // BitChord's link parser recognizes this route and opens the matching in-app search.
  return 'https://music.youtube.com/search?q=' + encodeURIComponent([title, artist].filter(Boolean).join(' '));
}

export function buildMusCoverUrl(baseUrl, track = {}) {
  const base = safeHttpUrl(baseUrl);
  if (!base) return '';
  const url = new URL('/api/cover', base);
  url.searchParams.set('title', clean(track.title, 180));
  if (track.artist) url.searchParams.set('artist', clean(track.artist, 180));
  return url.toString();
}

export function resolveAppleCatalogLinks(track = {}, songAssets = {}, songMetadata = {}) {
  const apple = songAssets?.assets?.appleMusic || {};
  const song = songMetadata?.song || {};
  const attributes = song.attributes || {};
  const appleUrl = safeHttpUrl(apple.appleUrl) ||
    safeHttpUrl(track.appleUrl || track.appleMusicUrl || track.trackUrl) ||
    safeHttpUrl(attributes.url) ||
    'https://music.apple.com/us/search?term=' + encodeURIComponent([track.title, track.artist].filter(Boolean).join(' '));
  const trackId = extractAppleTrackId(apple.trackId) ||
    extractAppleTrackId(song.id) ||
    extractAppleTrackId(appleUrl);
  const albumId = clean(apple.albumId || relationId(song, 'albums'), 64);
  const artistId = relationId(song, 'artists');
  const artistResourceUrl = artistId
    ? resourceUrlIn(songMetadata?.resources, artistId, 'artist') ||
      resourceUrlIn(songMetadata?.data, artistId, 'artist')
    : '';
  const albumResourceUrl = albumId
    ? resourceUrlIn(songMetadata?.resources, albumId, 'album') ||
      resourceUrlIn(songMetadata?.data, albumId, 'album')
    : '';

  let albumFromSongUrl = '';
  try {
    const parsed = new URL(appleUrl);
    if (/\/album\//i.test(parsed.pathname)) {
      parsed.search = '';
      parsed.hash = '';
      albumFromSongUrl = parsed.toString();
    }
  } catch { /* The search fallback below remains valid. */ }

  const artistName = clean(attributes.artistName || track.artist || 'Unknown artist', 180);
  const albumName = clean(attributes.albumName || track.album || '', 180);
  const artistUrl = artistResourceUrl ||
    'https://music.apple.com/us/search?term=' + encodeURIComponent(artistName);
  const albumUrl = albumResourceUrl || albumFromSongUrl ||
    (albumName
      ? 'https://music.apple.com/us/search?term=' + encodeURIComponent([albumName, artistName].filter(Boolean).join(' '))
      : '');

  return { songUrl: appleUrl, artistUrl, artistName, albumUrl, albumName, trackId, albumId };
}

async function readBoundedBody(response, maximumBytes) {
  const declared = Number(response.headers.get('content-length') || 0);
  if (declared > maximumBytes) throw new Error('Animated artwork source exceeds the size limit.');
  if (!response.body) throw new Error('Animated artwork response has no body.');
  const chunks = [];
  let total = 0;
  for await (const chunk of response.body) {
    const buffer = Buffer.from(chunk);
    total += buffer.length;
    if (total > maximumBytes) {
      try { await response.body.cancel(); } catch {}
      throw new Error('Animated artwork source exceeds the size limit.');
    }
    chunks.push(buffer);
  }
  return Buffer.concat(chunks, total);
}

function transcodeMotionToGif(input, executable) {
  return new Promise((resolve, reject) => {
    const args = [
      '-hide_banner', '-loglevel', 'error',
      '-i', 'pipe:0', '-t', '3', '-an',
      '-vf', 'fps=8,scale=240:-1:flags=lanczos',
      '-loop', '0', '-f', 'gif', 'pipe:1',
    ];
    const child = spawn(executable, args, { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });
    const output = [];
    let outputBytes = 0;
    let stderr = '';
    let settled = false;
    let tooLarge = false;
    const timer = setTimeout(() => child.kill('SIGKILL'), 15000);
    const finish = (error, buffer) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (error) reject(error);
      else resolve(buffer);
    };
    child.stdout.on('data', (chunk) => {
      outputBytes += chunk.length;
      if (outputBytes > MAX_MOTION_GIF_BYTES) {
        tooLarge = true;
        child.kill('SIGKILL');
        return;
      }
      output.push(chunk);
    });
    child.stderr.on('data', (chunk) => {
      stderr = (stderr + chunk.toString()).slice(-1800);
    });
    child.on('error', (error) => finish(error));
    child.on('close', (code, signal) => {
      if (tooLarge) return finish(new Error('Animated GIF exceeds the Discord upload limit.'));
      if (code !== 0) return finish(new Error('FFmpeg motion-art conversion failed (' + (signal || code) + '): ' + stderr.trim()));
      const gif = Buffer.concat(output, outputBytes);
      if (gif.length < 20 || gif.toString('ascii', 0, 3) !== 'GIF') {
        return finish(new Error('FFmpeg did not return a valid GIF.'));
      }
      return finish(null, gif);
    });
    child.stdin.on('error', () => {});
    child.stdin.end(input);
  });
}

export class RichPresenceService {
  constructor({ client, config, store, audio }) {
    this.client = client;
    this.config = config;
    this.store = store;
    this.audio = audio;
    this.panelMessage = null;
    this.panelKey = null;
    this.renderGeneration = 0;
    this.renderQueue = Promise.resolve();
  }

  apiUrl(pathname) {
    const base = safeHttpUrl(this.config.musApiBaseUrl);
    if (!base) throw new Error('MUS_API_BASE_URL must be an HTTP(S) URL.');
    return new URL(pathname, base).toString();
  }

  updateActivity(track) {
    if (!this.client.user) return;
    const paused = this.audio?.player?.state?.status === 'paused';
    const activities = track ? [{
      name: clean(track.title || 'Unknown track', 128),
      type: ActivityType.Listening,
      state: clean((paused ? 'Paused · ' : '') + (track.artist || 'Unknown artist'), 128),
    }] : [];
    const result = this.client.user.setPresence({ status: 'online', activities });
    Promise.resolve(result).catch((error) => {
      console.warn('[presence] Could not update bot activity: ' + error.message);
    });
  }

  sync() {
    const track = this.store.state.current || null;
    this.updateActivity(track);

    if (!this.config.nowPlayingChannelId) return Promise.resolve();
    const key = track
      ? [track.id || '', track.title || '', track.artist || ''].join('|')
      : 'idle';
    if (key === this.panelKey) return this.renderQueue;
    this.panelKey = key;
    const generation = ++this.renderGeneration;
    this.renderQueue = this.renderQueue
      .then(() => this.renderPanel(track, generation))
      .catch((error) => {
        console.warn('[presence] Now-playing card update failed: ' + error.message);
      });
    return this.renderQueue;
  }

  async fetchJson(url, options = {}) {
    const { timeoutMs = 18000, ...fetchOptions } = options;
    const response = await fetch(url, {
      ...fetchOptions,
      headers: {
        accept: 'application/json',
        'user-agent': 'BitChord-Discord-Bot/1.0',
        ...(fetchOptions.headers || {}),
      },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) throw new Error('Mus-API returned HTTP ' + response.status + '.');
    return response.json();
  }

  async resolveArtworkAndLinks(track) {
    let songAssets = {};
    try {
      songAssets = await this.fetchJson(this.apiUrl('/api/song-assets'), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          metadata: {
            title: clean(track.title, 180),
            artist: clean(track.artist, 180),
            album: clean(track.album, 180),
            durationMs: Math.max(0, Math.round((Number(track.duration) || 0) * 1000)),
          },
        }),
      });
    } catch (error) {
      console.warn('[presence] Mus-API metadata lookup failed: ' + error.message);
    }

    const apple = songAssets?.assets?.appleMusic || {};
    const trackId = extractAppleTrackId(apple.trackId) || extractAppleTrackId(apple.appleUrl);
    let songMetadata = {};
    if (trackId) {
      try {
        const metadataUrl = new URL(this.apiUrl('/api/apple/song-metadata'));
        metadataUrl.searchParams.set('id', trackId);
        songMetadata = await this.fetchJson(metadataUrl.toString());
      } catch (error) {
        console.warn('[presence] Apple catalog relationship lookup failed: ' + error.message);
      }
    }

    const links = resolveAppleCatalogLinks(track, songAssets, songMetadata);
    const directCover = safeHttpUrl(songAssets?.assets?.hiResAlbumCoverUrl);
    const coverUrl = directCover || buildMusCoverUrl(this.config.musApiBaseUrl, track);
    return { links, coverUrl };
  }

  async fetchAnimatedGif(track) {
    const url = new URL(this.apiUrl('/api/apple/animated-media'));
    url.searchParams.set('title', clean(track.title, 180));
    url.searchParams.set('artist', clean(track.artist, 180));
    if (track.album) url.searchParams.set('album', clean(track.album, 180));
    url.searchParams.set('mode', 'low');

    const response = await fetch(url, {
      headers: { accept: 'video/mp4,video/*;q=0.9,*/*;q=0.1' },
      signal: AbortSignal.timeout(MOTION_TIMEOUT_MS),
    });
    if (!response.ok) return null;
    const contentType = String(response.headers.get('content-type') || '').toLowerCase();
    if (!contentType.startsWith('video/') && !contentType.includes('octet-stream')) return null;

    const source = await readBoundedBody(response, MAX_MOTION_SOURCE_BYTES);
    const executable = this.config.ffmpegPath || ffmpegStatic || 'ffmpeg';
    return transcodeMotionToGif(source, executable);
  }

  async getChannel() {
    const channel = await this.client.channels.fetch(this.config.nowPlayingChannelId);
    if (!channel?.isTextBased?.() || typeof channel.send !== 'function') {
      throw new Error('DISCORD_NOW_PLAYING_CHANNEL_ID must point to a text-based channel.');
    }
    if (channel.guildId && channel.guildId !== this.config.guildId()) {
      throw new Error('The now-playing channel must be inside DISCORD_GUILD_ID.');
    }
    return channel;
  }

  async getMessage(channel) {
    if (this.panelMessage?.channelId === channel.id) return this.panelMessage;
    const messageId = this.store.state.nowPlayingMessageId;
    if (messageId) {
      const saved = await channel.messages.fetch(messageId).catch(() => null);
      if (saved) {
        this.panelMessage = saved;
        return saved;
      }
    }
    return null;
  }

  buildIdlePayload() {
    const embed = new EmbedBuilder()
      .setColor(0xfd3f57)
      .setAuthor({ name: 'BitChord · Now Playing' })
      .setDescription('Nothing is playing right now.');
    return { embeds: [embed], components: [], files: [], attachments: [] };
  }

  buildTrackPayload(track, links, coverUrl, animatedGif) {
    const title = clean(track.title || 'Unknown title', 256);
    const artist = clean(links.artistName || track.artist || 'Unknown artist', 180);
    const album = clean(links.albumName || track.album, 180);
    const description =
      '**Artist:** [' + escapeMarkdown(artist) + '](' + links.artistUrl + ')' +
      (album && links.albumUrl
        ? '\n**EP / Album:** [' + escapeMarkdown(album) + '](' + links.albumUrl + ')'
        : '');
    const embed = new EmbedBuilder()
      .setColor(0xfd3f57)
      .setAuthor({ name: 'BitChord · Now Playing' })
      .setTitle(title)
      .setURL(links.songUrl)
      .setDescription(description);
    if (coverUrl) embed.setImage(coverUrl);
    if (animatedGif?.length) embed.setThumbnail('attachment://motion-cover.gif');
    if (track.duration) {
      const seconds = Math.max(0, Math.floor(Number(track.duration)));
      embed.setFooter({ text: 'BitChord · ' + Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0') });
    } else {
      embed.setFooter({ text: 'BitChord · Playing in the voice channel' });
    }

    const playUrl = buildBitChordPlayUrl(track);
    const songLink = buildSongLinkUrl(links.trackId, links.songUrl);
    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setLabel('Play in BitChord').setStyle(ButtonStyle.Link).setURL(playUrl),
      new ButtonBuilder().setLabel('song.link').setStyle(ButtonStyle.Link).setURL(songLink),
    );
    const files = animatedGif?.length
      ? [new AttachmentBuilder(animatedGif, { name: 'motion-cover.gif' })]
      : [];
    return { embeds: [embed], components: [row], files, attachments: [] };
  }

  async renderPanel(track, generation) {
    const channel = await this.getChannel();
    let payload = this.buildIdlePayload();
    if (track) {
      const fallback = {
        links: resolveAppleCatalogLinks(track),
        coverUrl: buildMusCoverUrl(this.config.musApiBaseUrl, track),
      };
      let artwork = fallback;
      let animatedGif = null;
      const [resolvedArtwork, resolvedGif] = await Promise.all([
        this.resolveArtworkAndLinks(track).catch((error) => {
          console.warn('[presence] Artwork lookup failed: ' + error.message);
          return fallback;
        }),
        this.fetchAnimatedGif(track).catch((error) => {
          console.info('[presence] No animated cover for ' + clean(track.title, 100) + ': ' + error.message);
          return null;
        }),
      ]);
      artwork = resolvedArtwork;
      animatedGif = resolvedGif;
      if (generation !== this.renderGeneration) return;
      payload = this.buildTrackPayload(track, artwork.links, artwork.coverUrl, animatedGif);
    }
    if (generation !== this.renderGeneration) return;

    const message = await this.getMessage(channel);
    if (message) {
      try {
        this.panelMessage = await message.edit(payload);
      } catch {
        this.panelMessage = null;
      }
    }
    if (!this.panelMessage) {
      this.panelMessage = await channel.send(payload);
      await this.store.update((state) => { state.nowPlayingMessageId = this.panelMessage.id; });
    }
  }
}

export { transcodeMotionToGif };
