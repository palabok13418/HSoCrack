// SPDX-License-Identifier: GPL-3.0-only; read-only state adapter for the HSoCrack Discord Activity.
import fs from 'node:fs';
import path from 'node:path';

function firstText(...values) {
  for (const value of values) {
    if (typeof value === 'string' && value.trim()) return value.trim();
    if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  }
  return '';
}

function artistText(track) {
  const value = track?.artist ?? track?.artists ?? track?.artistName;
  if (Array.isArray(value)) {
    return value.map((item) => typeof item === 'string' ? item : item?.name || '')
      .filter(Boolean).join(', ');
  }
  if (value && typeof value === 'object') return firstText(value.name, value.title);
  return firstText(value);
}

function albumText(track) {
  const value = track?.album ?? track?.albumName ?? track?.collectionName;
  return value && typeof value === 'object'
    ? firstText(value.name, value.title)
    : firstText(value);
}

function durationMilliseconds(track) {
  const direct = Number(track?.durationMs ?? track?.durationMillis ?? track?.durationInMillis);
  if (Number.isFinite(direct) && direct > 0) return Math.round(direct);
  const duration = Number(track?.duration);
  if (!Number.isFinite(duration) || duration <= 0) return 0;
  return Math.round(duration > 10_000 ? duration : duration * 1000);
}

function trackArtwork(track) {
  const candidates = [
    track?.artworkUrl,
    track?.coverUrl,
    track?.thumbnail,
    track?.image,
    track?.artwork?.url,
    track?.thumbnails?.[0]?.url,
    track?.thumbnailUrl,
  ];
  for (const value of candidates) {
    if (typeof value === 'string' && /^https:\/\//i.test(value)) return value;
  }
  return '';
}

export function noActivityPlayback(now = Date.now(), sourceStatus = 'idle') {
  return {
    sourceStatus,
    ok: true,
    playing: false,
    status: 'idle',
    serverTime: now,
    track: null,
    positionMs: 0,
    durationMs: 0,
    paused: false,
  };
}

export function buildActivityPlayback(state, now = Date.now()) {
  const current = state?.current;
  if (!current || typeof current !== 'object') return noActivityPlayback(now, 'idle');

  const title = firstText(current.title, current.name, current.trackName);
  const artist = artistText(current);
  const id = firstText(current.id, current.videoId, current.trackId, current.uri) ||
    [title, artist].filter(Boolean).join('|');
  if (!id || (!title && !artist)) return noActivityPlayback(now, 'track_metadata_unavailable');

  const durationMs = durationMilliseconds(current);
  const pausedAt = Number(state.currentPausedAt) || 0;
  const startedAt = Number(state.currentStartedAt) || 0;
  const checkpoint = Math.max(0, Number(state.currentPositionMs) || 0);
  let positionMs = pausedAt > 0
    ? checkpoint
    : startedAt > 0
      ? Math.max(0, now - startedAt)
      : checkpoint;

  if (durationMs > 0) positionMs = Math.min(positionMs, durationMs);

  return {
    sourceStatus: 'playing',
    ok: true,
    playing: true,
    status: pausedAt > 0 ? 'paused' : startedAt > 0 ? 'playing' : 'loading',
    serverTime: now,
    paused: pausedAt > 0,
    positionMs: Math.round(positionMs),
    durationMs,
    track: {
      id,
      title: title || 'Unknown track',
      artist: artist || 'Unknown artist',
      album: albumText(current),
      durationMs,
      isrc: firstText(current.isrc, current.ISRC),
      videoId: firstText(current.videoId, current.id),
      artworkUrl: trackArtwork(current),
    },
  };
}

export function readActivityPlayback(stateFile, now = Date.now()) {
  const resolved = path.resolve(String(stateFile || './data/state.json'));
  try {
    const stats = fs.statSync(resolved);
    if (!stats.isFile()) return noActivityPlayback(now, 'state_file_unavailable');
    if (stats.size > 5 * 1024 * 1024) return noActivityPlayback(now, 'state_file_too_large');
    const parsed = JSON.parse(fs.readFileSync(resolved, 'utf8'));
    return buildActivityPlayback(parsed, now);
  } catch (error) {
    return noActivityPlayback(now, error?.code === 'ENOENT' ? 'state_file_missing' : 'state_file_unreadable');
  }
}
