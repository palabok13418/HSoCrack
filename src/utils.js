import crypto from 'node:crypto';

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
export const uuid = () => crypto.randomUUID();
export const clamp = (n, min, max) => Math.max(min, Math.min(max, n));

export function formatDuration(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return 'Live / unknown';
  const s = Math.floor(seconds);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}` : `${m}:${String(r).padStart(2, '0')}`;
}

export function parseTime(value) {
  const raw = String(value ?? '').trim();
  if (!raw) return null;
  if (/^\d+(\.\d+)?$/.test(raw)) return Math.max(0, Number(raw));
  const parts = raw.split(':').map(Number);
  if (parts.length < 2 || parts.length > 3 || parts.some((n) => !Number.isFinite(n) || n < 0)) return null;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return parts[0] * 3600 + parts[1] * 60 + parts[2];
}

export function trackLabel(track) {
  const title = track?.title || 'Unknown title';
  const artist = track?.artist || 'Unknown artist';
  return `${title} — ${artist}`;
}

export function sanitizeText(value, max = 180) {
  return String(value ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}

export function redactUrl(value) {
  try {
    const u = new URL(value);
    u.pathname = u.pathname.split('/').map((s, i) => (i > 1 && s.length > 18 ? '[redacted]' : s)).join('/');
    u.search = '';
    return u.toString();
  } catch { return '[invalid-url]'; }
}


export function formatQueueMessage(current, queue = [], maxVisible = 20) {
  const upcoming = Array.isArray(queue) ? queue : [];
  const visibleLimit = Math.max(1, Math.min(25, Number.isInteger(maxVisible) ? maxVisible : 20));
  const lines = [];

  if (current) {
    const duration = Number.isFinite(Number(current.duration)) && Number(current.duration) > 0
      ? ` • ${formatDuration(Number(current.duration))}`
      : '';
    lines.push('**Now playing**', `${sanitizeText(trackLabel(current), 150)}${duration}`);
  } else {
    lines.push('**Now playing**', 'Nothing is currently playing.');
  }

  lines.push('', `**Up next — ${upcoming.length} ${upcoming.length === 1 ? 'song' : 'songs'}**`);
  if (!upcoming.length) {
    lines.push('No upcoming songs.');
  } else {
    for (const [index, track] of upcoming.slice(0, visibleLimit).entries()) {
      const duration = Number.isFinite(Number(track?.duration)) && Number(track.duration) > 0
        ? ` • ${formatDuration(Number(track.duration))}`
        : '';
      lines.push(`${index + 1}. ${sanitizeText(trackLabel(track), 150)}${duration}`);
    }
    if (upcoming.length > visibleLimit) {
      lines.push(`…and ${upcoming.length - visibleLimit} more.`);
    }
  }

  return lines.join('\n');
}


export function partyTrackForDisplay(track) {
  if (!track || typeof track !== 'object') return null;
  const videoId = String(track.videoId || track.id || '');
  const title = sanitizeText(track.title || '', 180);
  if (!videoId && !title) return null;
  const durationMs = Number(track.durationMs);
  const duration = Number.isFinite(durationMs) && durationMs > 0
    ? durationMs / 1000
    : Math.max(0, Number(track.duration) || 0);
  return {
    id: videoId,
    title: title || 'Unknown title',
    artist: sanitizeText(track.artist || 'Unknown artist', 180) || 'Unknown artist',
    artwork: sanitizeText(track.thumbnailUrl || track.artwork || '', 1000),
    duration,
  };
}

export function partyQueueUpcomingTracks(queueState) {
  if (!queueState || !Array.isArray(queueState.items)) return null;
  const rawIndex = Number(queueState.index);
  const index = Number.isSafeInteger(rawIndex) ? Math.max(-1, rawIndex) : -1;
  const start = Math.min(queueState.items.length, index + 1);
  return queueState.items.slice(start).map(partyTrackForDisplay).filter(Boolean);
}
