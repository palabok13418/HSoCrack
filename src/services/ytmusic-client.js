import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { sanitizeText } from '../utils.js';

const DEFAULT_BRIDGE = fileURLToPath(new URL('../../scripts/ytmusic_provider.py', import.meta.url));

export function normalizeYtMusicResults(results = [], limit = 8) {
  return (Array.isArray(results) ? results : []).map((item) => {
    const artists = Array.isArray(item.artists) ? item.artists : [];
    const artist = artists.map((entry) => entry?.name).filter(Boolean).join(', ') || item.artist || item.author || 'Unknown artist';
    const thumbnail = Array.isArray(item.thumbnails) ? item.thumbnails.at(-1)?.url : null;
    const videoId = String(item.videoId || item.video_id || '');
    const rawDuration = item.duration_seconds ?? item.duration;
    const parsedDuration = Number(rawDuration);
    const duration = Number.isFinite(parsedDuration) ? parsedDuration : (() => {
      const match = /^(\d+):(\d{2})$/.exec(String(rawDuration || ''));
      return match ? Number(match[1]) * 60 + Number(match[2]) : NaN;
    })();
    return {
      id: videoId ? 'ytmusic:' + videoId : '',
      videoId,
      title: sanitizeText(item.title || 'Unknown title', 180),
      artist: sanitizeText(artist, 180),
      album: sanitizeText(item.album?.name || item.album || '', 180),
      duration: Number.isFinite(duration) && duration > 0 ? duration : null,
      artwork: thumbnail || item.thumbnail || null,
      source: 'YouTube Music',
      shareUrl: videoId ? 'https://music.youtube.com/watch?v=' + encodeURIComponent(videoId) : null,
      _catalogProvider: 'ytmusic',
    };
  }).filter((item) => item.videoId && item.title && item.artist).slice(0, limit);
}

function runProcess(command, args, { env = process.env, stdin = '', timeoutMs = 20000, maxStdoutBytes = 1024 * 1024 } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { env, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });
    const stdout = [];
    let stdoutBytes = 0;
    let stderr = '';
    let settled = false;
    const finish = (error, result) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (error) {
        if (child.exitCode == null && !child.killed) child.kill('SIGKILL');
        reject(error);
      } else resolve(result);
    };
    const timer = setTimeout(() => finish(new Error('ytmusicapi request timed out.')), timeoutMs);
    child.stdout.on('data', (chunk) => {
      stdoutBytes += chunk.length;
      if (stdoutBytes > maxStdoutBytes) { finish(new Error('ytmusicapi returned more data than expected.')); return; }
      stdout.push(Buffer.from(chunk));
    });
    child.stderr.on('data', (chunk) => { stderr = (stderr + chunk.toString()).slice(-1600); });
    child.once('error', (error) => finish(new Error('Could not start the YouTube Music Python bridge: ' + sanitizeText(error.message, 180))));
    child.once('close', (code, signal) => {
      if (settled) return;
      const output = Buffer.concat(stdout).toString('utf8');
      if (code !== 0) {
        const detail = sanitizeText(stderr, 500);
        finish(new Error('ytmusicapi bridge exited with code ' + (code ?? 'null') + (signal ? ' (' + signal + ')' : '') + (detail ? ': ' + detail : '.')));
        return;
      }
      finish(null, output);
    });
    child.stdin.on('error', () => {});
    child.stdin.end(stdin);
  });
}

export class YtMusicClient {
  constructor({ enabled = false, pythonPath = 'python3', oauthFile = '', oauthJson = '', clientId = '', clientSecret = '', scriptPath = DEFAULT_BRIDGE } = {}) {
    this.enabled = enabled === true;
    this.pythonPath = pythonPath || 'python3';
    this.oauthFile = oauthFile || '';
    this.oauthJson = oauthJson || '';
    this.clientId = clientId || '';
    this.clientSecret = clientSecret || '';
    this.scriptPath = scriptPath;
  }

  get configured() { return this.enabled; }

  bridgeEnv() {
    return {
      ...process.env,
      YTMUSIC_OAUTH_FILE: this.oauthFile,
      YTMUSIC_OAUTH_JSON: this.oauthJson,
      YTMUSIC_CLIENT_ID: this.clientId,
      YTMUSIC_CLIENT_SECRET: this.clientSecret,
    };
  }

  async bridge(action, payload = {}, { timeoutMs = 20000 } = {}) {
    if (!this.configured) return null;
    const response = await runProcess(this.pythonPath, [this.scriptPath], {
      env: this.bridgeEnv(),
      stdin: JSON.stringify({ action, ...payload }) + '\n',
      timeoutMs,
      maxStdoutBytes: 2 * 1024 * 1024,
    });
    let result;
    try { result = JSON.parse(response); }
    catch { throw new Error('ytmusicapi returned an invalid response. Check the Python environment.'); }
    if (!result?.ok) throw new Error(sanitizeText(result?.error || 'ytmusicapi request failed.', 300));
    return result;
  }

  async search(query, limit = 8, { timeoutMs = 20000 } = {}) {
    if (!this.configured) return [];
    const clean = sanitizeText(query, 180);
    if (!clean) throw new Error('Enter a song or artist to search for.');
    const result = await this.bridge('search', { query: clean, limit }, { timeoutMs });
    return normalizeYtMusicResults(result.tracks, limit);
  }

  async test() {
    if (!this.configured) return { name: 'YouTube Music', status: 'disabled', detail: 'Set YTMUSIC_ENABLED=true to enable this optional catalogue provider.' };
    const startedAt = Date.now();
    try {
      const result = await this.bridge('test', {}, { timeoutMs: 15000 });
      return {
        name: 'YouTube Music',
        status: 'pass',
        elapsedMs: Date.now() - startedAt,
        detail: result.authenticated
          ? 'ytmusicapi catalogue search and Google account-library access passed.'
          : 'ytmusicapi public catalogue search passed; Google OAuth is not configured.',
      };
    } catch (error) {
      return { name: 'YouTube Music', status: 'failed', elapsedMs: Date.now() - startedAt, detail: sanitizeText(error?.message || error, 220) };
    }
  }
}
