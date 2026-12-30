import fs from 'node:fs';
import { spawn } from 'node:child_process';
import ffmpegStatic from 'ffmpeg-static';
import { BeatTracker, BEAT_SAMPLE_RATE } from './beat-tracker.js';
import { analyzeMusicFeatures, harmonicCompatibility } from './music-analysis.js';
import { LyricMixerService } from './lyric-mixer.js';
import { resolveAutoMixResourceBudget } from './automix-resource-budget.js';

const ANALYSIS_SECONDS = 30;
const MIN_TRACK_SECONDS = 45;
const MAX_ANALYSIS_BYTES = ANALYSIS_SECONDS * BEAT_SAMPLE_RATE * 4 + 64 * 1024;

export function planBeatMatchedTransition(outgoingTrack, incomingTrack, outgoing, incoming) {
  const outgoingDuration = Number(outgoingTrack?.duration);
  const incomingDuration = Number(incomingTrack?.duration);
  if (!Number.isFinite(outgoingDuration) || !Number.isFinite(incomingDuration) ||
      outgoingDuration < MIN_TRACK_SECONDS || incomingDuration < MIN_TRACK_SECONDS) return null;
  if (!outgoing?.bpm || !incoming?.bpm || outgoing.confidence < 0.55 || incoming.confidence < 0.55) return null;
  if (!outgoing.downbeats?.length || !incoming.downbeats?.length) return null;

  // atempo is only used for a restrained pitch-preserving correction. Beyond
  // this window the bot declines the blend instead of mangling either track.
  const tempoRatio = outgoing.bpm / incoming.bpm;
  if (tempoRatio < 0.92 || tempoRatio > 1.08) return null;
  const tempoDifference = Math.abs(outgoing.bpm - incoming.bpm) / outgoing.bpm;
  const harmony = harmonicCompatibility(outgoing, incoming);
  if (harmony.known && harmony.score < 0.58) return null;
  const vocalClash = Number(outgoing.vocalBandActivity) >= 0.58 &&
    Number(incoming.vocalBandActivity) >= 0.58;

  const normalOverlap = Math.max(8, Math.min(24, 8 * 4 * 60 / outgoing.bpm));
  const targetOverlap = vocalClash ? Math.min(8, normalOverlap) : normalOverlap;
  const targetStart = outgoingDuration - targetOverlap;
  const possibleStarts = outgoing.downbeats.filter((time) =>
    time >= Math.max(0, outgoingDuration - 24) && time <= outgoingDuration - 5);
  if (!possibleStarts.length) return null;

  const mixStart = possibleStarts.reduce((best, time) =>
    Math.abs(time - targetStart) < Math.abs(best - targetStart) ? time : best, possibleStarts[0]);
  const fadeSeconds = outgoingDuration - mixStart;
  if (fadeSeconds < 5 || fadeSeconds > 24) return null;

  const incomingCue = incoming.downbeats.find((time) => time >= 0.2 && time <= 18);
  if (!Number.isFinite(incomingCue) || incomingCue >= incomingDuration - 5) return null;

  return {
    outgoingId: String(outgoingTrack.id || outgoingTrack.videoId || ''),
    incomingId: String(incomingTrack.id || incomingTrack.videoId || ''),
    mixStart,
    incomingCue,
    fadeSeconds,
    outgoingBpm: outgoing.bpm,
    incomingBpm: incoming.bpm,
    tempoDifference,
    tempoRatio,
    harmony,
    vocalClash,
    outgoingKey: outgoing.key || null,
    incomingKey: incoming.key || null,
  };
}


export function buildAutoMixFilterGraph({ fadeSeconds, tempoRatio = 1, vocalClash = false } = {}) {
  const duration = Number(fadeSeconds);
  const rate = Number(tempoRatio);
  if (!Number.isFinite(duration) || duration < 1 || duration > 40) {
    throw new RangeError('AutoMix fade duration must be between 1 and 40 seconds.');
  }
  if (!Number.isFinite(rate) || rate < 0.92 || rate > 1.08) {
    throw new RangeError('AutoMix tempo stretch must stay within 0.92x to 1.08x.');
  }
  const resetAt = duration.toFixed(3);
  const duck = vocalClash ? 0.80 : 1.0;
  return [
    '[0:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,' +
      'aecho=0.88:0.58:70|155|310:0.22|0.14|0.075[outgoing]',
    '[1:a]aresample=48000,asetpts=PTS-STARTPTS,' +
      'atempo@beat=' + rate.toFixed(5) + ',' +
      "asendcmd=c='" + resetAt + " atempo@beat tempo 1.0,volume@duck volume 1.0'," +
      'volume@duck=' + duck.toFixed(3) +
      ',aformat=sample_fmts=fltp:channel_layouts=stereo[incoming]',
    '[outgoing][incoming]acrossfade=d=' + resetAt + ':c1=qsin:c2=qsin[mixed]',
  ].join(';');
}

function decodeF32(buffer) {
  const usableBytes = buffer.length - (buffer.length % 4);
  const samples = new Float32Array(usableBytes / 4);
  for (let offset = 0; offset < usableBytes; offset += 4) {
    samples[offset / 4] = buffer.readFloatLE(offset);
  }
  return samples;
}

export class AutoMixService {
  constructor({
    enabled = true,
    modelPath,
    ffmpegPath = 'ffmpeg',
    addon,
    threads = 1,
    adaptive = true,
    lyricMixer = null,
    resourceBudgetResolver = resolveAutoMixResourceBudget,
  }) {
    this.modelPath = modelPath;
    this.ffmpegPath = ffmpegPath || ffmpegStatic || 'ffmpeg';
    this.addon = addon;
    this.adaptive = adaptive === true;
    this.resourceBudgetResolver = typeof resourceBudgetResolver === 'function'
      ? resourceBudgetResolver
      : resolveAutoMixResourceBudget;
    this.resourceBudget = this.adaptive
      ? this.resourceBudgetResolver()
      : { threads: Math.max(1, Math.min(4, Math.trunc(Number(threads) || 1))), profile: 'manual' };
    this.tracker = new BeatTracker({ modelPath, threads: this.resourceBudget.threads });
    this.cache = new Map();
    this.streamCache = new Map();
    this.streamCacheTtlMs = 90_000;
    this.planQueue = Promise.resolve();
    this.enabled = enabled === true;
    this.available = this.enabled && Boolean(modelPath && fs.existsSync(modelPath));
    this.lastError = null;
    this.lyricMixer = lyricMixer || new LyricMixerService();
  }

  async refreshResourceBudget() {
    if (!this.adaptive) return this.resourceBudget;
    const next = this.resourceBudgetResolver();
    const nextThreads = Math.max(1, Math.min(4, Math.trunc(Number(next?.threads) || 1)));
    if (nextThreads !== this.resourceBudget.threads) {
      await this.tracker.setThreads(nextThreads);
    }
    this.resourceBudget = Object.freeze({ ...next, threads: nextThreads });
    return this.resourceBudget;
  }

  get status() {
    if (!this.enabled) return 'disabled by host settings (AUTOMIX_ENABLED=false)';
    if (!this.available) return 'model file missing';
    if (this.tracker.loadError) return 'ONNX CPU runtime unavailable';
    const budget = this.resourceBudget?.profile ? ' · ' + this.resourceBudget.profile + ' (' + this.resourceBudget.threads + ' ONNX threads)' : '';
    if (this.tracker.session) return 'model loaded; syllable lyric mixing enabled' + budget;
    return 'model available; lazy CPU inference with harmonic/vocal-band and syllable lyric analysis' + budget;
  }

  async getStream(track) {
    const id = String(track?.id || track?.videoId || '');
    const key = id || String(track?.title || '') + '|' + String(track?.artist || '');
    const cached = this.streamCache.get(key);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.promise || cached.stream;
    }

    const promise = this.addon.stream(track).then((stream) => {
      if (!stream?.url) throw new Error('The addon did not return a usable stream URL for AutoMix.');
      if (this.streamCache.get(key)?.promise === promise) {
        this.streamCache.set(key, { stream, expiresAt: Date.now() + this.streamCacheTtlMs });
      }
      return stream;
    }).catch((error) => {
      if (this.streamCache.get(key)?.promise === promise) this.streamCache.delete(key);
      throw error;
    });
    this.streamCache.set(key, { promise, expiresAt: Date.now() + this.streamCacheTtlMs });
    while (this.streamCache.size > 12) this.streamCache.delete(this.streamCache.keys().next().value);
    return promise;
  }

  async preparePair(outgoingTrack, incomingTrack) {
    const [stream, plan] = await Promise.all([
      this.getStream(incomingTrack),
      this.plan(outgoingTrack, incomingTrack),
    ]);
    return { stream, plan };
  }

  async decodeSegment(url, startSeconds, outputSeek = false) {
    const args = ['-hide_banner', '-loglevel', 'error', '-threads', '1', '-filter_threads', '1'];
    if (startSeconds > 0 && !outputSeek) args.push('-ss', String(startSeconds));
    args.push('-i', url);
    if (startSeconds > 0 && outputSeek) args.push('-ss', String(startSeconds));
    args.push(
      '-t', String(ANALYSIS_SECONDS),
      '-vn', '-sn', '-dn',
      '-ac', '1', '-ar', String(BEAT_SAMPLE_RATE),
      '-c:a', 'pcm_f32le',
      '-f', 'f32le', 'pipe:1',
    );

    return new Promise((resolve, reject) => {
      const child = spawn(this.ffmpegPath, args, {
        stdio: ['ignore', 'pipe', 'pipe'],
        windowsHide: true,
      });
      const chunks = [];
      let bytes = 0;
      let settled = false;
      let stderr = '';
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        child.kill('SIGKILL');
        reject(new Error('Timed out decoding the short audio sample for AutoMix.'));
      }, 30_000);
      const finish = (error, result) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (error) reject(error);
        else resolve(result);
      };

      child.stdout.on('data', (chunk) => {
        bytes += chunk.length;
        if (bytes > MAX_ANALYSIS_BYTES) {
          child.kill('SIGKILL');
          finish(new Error('AutoMix audio sample exceeded its memory limit.'));
          return;
        }
        chunks.push(chunk);
      });
      child.stderr.on('data', (chunk) => {
        stderr = (stderr + chunk.toString()).slice(-1200);
      });
      child.once('error', (error) => finish(new Error('Could not start FFmpeg for AutoMix: ' + error.message)));
      child.once('close', (code) => {
        if (settled) return;
        if (code !== 0) {
          finish(new Error('FFmpeg could not decode an AutoMix sample' + (stderr.trim() ? ': ' + stderr.trim() : '.')));
          return;
        }
        const pcm = decodeF32(Buffer.concat(chunks, bytes));
        if (pcm.length < BEAT_SAMPLE_RATE * 12) {
          finish(new Error('The decoded AutoMix sample was too short to find a reliable beat grid.'));
          return;
        }
        finish(null, pcm);
      });
    });
  }

  async analyze(track, section) {
    if (!this.available) return null;
    const id = String(track?.id || track?.videoId || '');
    const duration = Number(track?.duration);
    if (!id || !Number.isFinite(duration) || duration < MIN_TRACK_SECONDS) return null;
    const key = id + ':' + section;
    if (this.cache.has(key)) return this.cache.get(key);

    const task = (async () => {
      const stream = await this.getStream(track);
      if (!stream?.url) throw new Error('The addon did not provide a stream URL for AutoMix analysis.');
      const offset = section === 'outro' ? Math.max(0, duration - ANALYSIS_SECONDS) : 0;
      let samples;
      try {
        samples = await this.decodeSegment(stream.url, offset);
      } catch (seekError) {
        if (offset <= 0) throw seekError;
        console.info('[automix] Retrying outro sample with decode-based seeking.');
        samples = await this.decodeSegment(stream.url, offset, true);
      }
      const [grid, music] = await Promise.all([
        this.tracker.analyze(samples, { offsetSeconds: offset }),
        analyzeMusicFeatures(samples).catch((error) => {
          console.warn('[automix] Key/vocal-band analysis unavailable: ' + error.message);
          return { key: null, keyIndex: null, mode: null, keyConfidence: 0, camelot: null, vocalBandActivity: 0, midrangeShare: 0 };
        }),
      ]);
      return { ...grid, ...music, offsetSeconds: offset, analyzedSeconds: samples.length / BEAT_SAMPLE_RATE };
    })();

    this.cache.set(key, task);
    try {
      const result = await task;
      this.lastError = null;
      while (this.cache.size > 16) this.cache.delete(this.cache.keys().next().value);
      return result;
    } catch (error) {
      if (this.cache.get(key) === task) this.cache.delete(key);
      this.lastError = error;
      console.warn('[automix] Track analysis unavailable: ' + error.message);
      return null;
    }
  }

  plan(outgoingTrack, incomingTrack) {
    // Serialize different callers too: rapid party queue updates can request
    // overlapping pairs even though each individual pair is analyzed in order.
    const run = (this.planQueue || Promise.resolve()).then(
      () => this.planPair(outgoingTrack, incomingTrack),
      () => this.planPair(outgoingTrack, incomingTrack),
    );
    this.planQueue = run.catch(() => null);
    return run;
  }

  async planPair(outgoingTrack, incomingTrack) {
    // Re-read host headroom before each serialized transition. If available
    // resources have changed since startup, recreate the ONNX session with a
    // conservative thread budget before beginning another analysis.
    await this.refreshResourceBudget();

    // Keep only one analysis decode/inference active at a time. Running two
    // FFmpeg samples and ONNX sessions together can starve the live decoder on
    // smaller hosts and cause audible stutter while a queue item is added.
    const outgoing = await this.analyze(outgoingTrack, 'outro');
    if (!outgoing) return null;
    const incoming = await this.analyze(incomingTrack, 'intro');
    if (!incoming) return null;
    const base = planBeatMatchedTransition(outgoingTrack, incomingTrack, outgoing, incoming);
    if (!base) return null;

    let lyricMix = null;
    try {
      lyricMix = await this.lyricMixer.analyzePair(outgoingTrack, incomingTrack, { outgoing, incoming });
    } catch (error) {
      console.info('[automix/lyrics] Lyric analysis skipped: ' + String(error?.message || error).slice(0, 160));
    }
    if (!lyricMix) return { ...base, lyricMix: { status: 'unavailable' } };

    const duration = Number(outgoingTrack.duration);
    let mixStart = base.mixStart;
    let fadeSeconds = base.fadeSeconds;
    if (Number.isFinite(lyricMix.outgoingSafeStart) &&
        lyricMix.outgoingSafeStart >= duration - 24 &&
        lyricMix.outgoingSafeStart <= duration - 5) {
      const lyricFade = duration - lyricMix.outgoingSafeStart;
      if (lyricFade >= 5 && lyricFade <= 24) {
        mixStart = lyricMix.outgoingSafeStart;
        fadeSeconds = lyricFade;
      }
    }

    let incomingCue = base.incomingCue;
    const incomingDuration = Number(incomingTrack.duration);
    if (Number.isFinite(lyricMix.incomingCue) &&
        lyricMix.incomingCue >= 0 &&
        lyricMix.incomingCue < incomingDuration - 5) {
      incomingCue = lyricMix.incomingCue;
    }

    return {
      ...base,
      mixStart,
      fadeSeconds,
      incomingCue,
      lyricMix: {
        ...lyricMix,
        status: 'matched',
        appliedOutroBoundary: mixStart !== base.mixStart,
        appliedIntroCue: incomingCue !== base.incomingCue,
      },
    };
  }

  async close() {
    await this.tracker.close();
    this.cache.clear();
    this.streamCache.clear();
    this.lyricMixer?.clear?.();
  }
}
