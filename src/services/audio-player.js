import { spawn } from 'node:child_process';
import { Readable } from 'node:stream';
import { createAudioPlayer, createAudioResource, entersState, joinVoiceChannel, NoSubscriberBehavior, StreamType, VoiceConnectionStatus, AudioPlayerStatus } from '@discordjs/voice';
import prism from 'prism-media';
import ffmpegStatic from 'ffmpeg-static';
import { PcmMixer } from './pcm-mixer.js';
import { buildAutoMixFilterGraph } from './automix.js';
import { formatDuration, trackLabel, sanitizeText, partyQueueUpcomingTracks } from '../utils.js';
import text2wav from 'text2wav';


function normalizeAudioText(value) {
  return String(value || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().replace(/\s+/g, ' ');
}

export function wavToDiscordPcm(input) {
  const wav = Buffer.isBuffer(input) ? input : Buffer.from(input);
  if (wav.length < 44 || wav.toString('ascii', 0, 4) !== 'RIFF' || wav.toString('ascii', 8, 12) !== 'WAVE') {
    throw new Error('TTS engine returned an invalid WAV file.');
  }

  let format = null;
  let dataOffset = -1;
  let dataLength = 0;
  for (let offset = 12; offset + 8 <= wav.length;) {
    const id = wav.toString('ascii', offset, offset + 4);
    const size = wav.readUInt32LE(offset + 4);
    const start = offset + 8;
    const end = start + size;
    if (end > wav.length) throw new Error('TTS WAV file contains a truncated chunk.');
    if (id === 'fmt ') {
      if (size < 16) throw new Error('TTS WAV format chunk is incomplete.');
      format = {
        encoding: wav.readUInt16LE(start),
        channels: wav.readUInt16LE(start + 2),
        sampleRate: wav.readUInt32LE(start + 4),
        blockAlign: wav.readUInt16LE(start + 12),
        bitsPerSample: wav.readUInt16LE(start + 14),
      };
    } else if (id === 'data' && dataOffset < 0) {
      dataOffset = start;
      dataLength = size;
    }
    offset = end + (size & 1);
  }

  if (!format || dataOffset < 0) throw new Error('TTS WAV file is missing its format or audio data.');
  if (format.encoding !== 1 || format.bitsPerSample !== 16 || format.channels < 1 ||
      format.sampleRate < 1 || format.blockAlign < format.channels * 2) {
    throw new Error('TTS WAV must contain 16-bit PCM audio.');
  }

  const sourceFrames = Math.floor(dataLength / format.blockAlign);
  if (!sourceFrames) throw new Error('TTS engine returned an empty audio stream.');
  const readMonoFrame = (frame) => {
    let sum = 0;
    const base = dataOffset + frame * format.blockAlign;
    for (let channel = 0; channel < format.channels; channel++) {
      sum += wav.readInt16LE(base + channel * 2);
    }
    return sum / format.channels;
  };

  const outputFrames = Math.max(1, Math.floor(sourceFrames * 48000 / format.sampleRate));
  const output = Buffer.allocUnsafe(outputFrames * 4);
  for (let frame = 0; frame < outputFrames; frame++) {
    const sourcePosition = frame * format.sampleRate / 48000;
    const sourceIndex = Math.min(sourceFrames - 1, Math.floor(sourcePosition));
    const nextIndex = Math.min(sourceFrames - 1, sourceIndex + 1);
    const fraction = sourcePosition - sourceIndex;
    const first = readMonoFrame(sourceIndex);
    const sample = Math.round(first + (readMonoFrame(nextIndex) - first) * fraction);
    const pcm = Math.max(-32768, Math.min(32767, sample));
    const targetOffset = frame * 4;
    output.writeInt16LE(pcm, targetOffset);
    output.writeInt16LE(pcm, targetOffset + 2);
  }
  return output;
}

export const AUDIO_MAX_MISSED_FRAMES = 900;
export const PCM_BYTES_PER_SECOND = 192_000;
export const STREAM_PREBUFFER_BYTES = 96_000;
export const AUTOMIX_PREBUFFER_BYTES = 192_000;
export const AUTOMIX_MAX_ALIGNMENT_DRIFT_MS = 500;

export function buildFfmpegAudioArgs(url, { startSeconds = 0 } = {}) {
  const args = ['-hide_banner', '-loglevel', 'error'];
  if (Number.isFinite(startSeconds) && startSeconds > 0) args.push('-ss', String(startSeconds));
  args.push(
    '-reconnect', '1',
    '-reconnect_streamed', '1',
    '-reconnect_on_network_error', '1',
    '-reconnect_on_http_error', '429,500,502,503,504',
    '-reconnect_delay_max', '1',
    
    '-rw_timeout', '1000000',
    '-threads', '1', '-i', url,
    '-vn', '-sn', '-dn', '-ac', '2', '-ar', '48000',
    '-f', 's16le', 'pipe:1',
  );
  return args;
}


export function alignAutoMixPrebuffer(buffer, driftSeconds, {
  maxDriftMs = AUTOMIX_MAX_ALIGNMENT_DRIFT_MS,
  minRemainingBytes = STREAM_PREBUFFER_BYTES,
} = {}) {
  if (!Buffer.isBuffer(buffer)) return null;
  const drift = Number(driftSeconds);
  if (!Number.isFinite(drift) || drift < 0 || drift * 1000 > maxDriftMs) return null;
  const skippedBytes = Math.ceil((drift * PCM_BYTES_PER_SECOND) / 4) * 4;
  if (buffer.length - skippedBytes < minRemainingBytes) return null;
  return {
    buffer: buffer.subarray(skippedBytes),
    skippedBytes,
    driftSeconds: drift,
  };
}

export function waitForBufferedAudio(child, {
  targetBytes = STREAM_PREBUFFER_BYTES,
  timeoutMs = 12000,
  label = 'FFmpeg',
} = {}) {
  const requiredBytes = Math.max(4, Math.ceil(Number(targetBytes) / 4) * 4);
  return new Promise((resolve, reject) => {
    let settled = false;
    let closed = false;
    let bytes = 0;
    const chunks = [];
    const cleanup = () => {
      clearTimeout(timer);
      child.stdout?.removeListener('data', onData);
      child.removeListener('error', onError);
      child.removeListener('close', onClose);
    };
    const finish = (error, buffer) => {
      if (settled) return;
      settled = true;
      cleanup();
      if (error) {
        if (!closed && child.exitCode == null && !child.killed) child.kill('SIGKILL');
        reject(error);
      } else {
        resolve(buffer);
      }
    };
    const onData = (chunk) => {
      if (!chunk?.length) return;
      chunks.push(Buffer.from(chunk));
      bytes += chunk.length;
      if (bytes >= requiredBytes) {
        child.stdout.pause();
        const buffered = Buffer.concat(chunks);
        const alignedBytes = buffered.length - (buffered.length % 4);
        if (alignedBytes < requiredBytes) {
          finish(new Error(label + ' produced an incomplete PCM frame while buffering.'));
          return;
        }
        finish(null, Buffer.from(buffered.subarray(0, alignedBytes)));
      }
    };
    const onError = (error) => finish(new Error(label + ' could not start: ' + error.message));
    const onClose = (code, signal) => {
      closed = true;
      finish(new Error(code === 0
        ? label + ' exited before the audio buffer was ready.'
        : label + ' exited before the audio buffer was ready (code ' + (code ?? 'null') +
          ', signal ' + (signal || 'none') + ').'));
    };
    const timer = setTimeout(() => finish(new Error('Timed out waiting for a stable audio buffer from ' + label + '.')), timeoutMs);
    child.stdout.on('data', onData);
    child.once('error', onError);
    child.once('close', onClose);
  });
}

export function waitForFirstAudioChunk(child, { timeoutMs = 12000, label = 'FFmpeg' } = {}) {
  return new Promise((resolve, reject) => {
    let settled = false;
    let closed = false;
    const cleanup = () => {
      clearTimeout(timer);
      child.stdout?.removeListener('data', onData);
      child.removeListener('error', onError);
      child.removeListener('close', onClose);
    };
    const finish = (error, chunk) => {
      if (settled) return;
      settled = true;
      cleanup();
      if (error) {
        if (!closed && child.exitCode == null && !child.killed) child.kill('SIGKILL');
        reject(error);
      } else {
        resolve(chunk);
      }
    };
    const onData = (chunk) => {
      if (chunk?.length) {
        child.stdout.pause();
        finish(null, chunk);
      }
    };
    const onError = (error) => finish(new Error(label + ' could not start: ' + error.message));
    const onClose = (code, signal) => {
      closed = true;
      finish(new Error(code === 0
        ? label + ' exited before producing audio.'
        : label + ' exited before producing audio (code ' + (code ?? 'null') +
          ', signal ' + (signal || 'none') + ').'));
    };
    const timer = setTimeout(() => finish(new Error('Timed out waiting for audio from ' + label + '.')), timeoutMs);
    child.stdout.once('data', onData);
    child.once('error', onError);
    child.once('close', onClose);
  });
}

function isCurrentTrackRepeat(state, outgoing, incoming) {
  return state?.loopMode === 'track' &&
    Boolean(outgoing?.id) &&
    incoming?.id === outgoing.id &&
    state.current?.id === outgoing.id;
}

export function isAutoMixIncomingValid(state, outgoing, incoming) {
  return isCurrentTrackRepeat(state, outgoing, incoming) ||
    state?.queue?.[0]?.id === incoming?.id;
}

export function buildTrackRepeatFallbackPlan(track) {
  const duration = Number(track?.duration);
  const id = String(track?.id || track?.videoId || '');
  if (!id || !Number.isFinite(duration) || duration < 20) return null;
  const fadeSeconds = Math.min(8, Math.max(4, duration * 0.12));
  return {
    outgoingId: id,
    incomingId: id,
    mixStart: duration - fadeSeconds,
    incomingCue: 0.5,
    fadeSeconds,
    outgoingBpm: 120,
    incomingBpm: 120,
    tempoDifference: 0,
    tempoRatio: 1,
    harmony: { known: false, score: 1 },
    vocalClash: false,
    outgoingKey: null,
    incomingKey: null,
    fallback: 'same-track-repeat',
  };
}

export class AudioService {
  constructor({ client, config, store, addon, party, autoMix = null }) {
    this.client = client;
    this.config = config;
    this.store = store;
    this.addon = addon;
    this.party = party;
    this.autoMix = autoMix;
    this.autoMixTimer = null;
    this.autoMixPrefetchTimer = null;
    this.autoMixGeneration = 0;
    this.partyAutoMixRefreshTimer = null;
    this.partyAutoMixRefreshKey = null;
    this.partyAutoMixPreparingKey = null;
    this.partyAutoMixPreparedKey = null;
    this.preparedPartyTrack = null;
    this.pendingPartyTail = null;
    this.autoMixTempoResetTimer = null;
    this.autoMixTempoReset = null;
    this.player = createAudioPlayer({ behaviors: { noSubscriber: NoSubscriberBehavior.Pause, maxMissedFrames: AUDIO_MAX_MISSED_FRAMES } });
    this.connection = null;
    this.currentProcess = null;
    this.mixer = null;
    this.liveStream = null;
    this.outputMuteUsers = new Set();
    this.ttsQueue = Promise.resolve();
    this.speakingDirect = false;
    this.pendingSpeech = [];
    this.suppressIdle = false;
    this.autoPausedAt = null;
    this.starting = false;
    this.startingGeneration = null;
    this.playbackGeneration = 0;
    this.checkpointPromise = null;
    this.checkpointTimer = setInterval(() => {
      void this.checkpointPlayback().catch((error) => {
        console.warn('[state] Playback checkpoint failed: ' + sanitizeText(error?.message || error, 180));
      });
    }, 3000);
    this.checkpointTimer.unref?.();
    this.partyTrackIdentity = null;
    this.loadedPartyTrackIdentity = null;
    this.onConnection = null;
    this.onPlaybackUpdate = null;
    this._idleHandler = async () => {
      if (this.suppressIdle) { this.suppressIdle = false; return; }
      if (this.speakingDirect) {
        this.speakingDirect = false;
        const nextSpeech = this.pendingSpeech.shift();
        if (nextSpeech) {
          this.speakingDirect = true;
          this.player.play(createAudioResource(Readable.from([nextSpeech]), { inputType: StreamType.Raw }));
          return;
        }
        await this.playNext();
        return;
      }
      this.clearAutoMixTimer();
      if (this.currentProcess || this.liveStream || this.mixer) this.stopProcess();
      const ended = this.store.state.current;
      await this.store.update((state) => {
        if (ended) {
          state.history = [...(state.history || []), ended].slice(-30);
          if (state.loopMode === 'track') state.queue.unshift(ended);
          else if (state.loopMode === 'queue') state.queue.push(ended);
        }
        state.current = null;
        state.currentStartedAt = null;
        state.currentPausedAt = null;
        state.currentPositionMs = null;
      });
      this.notifyPlaybackUpdate();
      await this.playNext();
    };
    this.player.on(AudioPlayerStatus.Idle, this._idleHandler);
    this.player.on('stateChange', (oldState, newState) => {
      if (oldState.status !== newState.status) console.info(`[audio] Player ${oldState.status} -> ${newState.status}.`);
      void this.handlePlayerStateChange(oldState, newState).catch((error) => {
        console.warn('[audio] Could not reconcile automatic pause timing: ' + error.message);
      });
    });
    this.player.on('error', (error) => {
      console.error(`[audio] Player error: ${error.message}`);
      void this.recoverCurrentPlayback().catch((recoveryError) => {
        console.error('[audio] Could not recover the active track: ' +
          sanitizeText(recoveryError?.message || recoveryError, 200));
      });
    });
  }

  async handlePlayerStateChange(oldState, newState) {
    if (newState?.status === AudioPlayerStatus.AutoPaused) {
      if (!this.autoPausedAt) this.autoPausedAt = Date.now();
      this.clearAutoMixTimer();
      this.freezeAutoMixTempoReset();
      return;
    }

    if (oldState?.status === AudioPlayerStatus.AutoPaused &&
        newState?.status === AudioPlayerStatus.Playing) {
      const pausedFor = this.autoPausedAt
        ? Math.max(0, Date.now() - this.autoPausedAt)
        : 0;
      this.autoPausedAt = null;
      if (pausedFor > 0) {
        await this.store.update((state) => {
          if (Number(state.currentStartedAt)) state.currentStartedAt += pausedFor;
        });
      }
      this.resumeAutoMixTempoReset();
      void this.refreshAutoMix().catch((error) => {
        console.warn('[automix] Could not reschedule after Discord auto-pause: ' + error.message);
      });
      return;
    }

    if (newState?.status === AudioPlayerStatus.Idle) this.autoPausedAt = null;
  }

  getCurrentPositionMs() {
    const current = this.store.state.current;
    if (!current) return 0;
    let seconds = 0;
    const context = this.liveStream;
    const currentId = String(current.id || current.videoId || '');
    if (context && String(context.track?.id || context.track?.videoId || '') === currentId) {
      seconds = this.getLivePlaybackPosition(context);
    } else {
      const startedAt = Number(this.store.state.currentStartedAt);
      const anchor = Number(this.store.state.currentPausedAt) ||
        (Number(this.autoPausedAt) > 0 ? Number(this.autoPausedAt) : Date.now());
      seconds = startedAt > 0
        ? Math.max(0, (anchor - startedAt) / 1000)
        : Math.max(0, Number(this.store.state.currentPositionMs) || 0) / 1000;
    }
    const duration = Number(current.duration);
    if (Number.isFinite(duration) && duration > 0) seconds = Math.min(seconds, duration);
    return Math.max(0, Math.round(seconds * 1000));
  }

  async checkpointPlayback({ force = false } = {}) {
    const current = this.store.state.current;
    if (!current) return false;
    const status = this.player?.state?.status;
    if (!force && ![
      AudioPlayerStatus.Playing, AudioPlayerStatus.Paused,
      AudioPlayerStatus.AutoPaused, AudioPlayerStatus.Buffering,
    ].includes(status)) return false;
    if (this.checkpointPromise) return this.checkpointPromise;
    const positionMs = this.getCurrentPositionMs();
    const previous = Number(this.store.state.currentPositionMs);
    if (!force && Number.isFinite(previous) && Math.abs(positionMs - previous) < 750) return false;
    const identity = String(current.id || current.videoId || trackLabel(current));
    this.checkpointPromise = this.store.update((state) => {
      const latest = state.current;
      if (!latest || String(latest.id || latest.videoId || trackLabel(latest)) !== identity) return;
      state.currentPositionMs = positionMs;
    }).then(() => true).finally(() => {
      this.checkpointPromise = null;
    });
    return this.checkpointPromise;
  }

  notifyPlaybackUpdate() {
    try {
      Promise.resolve(this.onPlaybackUpdate?.()).catch((error) => {
        console.warn(`[channel-status] Playback update callback failed: ${error.message}`);
      });
    } catch (error) {
      console.warn(`[channel-status] Playback update callback failed: ${error.message}`);
    }
  }

  isOutputMuted() {
    return Boolean(this.outputMuteUsers?.size);
  }

  toggleOutputMuteForUser(userId) {
    const id = String(userId || '').trim();
    if (!id) throw new Error('A Discord user ID is required to mute output.');
    this.outputMuteUsers ||= new Set();
    const mutedForUser = !this.outputMuteUsers.has(id);
    if (mutedForUser) this.outputMuteUsers.add(id);
    else this.outputMuteUsers.delete(id);
    const outputMuted = this.isOutputMuted();
    this.mixer?.setMuted(outputMuted);
    return { mutedForUser, outputMuted };
  }

  clearOutputMuteForUser(userId) {
    const id = String(userId || '').trim();
    if (!id || !this.outputMuteUsers?.delete(id)) return false;
    this.mixer?.setMuted(this.isOutputMuted());
    return true;
  }

  clearOutputMutes() {
    if (!this.outputMuteUsers?.size) return false;
    this.outputMuteUsers.clear();
    this.mixer?.setMuted(false);
    return true;
  }

  createPcmMixer() {
    const mixer = new PcmMixer();
    mixer.setMuted(this.isOutputMuted());
    return mixer;
  }

  get ffmpeg() {
    // The startup wrapper validates the selected executable and exports its
    // absolute path. Prefer it over a stale/invalid dotenv FFMPEG_PATH value.
    if (process.env.FFMPEG_BIN) return process.env.FFMPEG_BIN;
    if (this.config.ffmpegPath) return this.config.ffmpegPath;
    // Linux must not fall back to ffmpeg-static's John Van Sickle build.
    return process.platform === 'linux' ? 'ffmpeg' : (ffmpegStatic || 'ffmpeg');
  }

  async connectToFixedChannel() {
    const channelId = this.config.voiceChannelId();
    const channel = await this.client.channels.fetch(channelId);
    if (!channel?.isVoiceBased?.() || !channel.guild) throw new Error('DISCORD_VOICE_CHANNEL_ID must point to a voice-based channel.');
    if (channel.guild.id !== this.config.guildId()) throw new Error('The fixed voice channel is not inside DISCORD_GUILD_ID.');
    const liveChannelId = channel.guild.members.me?.voice?.channelId || null;
    if (this.connection && this.connection.state.status !== VoiceConnectionStatus.Destroyed) {
      if (this.connection.joinConfig.channelId === channel.id && (!liveChannelId || liveChannelId === channel.id)) return this.connection;
      this.connection.destroy();
      this.connection = null;
    }
    const connection = joinVoiceChannel({
      channelId: channel.id,
      guildId: channel.guild.id,
      adapterCreator: channel.guild.voiceAdapterCreator,
      selfDeaf: false, // Required for opt-in voice-command recognition.
      selfMute: false,
    });
    this.connection = connection;
    connection.subscribe(this.player);
    connection.on('error', (error) => console.error(`[voice] Connection error: ${error.message}`));
    connection.on('stateChange', (oldState, newState) => {
      console.info(`[voice] ${oldState.status} -> ${newState.status}`);
      if (newState.status === VoiceConnectionStatus.Disconnected) {
        void this.recoverConnection();
      }
    });
    await entersState(connection, VoiceConnectionStatus.Ready, 20000);
    console.info(`[voice] Connected to fixed voice channel #${channel.name}.`);
    this.onConnection?.(connection);
    return connection;
  }

  async recoverConnection() {
    if (!this.connection || this.connection.state.status === VoiceConnectionStatus.Destroyed) return;
    try {
      await Promise.race([
        entersState(this.connection, VoiceConnectionStatus.Signalling, 5000),
        entersState(this.connection, VoiceConnectionStatus.Connecting, 5000),
      ]);
      await entersState(this.connection, VoiceConnectionStatus.Ready, 15000);
      return;
    } catch { /* Rebuild below. */ }
    try {
      this.connection.destroy();
      this.connection = null;
      await this.connectToFixedChannel();
    } catch (error) {
      console.error(`[voice] Could not restore fixed channel connection: ${error.message}`);
    }
  }

  async enqueue(query, { playNow = false } = {}) {
    const results = await this.addon.search(query, 8);
    if (!results.length) throw new Error(`No results found for “${query}”.`);
    const track = results[0];
    await this.addTrack(track, { playNow });
    return { track, results };
  }

  async handlePartyPlayback(playback) {
    const remoteTrack = playback?.track;
    if (!remoteTrack?.videoId || !remoteTrack?.title) return false;

    const identity = [
      remoteTrack.videoId,
      remoteTrack.title,
      remoteTrack.artist || '',
      playback.startedBy || '',
    ].join('|');

    if (this.partyTrackIdentity !== identity) {
      this.partyTrackIdentity = identity;
      this.loadedPartyTrackIdentity = null;
    }

    const localTrack = this.store.state.current;
    const sameLocalSong = localTrack &&
      normalizeAudioText(localTrack.title) === normalizeAudioText(remoteTrack.title) &&
      (!remoteTrack.artist || normalizeAudioText(localTrack.artist) === normalizeAudioText(remoteTrack.artist));

    if (sameLocalSong && !this.loadedPartyTrackIdentity) {
      this.loadedPartyTrackIdentity = identity;
    }

    if (!playback.isPlaying) {
      if (this.loadedPartyTrackIdentity === identity && this.store.state.current) {
        const currentStart = Number(this.store.state.currentStartedAt) || 0;
        const pausedAt = Number(this.store.state.currentPausedAt) || Date.now();
        const localPositionMs = currentStart ? Math.max(0, pausedAt - currentStart) : 0;
        const remotePositionMs = Math.max(0, Number(playback.positionMs) || 0);
        if (Math.abs(remotePositionMs - localPositionMs) > 5000) {
          await this.seek(remotePositionMs / 1000, { syncParty: false });
        }
        if (this.player.state.status === AudioPlayerStatus.Playing) {
          await this.pause({ syncParty: false });
        }
      }
      return true;
    }

    if (this.loadedPartyTrackIdentity !== identity || !this.store.state.current ||
        this.player.state.status === AudioPlayerStatus.Idle) {
      const prepared = this.preparedPartyTrack;
      const canReusePrepared = prepared?.partyCode === this.party?.current?.code &&
        prepared?.remoteVideoId === remoteTrack.videoId &&
        normalizeAudioText(prepared.track?.title) === normalizeAudioText(remoteTrack.title) &&
        (!remoteTrack.artist || normalizeAudioText(prepared.track?.artist) === normalizeAudioText(remoteTrack.artist));
      const match = canReusePrepared
        ? prepared.track
        : await this.addon.findMatchingTrack(remoteTrack.title, remoteTrack.artist || '', {
          durationMs: remoteTrack.durationMs,
        });
      if (canReusePrepared) {
        console.info('[automix] Reusing the preloaded BitChord track stream: ' + trackLabel(match) + '.');
      }
      this.preparedPartyTrack = null;
      this.partyAutoMixPreparedKey = null;
      this.clearPartyAutoMixRefresh();
      const positionMs = Math.max(0, Number(playback.effectivePositionMs ?? playback.positionMs) || 0);
      await this.playPartyTrack(match, { positionMs });
      if (this.store.state.current?.id !== match.id) {
        throw new Error(`Found “${remoteTrack.title}”, but could not start its Discord audio stream.`);
      }
      this.loadedPartyTrackIdentity = identity;
    }

    if (this.player.state.status === AudioPlayerStatus.Paused) {
      await this.resume({ syncParty: false });
    }

    const current = this.store.state.current;
    const start = Number(current?.currentStartedAt ?? this.store.state.currentStartedAt) || 0;
    const pauseAt = Number(this.store.state.currentPausedAt) || 0;
    const localPositionMs = start ? Math.max(0, (pauseAt || Date.now()) - start) : 0;
    const remotePositionMs = Math.max(0, Number(playback.effectivePositionMs ?? playback.positionMs) || 0);
    if (current && Math.abs(remotePositionMs - localPositionMs) > 5000) {
      await this.seek(remotePositionMs / 1000, { syncParty: false });
    }
    return true;
  }

  async playPartyTrack(track, { positionMs = 0 } = {}) {
    this.pendingPartyTail = !this.speakingDirect && !this.mixer?.current && !this.mixer?.speech?.length
      ? this.mixer?.getRecentAudio?.(900) || null
      : null;
    const inboundTrack = {
      ...track,
      _partyInbound: true,
      _partyPositionMs: Math.max(0, Number(positionMs) || 0),
    };
    this.stopPlayer();
    if (this.player.state.status !== AudioPlayerStatus.Idle) {
      await entersState(this.player, AudioPlayerStatus.Idle, 5000);
    }
    await this.store.update((state) => {
      if (state.current) state.history = [...(state.history || []), state.current].slice(-30);
      state.current = null;
      state.queue = [inboundTrack];
      state.currentStartedAt = null;
      state.currentPausedAt = null;
      state.currentPositionMs = Math.max(0, Number(positionMs) || 0);
    });
    await this.playNext();
    return this.store.state.current?.id === track.id;
  }

  async addTrack(track, { playNow = false, next = false } = {}) {
    const queue = this.store.state.queue;
    if (queue.length >= this.config.maxQueueLength && !playNow && !next) throw new Error(`The queue is full (maximum ${this.config.maxQueueLength}).`);
    await this.store.update((state) => {
      if (playNow || next) state.queue.unshift(track);
      else state.queue.push(track);
    });
    if (playNow && this.store.state.current) {
      const oldCurrent = this.store.state.current;
      await this.store.update((state) => { state.history = [...(state.history || []), oldCurrent].slice(-30); state.current = null; state.currentPositionMs = null; });
      this.stopPlayer();
      await this.playNext();
    } else if (!this.store.state.current && this.player.state.status === AudioPlayerStatus.Idle) {
      await this.playNext();
    } else {
      this.party.control('queueAdd', { tracks: [this.toPartyTrack(track)], playNext: next });
      // Queue changes must not start CPU-heavy beat analysis while a song is
      // playing. The next track gets its own AutoMix planning pass after it starts.
      if (playNow || next) this.clearAutoMixTimer();
    }
    return track;
  }

  async addTracks(tracks) {
    const requested = Array.isArray(tracks) ? tracks.filter(Boolean) : [];
    if (!requested.length) return { added: 0, skipped: 0, startedTrack: this.store.state.current };

    const queueLength = this.store.state.queue.length;
    const canStartImmediately = !this.store.state.current &&
      this.player?.state?.status === AudioPlayerStatus.Idle &&
      !this.speakingDirect;
    const maxQueueLength = Math.max(1, Number(this.config.maxQueueLength) || 100);
    // The first item becomes the current track immediately when the player is
    // idle, so it does not consume one of the upcoming-queue slots.
    const capacity = Math.max(0, maxQueueLength - queueLength + (canStartImmediately ? 1 : 0));
    const accepted = requested.slice(0, capacity);
    if (!accepted.length) {
      return { added: 0, skipped: requested.length, startedTrack: this.store.state.current };
    }

    await this.store.update((state) => {
      state.queue.push(...accepted);
    });

    if (canStartImmediately) {
      await this.playNext();
    } else {
      this.party.syncQueue();
    }

    return {
      added: accepted.length,
      skipped: requested.length - accepted.length,
      startedTrack: this.store.state.current,
      queueLength: this.store.state.queue.length,
    };
  }

  toPartyTrack(track) {
    return {
      videoId: String(track.id || track.videoId || ''),
      title: track.title || 'Unknown title',
      artist: track.artist || 'Unknown artist',
      thumbnailUrl: track.artwork || track.thumbnailUrl || '',
      durationMs: Math.max(0, Math.floor((Number(track.duration) || 0) * 1000)),
      fromAutoplay: false,
    };
  }

  async playNext() {
    if ((this.starting && this.startingGeneration === this.playbackGeneration) ||
        this.player.state.status !== AudioPlayerStatus.Idle || this.speakingDirect) return;
    const next = this.store.state.queue[0];
    if (!next) return;
    const generation = this.playbackGeneration;
    const partyInbound = next._partyInbound === true;
    const resumePaused = next._resumePaused === true;
    const startPositionMs = Math.max(0,
      Number(next._resumePositionMs ?? next._partyPositionMs) || 0);
    delete next._partyInbound;
    delete next._partyPositionMs;
    delete next._resumePositionMs;
    delete next._resumePaused;
    this.starting = true;
    this.startingGeneration = generation;
    await this.store.update((state) => {
      state.queue.shift();
      state.current = next;
      state.currentStartedAt = null;
      state.currentPausedAt = null;
      state.currentPositionMs = startPositionMs;
    });
    if (generation !== this.playbackGeneration) return;
    this.notifyPlaybackUpdate();
    try {
      console.info(`[audio] Resolving addon stream for ${trackLabel(next)}.`);
      const stream = this.autoMix ? await this.autoMix.getStream(next) : await this.addon.stream(next);
      if (generation !== this.playbackGeneration) return;
      let streamHost = 'unknown host';
      try { streamHost = new URL(stream.url).host; } catch { /* URL validation runs in AddonClient. */ }
      console.info(`[audio] Addon stream resolved from ${streamHost}; starting FFmpeg decoder.`);
      await this.startStream(stream.url, next, { startSeconds: startPositionMs / 1000 });
      if (generation !== this.playbackGeneration) return;
      await this.store.update((state) => {
        state.currentStartedAt = Date.now() - startPositionMs;
        state.currentPausedAt = null;
        state.currentPositionMs = startPositionMs;
      });
      if (resumePaused) await this.pause({ syncParty: false });
      this.notifyPlaybackUpdate();
      if (partyInbound) {
        console.info(`[party] Relaying BitChord party playback into Discord: ${trackLabel(next)}.`);
      } else {
        this.partyTrackIdentity = null;
        this.loadedPartyTrackIdentity = null;
        this.party.syncTrack(next, 0);
        this.party.syncQueue();
      }
    } catch (error) {
      if (generation !== this.playbackGeneration) return;
      console.error(`[audio] Could not play ${trackLabel(next)}: ${error.message}`);
      await this.store.update((state) => {
        state.current = null;
        state.currentStartedAt = null;
        state.currentPausedAt = null;
      });
      this.notifyPlaybackUpdate();
    } finally {
      if (this.startingGeneration === generation) {
        this.starting = false;
        this.startingGeneration = null;
      }
    }
    if (generation === this.playbackGeneration &&
        this.player.state.status === AudioPlayerStatus.Idle && this.store.state.queue.length) {
      await this.playNext();
    } else if (generation === this.playbackGeneration) {
      void this.refreshAutoMix();
    }
  }

  async recoverCurrentPlayback() {
    const current = this.store.state.current;
    if (!current) {
      this.stopPlayer();
      await this.playNext();
      return false;
    }
    const positionMs = this.getCurrentPositionMs();
    this.stopPlayer();
    await this.store.update((state) => {
      if (state.current?.id === current.id) state.currentPositionMs = positionMs;
    });
    let lastError = null;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const stream = await this.addon.stream(current);
        if (!stream?.url) throw new Error('The addon did not return a replacement stream.');
        await this.startStream(stream.url, current, { startSeconds: positionMs / 1000 });
        await this.store.update((state) => {
          if (state.current?.id !== current.id) return;
          state.currentStartedAt = Date.now() - positionMs;
          state.currentPausedAt = null;
          state.currentPositionMs = positionMs;
        });
        this.notifyPlaybackUpdate();
        console.info('[audio] Resumed the current track after a player error at ' +
          (positionMs / 1000).toFixed(1) + 's.');
        void this.refreshAutoMix();
        return true;
      } catch (error) {
        lastError = error;
        console.warn('[audio] Current-track recovery attempt ' + (attempt + 1) +
          '/2 failed: ' + sanitizeText(error?.message || error, 180));
      }
    }
    await this.store.update((state) => {
      if (state.current?.id !== current.id) return;
      state.history = [...(state.history || []), current].slice(-30);
      state.current = null;
      state.currentStartedAt = null;
      state.currentPausedAt = null;
      state.currentPositionMs = null;
    });
    console.error('[audio] Could not restore ' + trackLabel(current) + ': ' +
      sanitizeText(lastError?.message || lastError || 'unknown error', 180));
    this.notifyPlaybackUpdate();
    await this.playNext();
    return false;
  }

  isLiveStreamCurrent(context) {
    return Boolean(context && this.liveStream === context &&
      context.generation === this.playbackGeneration &&
      this.store.state.current?.id === context.track?.id);
  }

  getLivePlaybackPosition(context) {
    const playedMs = Number(this.player?.state?.playbackDuration);
    if (Number.isFinite(playedMs) && playedMs >= 0) {
      return Math.max(context.trackStartSeconds || 0, (context.trackStartSeconds || 0) + playedMs / 1000);
    }
    const startedAt = Number(this.store.state.currentStartedAt) || context.startedAt || Date.now();
    const pauseAt = Number(this.store.state.currentPausedAt) || Date.now();
    return Math.max(context.trackStartSeconds || 0, (pauseAt - startedAt) / 1000);
  }

  async attachTrackDecoder(context, url, decoderStartSeconds, { bufferTimeoutMs = 12000 } = {}) {
    const child = spawn(this.ffmpeg, buildFfmpegAudioArgs(url, { startSeconds: decoderStartSeconds }), {
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    });
    context.process = child;
    this.currentProcess = child;

    child.stderr.on('data', (data) => {
      const message = sanitizeText(data.toString(), 260);
      if (message) console.warn(`[ffmpeg] ${message}`);
    });
    child.once('error', (error) => {
      console.warn('[ffmpeg] Decoder process error: ' + sanitizeText(error?.message || error, 180));
    });
    child.once('spawn', () => {
      console.info(`[ffmpeg] Decoder process started (pid=${child.pid ?? 'unknown'}).`);
    });
    child.once('close', (code, signal) => {
      if (child.intentionalAutoMixHandoff && signal === 'SIGKILL') {
        console.info('[ffmpeg] Previous decoder stopped after AutoMix took over.');
        return;
      }
      if (!this.isLiveStreamCurrent(context) || context.process !== child) return;
      context.process = null;
      if (this.currentProcess === child) this.currentProcess = null;
      if (!context.started) return;

      const position = this.getLivePlaybackPosition(context);
      const duration = Number(context.track?.duration);
      const endedNaturally = code === 0 &&
        (!Number.isFinite(duration) || duration <= 0 || position >= duration - 1.5);
      if (endedNaturally) {
        console.info('[ffmpeg] Track decoder reached the end of the audio stream.');
        if (this.liveStream === context) this.liveStream = null;
        if (!context.mixer.destroyed && !context.mixer.writableEnded) context.mixer.end();
        return;
      }

      const detail = 'code=' + (code ?? 'null') + ', signal=' + (signal || 'none');
      console.warn('[ffmpeg] Stream ended before the track completed (' + detail + '); attempting live recovery.');
      if (context.repairing) {
        context.repairPending = true;
        return;
      }
      void this.repairLiveStream(context, detail);
    });

    let initialBuffer;
    try {
      initialBuffer = await waitForBufferedAudio(child, {
        targetBytes: STREAM_PREBUFFER_BYTES,
        timeoutMs: bufferTimeoutMs,
        label: 'FFmpeg',
      });
    } catch (error) {
      if (context.process === child) context.process = null;
      if (this.currentProcess === child) this.currentProcess = null;
      if (!child.killed && child.exitCode == null) child.kill('SIGKILL');
      throw error;
    }

    if (!this.isLiveStreamCurrent(context) || context.process !== child) {
      if (!child.killed && child.exitCode == null) child.kill('SIGKILL');
      throw new Error('The audio decoder was superseded before its buffer was ready.');
    }

    context.mixer.write(initialBuffer);
    child.stdout.pipe(context.mixer, { end: false });
    context.url = url;
    return child;
  }

  async repairLiveStream(context, reason = 'stream interruption') {
    if (!this.isLiveStreamCurrent(context)) return false;
    if (context.repairing) {
      context.repairPending = true;
      return false;
    }

    context.repairing = true;
    context.repairCycles = (context.repairCycles || 0) + 1;
    if (context.repairCycles > 5) {
      console.error('[audio] Repeated live stream failures exceeded the repair limit for ' + trackLabel(context.track) + '.');
      if (!context.mixer.destroyed && !context.mixer.writableEnded) context.mixer.end();
      this.liveStream = null;
      return false;
    }
    const maxAttempts = 2;
    let lastError = reason;
    try {
      for (let attempt = 0; attempt < maxAttempts; attempt++) {
        if (!this.isLiveStreamCurrent(context)) return false;
        await new Promise((resolve) => setTimeout(resolve, [180, 420][attempt]));
        if (!this.isLiveStreamCurrent(context)) return false;

        try {
          // Ask the addon for a fresh signed URL after the decoder has failed.
          const fresh = await this.addon.stream(context.track, { timeoutMs: 1500, maxRetries: 0, maxSources: 2, includeCatalogFallback: false });
          if (!fresh?.url) throw new Error('The addon did not return a replacement audio URL.');

          // Append replacement PCM after the frames already queued in the mixer.
          const queuedBytes = Math.max(0, Number(context.mixer.readableLength) || 0) +
            Math.max(0, Number(context.mixer.writableLength) || 0);
          const startAt = this.getLivePlaybackPosition(context) + queuedBytes / PCM_BYTES_PER_SECOND;
          await this.attachTrackDecoder(context, fresh.url, startAt, { bufferTimeoutMs: 4000 });
          console.info('[audio] Live stream repaired for ' + trackLabel(context.track) +
            ' at ' + startAt.toFixed(2) + 's.');

          if (context.repairPending) {
            context.repairPending = false;
            queueMicrotask(() => void this.repairLiveStream(context, 'decoder ended during recovery'));
          }
          return true;
        } catch (error) {
          lastError = error;
          console.warn('[audio] Live stream recovery attempt ' + (attempt + 1) + '/' +
            maxAttempts + ' failed: ' + sanitizeText(error?.message || error, 180));
        }
      }
    } finally {
      context.repairing = false;
    }

    if (this.isLiveStreamCurrent(context)) {
      console.error('[audio] Live recovery exhausted for ' + trackLabel(context.track) +
        ': ' + sanitizeText(lastError?.message || lastError, 180));
      if (!context.mixer.destroyed && !context.mixer.writableEnded) context.mixer.end();
      this.liveStream = null;
    }
    return false;
  }

  async startStream(url, track, { startSeconds = 0 } = {}) {
    const mixer = this.createPcmMixer();
    if (this.pendingPartyTail?.length) {
      mixer.enqueueEchoTail(this.pendingPartyTail);
      this.pendingPartyTail = null;
    }
    this.mixer = mixer;
    const resource = createAudioResource(mixer, {
      inputType: StreamType.Raw,
      metadata: track,
    });
    const normalizedStart = Math.max(0, Number(startSeconds) || 0);
    const context = {
      track,
      mixer,
      resource,
      url,
      trackStartSeconds: normalizedStart,
      startedAt: Date.now() - normalizedStart * 1000,
      generation: this.playbackGeneration,
      process: null,
      repairing: false,
      repairPending: false,
      started: false,
      repairCycles: 0,
    };
    this.liveStream = context;

    try {
      await this.attachTrackDecoder(context, url, normalizedStart);
      if (!this.isLiveStreamCurrent(context)) throw new Error('The audio stream was superseded before playback started.');
      this.player.play(resource);
      context.started = true;
      console.info('[audio] Buffered PCM stream ready: ' + trackLabel(track) +
        ' (' + formatDuration(track.duration) + '; ' + STREAM_PREBUFFER_BYTES + ' bytes prebuffered).');
    } catch (error) {
      if (context.process && !context.process.killed && context.process.exitCode == null) {
        context.process.kill('SIGKILL');
      }
      if (this.liveStream === context) this.liveStream = null;
      if (this.currentProcess === context.process) this.currentProcess = null;
      if (this.mixer === mixer) this.mixer = null;
      if (!mixer.destroyed) mixer.destroy();
      throw error;
    }
  }


  clearAutoMixTimer() {
    this.autoMixGeneration += 1;
    if (this.autoMixTimer) clearTimeout(this.autoMixTimer);
    if (this.autoMixPrefetchTimer) clearTimeout(this.autoMixPrefetchTimer);
    this.autoMixTimer = null;
    this.autoMixPrefetchTimer = null;
  }

  clearPartyAutoMixRefresh() {
    if (this.partyAutoMixRefreshTimer) clearTimeout(this.partyAutoMixRefreshTimer);
    this.partyAutoMixRefreshTimer = null;
    this.partyAutoMixRefreshKey = null;
  }

  schedulePartyAutoMixRefresh(prepareKey, secondsRemaining) {
    if (!Number.isFinite(secondsRemaining) || secondsRemaining <= 35) {
      this.clearPartyAutoMixRefresh();
      return;
    }
    if (this.partyAutoMixRefreshTimer) clearTimeout(this.partyAutoMixRefreshTimer);
    this.partyAutoMixRefreshTimer = null;
    this.partyAutoMixRefreshKey = prepareKey;
    const delay = Math.max(1000, (secondsRemaining - 35) * 1000);
    this.partyAutoMixRefreshTimer = setTimeout(() => {
      this.partyAutoMixRefreshTimer = null;
      this.partyAutoMixRefreshKey = null;
      if (!this.party?.current || this.store.state.current?.id == null) return;
      this.partyAutoMixPreparedKey = null;
      this.preparedPartyTrack = null;
      void this.refreshAutoMix().catch((error) => {
        console.warn('[automix] Could not refresh the BitChord preload: ' + error.message);
      });
    }, delay);
    this.partyAutoMixRefreshTimer.unref?.();
  }

  async refreshAutoMix() {
    const partyMode = Boolean(this.party?.current);
    if (!partyMode || this.autoMixTimer) this.clearAutoMixTimer();
    if (!partyMode) this.clearPartyAutoMixRefresh();
    const generation = this.autoMixGeneration;
    const outgoing = this.store.state.current;
    const repeatMode = this.store.state.loopMode === 'track';
    const beatAnalysisAvailable = Boolean(this.autoMix?.available);
    if ((!beatAnalysisAvailable && (!repeatMode || partyMode)) || !outgoing ||
        this.store.state.currentPausedAt || this.speakingDirect ||
        ![AudioPlayerStatus.Playing, AudioPlayerStatus.Buffering].includes(this.player.state.status)) {
      return false;
    }

    // In a BitChord party, the party server remains the timing authority.
    // Resolve and analyze the next remote queue item while this song plays;
    // the cached URL is then reused when the server announces that item.
    if (this.party?.current) {
      const remoteNext = partyQueueUpcomingTracks(this.party.current.queue)?.[0];
      if (!remoteNext?.title) {
        this.clearPartyAutoMixRefresh();
        this.partyAutoMixPreparedKey = null;
        this.preparedPartyTrack = null;
        return false;
      }
      const partyCode = this.party.current.code;
      const queueSeq = Number(this.party.current.queue?.seq) || 0;
      const prepareKey = [partyCode, queueSeq, outgoing.id, remoteNext.id].join(':');
      const startedAt = Number(this.store.state.currentStartedAt) || 0;
      const remaining = Number(outgoing.duration) > 0 && startedAt
        ? Number(outgoing.duration) - Math.max(0, (Date.now() - startedAt) / 1000)
        : 0;
      if (this.partyAutoMixPreparedKey === prepareKey) {
        this.schedulePartyAutoMixRefresh(prepareKey, remaining);
        return false;
      }
      if (this.partyAutoMixPreparingKey === prepareKey) return false;

      this.partyAutoMixPreparingKey = prepareKey;
      try {
        const incoming = await this.addon.findMatchingTrack(
          remoteNext.title,
          remoteNext.artist || '',
          { durationMs: Math.max(0, Number(remoteNext.duration) || 0) * 1000 },
        );
        if (generation !== this.autoMixGeneration ||
            this.store.state.current?.id !== outgoing.id ||
            this.party?.current?.code !== partyCode ||
            partyQueueUpcomingTracks(this.party.current.queue)?.[0]?.id !== remoteNext.id) return false;

        // The shared session owns its playback clock, so beat-matched analysis
        // cannot change its timing. Resolve/cache the next stream only; running
        // sample decodes and ONNX inference here can starve the live decoder.
        const stream = await this.autoMix.getStream(incoming);
        if (generation !== this.autoMixGeneration ||
            this.store.state.current?.id !== outgoing.id ||
            this.party?.current?.code !== partyCode ||
            partyQueueUpcomingTracks(this.party.current.queue)?.[0]?.id !== remoteNext.id) return false;
        this.partyAutoMixPreparedKey = prepareKey;
        this.schedulePartyAutoMixRefresh(prepareKey, remaining);
        this.preparedPartyTrack = {
          partyCode,
          remoteVideoId: remoteNext.id,
          track: incoming,
          plan: null,
        };
        console.info('[automix] Preloaded the next party track: ' + trackLabel(incoming) +
          '. Beat analysis is skipped during shared playback to protect audio continuity.');
        return Boolean(stream);
      } catch (error) {
        console.warn('[automix] Could not preload the BitChord next track: ' +
          sanitizeText(error?.message || error, 180));
        return false;
      } finally {
        if (this.partyAutoMixPreparingKey === prepareKey) this.partyAutoMixPreparingKey = null;
      }
    }

    this.partyAutoMixPreparedKey = null;
    this.preparedPartyTrack = null;
    const incoming = this.store.state.loopMode === 'track' ? outgoing : this.store.state.queue?.[0];
    const startedAt = Number(this.store.state.currentStartedAt) || 0;
    if (!incoming || !startedAt || incoming._partyInbound || outgoing._partyInbound ||
        this.mixer?.current || this.mixer?.speech?.length) return false;

    // The outgoing and incoming source are identical in track-repeat mode.
    // Do not wait for two 30-second analysis passes before scheduling it.
    const repeatingCurrent = isCurrentTrackRepeat(this.store.state, outgoing, incoming);
    const plan = repeatingCurrent
      ? buildTrackRepeatFallbackPlan(outgoing)
      : beatAnalysisAvailable ? await this.autoMix.plan(outgoing, incoming) : null;
    if (generation !== this.autoMixGeneration ||
        this.store.state.current?.id !== outgoing.id ||
        !isAutoMixIncomingValid(this.store.state, outgoing, incoming) ||
        this.store.state.currentPausedAt || this.party?.current ||
        ![AudioPlayerStatus.Playing, AudioPlayerStatus.Buffering].includes(this.player.state.status) ||
        this.speakingDirect || this.mixer?.current || this.mixer?.speech?.length) return false;
    if (!plan) {
      const detail = this.autoMix?.lastError?.message
        ? ' Analysis issue: ' + sanitizeText(this.autoMix.lastError.message, 160)
        : ' Beat confidence, tempo compatibility, or harmonic compatibility did not meet the transition thresholds.';
      console.info('[automix] No safe overlap plan for ' + trackLabel(outgoing) +
        ' → ' + trackLabel(incoming) + '.' + detail + ' Normal track-end playback will be used.');
      return false;
    }

    const elapsed = Math.max(0, (Date.now() - startedAt) / 1000);
    const delayMs = Math.max(0, (plan.mixStart - elapsed) * 1000);

    // Refresh expiring signed URLs 30 seconds before handoff. Initial analysis
    // may finish several minutes before the planned transition.
    if (this.autoMix?.getStream) {
      const prefetchDelayMs = Math.max(0, delayMs - 30000);
      this.autoMixPrefetchTimer = setTimeout(() => {
        this.autoMixPrefetchTimer = null;
        if (generation !== this.autoMixGeneration ||
            this.store.state.current?.id !== outgoing.id ||
            !isAutoMixIncomingValid(this.store.state, outgoing, incoming) ||
            this.store.state.currentPausedAt || this.party?.current) return;
        Promise.all([
          this.autoMix.getStream(outgoing),
          this.autoMix.getStream(incoming),
        ]).catch((error) => {
          console.warn('[automix] Stream prefetch failed; handoff will retry: ' +
            sanitizeText(error?.message || error, 160));
        });
      }, prefetchDelayMs);
      this.autoMixPrefetchTimer.unref?.();
    }

    this.autoMixTimer = setTimeout(() => {
      this.autoMixTimer = null;
      void this.beginAutoMixTransition(plan, outgoing, incoming, generation).catch((error) => {
        console.warn('[automix] Beat-matched transition skipped: ' +
          sanitizeText(error?.message || error, 200));
      });
    }, delayMs);
    this.autoMixTimer.unref?.();
    console.info('[automix] Planned ' + plan.fadeSeconds.toFixed(1) +
      's ' + (plan.fallback === 'same-track-repeat' ? 'same-track repeat crossfade' : 'beat-aligned overlap') +
      ' at ' + plan.mixStart.toFixed(1) +
      's | ' + (plan.outgoingKey || 'unknown key') + ' → ' +
      (plan.incomingKey || 'unknown key') +
      ' | stretch ' + plan.tempoRatio.toFixed(3) +
      (plan.vocalClash ? ' | vocal overlap treatment enabled' : '') +
      (plan.fallback === 'same-track-repeat'
        ? ' | identical source; tempo correction is unnecessary'
        : plan.lyricMix?.status === 'matched'
          ? ' | lyric mix ' + plan.lyricMix.style + ' | ' +
            plan.lyricMix.sharedWordCount + ' shared words, ' +
            plan.lyricMix.outgoingUniqueWordCount + '/' +
            plan.lyricMix.incomingUniqueWordCount + ' distinct'
          : ' | syllable lyrics unavailable; using beat/key plan') + '.');
    return true;
  }

  clearAutoMixTempoReset() {
    if (this.autoMixTempoResetTimer) clearTimeout(this.autoMixTempoResetTimer);
    this.autoMixTempoResetTimer = null;
    this.autoMixTempoReset = null;
  }

  armAutoMixTempoReset() {
    const reset = this.autoMixTempoReset;
    if (!reset || reset.remainingMs <= 0) {
      if (reset) void this.applyAutoMixTempoReset(reset);
      return;
    }
    reset.startedAt = Date.now();
    this.autoMixTempoResetTimer = setTimeout(() => {
      this.autoMixTempoResetTimer = null;
      const active = this.autoMixTempoReset;
      if (active) {
        active.remainingMs = 0;
        void this.applyAutoMixTempoReset(active);
      }
    }, reset.remainingMs);
    this.autoMixTempoResetTimer.unref?.();
  }

  async applyAutoMixTempoReset(reset) {
    if (this.autoMixTempoReset !== reset) return;
    this.autoMixTempoReset = null;
    if (this.store.state.current?.id !== reset.trackId) return;
    await this.store.update((state) => {
      if (state.current?.id === reset.trackId && Number(state.currentStartedAt)) {
        state.currentStartedAt -= reset.extraMs;
      }
    });
    this.notifyPlaybackUpdate();
  }

  freezeAutoMixTempoReset() {
    const reset = this.autoMixTempoReset;
    if (!reset || !this.autoMixTempoResetTimer) return;
    clearTimeout(this.autoMixTempoResetTimer);
    this.autoMixTempoResetTimer = null;
    reset.remainingMs = Math.max(0, reset.remainingMs - (Date.now() - reset.startedAt));
  }

  scheduleAutoMixTempoReset(trackId, durationMs, extraMs) {
    this.clearAutoMixTempoReset();
    if (Math.abs(extraMs) < 20) return;
    this.autoMixTempoReset = {
      trackId,
      remainingMs: Math.max(0, durationMs),
      extraMs,
      startedAt: 0,
    };
    this.armAutoMixTempoReset();
  }

  resumeAutoMixTempoReset() {
    if (this.autoMixTempoReset && !this.autoMixTempoResetTimer) this.armAutoMixTempoReset();
  }

  async beginAutoMixTransition(plan, outgoing, incoming, generation) {
    if (generation !== this.autoMixGeneration || this.party?.current ||
        this.store.state.current?.id !== outgoing.id ||
        !isAutoMixIncomingValid(this.store.state, outgoing, incoming) ||
        this.store.state.currentPausedAt ||
        ![AudioPlayerStatus.Playing, AudioPlayerStatus.Buffering].includes(this.player.state.status)) return false;

    // Resolve both signed source URLs before taking the handoff position. The
    // current FFmpeg decoder remains audible while these requests complete.
    const [outgoingStream, incomingStream] = await Promise.all([
      this.autoMix ? this.autoMix.getStream(outgoing) : this.addon.stream(outgoing),
      this.autoMix ? this.autoMix.getStream(incoming) : this.addon.stream(incoming),
    ]);
    if (!outgoingStream?.url || !incomingStream?.url ||
        generation !== this.autoMixGeneration ||
        this.store.state.current?.id !== outgoing.id ||
        !isAutoMixIncomingValid(this.store.state, outgoing, incoming) ||
        this.store.state.currentPausedAt || this.party?.current ||
        this.speakingDirect || this.mixer?.current || this.mixer?.speech?.length) return false;

    const startedAt = Number(this.store.state.currentStartedAt) || 0;
    const outgoingContext = this.liveStream;
    const currentPosition = outgoingContext && this.isLiveStreamCurrent(outgoingContext)
      ? this.getLivePlaybackPosition(outgoingContext)
      : Math.max(0, (Date.now() - startedAt) / 1000);
    const outgoingDuration = Number(outgoing.duration);
    const incomingDuration = Number(incoming.duration);
    const remaining = outgoingDuration - currentPosition;
    const elapsedAfterCue = Math.max(0, currentPosition - plan.mixStart);
    const cue = plan.incomingCue + elapsedAfterCue * plan.outgoingBpm / plan.incomingBpm;
    if (!Number.isFinite(remaining) || remaining < 1 || remaining > 24 ||
        !Number.isFinite(cue) || cue >= incomingDuration - 5 ||
        !Number.isFinite(currentPosition) || currentPosition >= outgoingDuration - 1) {
      console.info('[automix] Transition missed its handoff window for ' + trackLabel(outgoing) +
        ' (remaining ' + (Number.isFinite(remaining) ? remaining.toFixed(2) : 'unknown') +
        's, incoming cue ' + (Number.isFinite(cue) ? cue.toFixed(2) : 'unknown') +
        's). Natural track-end playback will continue.');
      return false;
    }

    const tempoRatio = Math.max(0.92, Math.min(1.08, Number(plan.tempoRatio) || 1));
    const filter = buildAutoMixFilterGraph({
      fadeSeconds: remaining,
      tempoRatio,
      vocalClash: Boolean(plan.vocalClash),
    });
    const args = [
      '-hide_banner', '-loglevel', 'error',
      '-reconnect', '1', '-reconnect_streamed', '1',
      '-reconnect_on_network_error', '1',
      '-reconnect_on_http_error', '429,500,502,503,504',
      '-reconnect_delay_max', '1', 
      '-rw_timeout', '1000000',
      '-threads', '1', '-ss', String(currentPosition), '-i', outgoingStream.url,
      '-reconnect', '1', '-reconnect_streamed', '1',
      '-reconnect_on_network_error', '1',
      '-reconnect_on_http_error', '429,500,502,503,504',
      '-reconnect_delay_max', '1', 
      '-rw_timeout', '1000000',
      '-threads', '1', '-ss', String(cue), '-i', incomingStream.url,
      '-filter_threads', '1', '-filter_complex_threads', '1',
      '-filter_complex', filter,
      '-map', '[mixed]',
      '-vn', '-sn', '-dn', '-ac', '2', '-ar', '48000',
      '-f', 's16le', 'pipe:1',
    ];
    const transitionSpawnedAt = Date.now();
    const process = spawn(this.ffmpeg, args, {
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    });
    process.stderr.on('data', (data) => {
      const message = sanitizeText(data.toString(), 260);
      if (message) console.warn('[automix/ffmpeg] ' + message);
    });
    process.on('error', (error) => console.warn('[automix/ffmpeg] Failed to start: ' + error.message));
    process.on('close', (code, signal) => {
      if (code !== 0 && this.currentProcess === process) {
        console.warn('[automix/ffmpeg] Transition decoder closed (code=' +
          (code ?? 'null') + ', signal=' + (signal || 'none') + ').');
      }
    });

    let transitionBuffer;
    try {
      transitionBuffer = await waitForBufferedAudio(process, {
        targetBytes: AUTOMIX_PREBUFFER_BYTES,
        timeoutMs: 10000,
        label: 'AutoMix FFmpeg transition',
      });
    } catch (error) {
      if (!process.killed && process.exitCode == null) process.kill('SIGKILL');
      throw error;
    }

    const actualPosition = outgoingContext && this.isLiveStreamCurrent(outgoingContext)
      ? this.getLivePlaybackPosition(outgoingContext)
      : Math.max(0, (Date.now() - startedAt) / 1000);
    const alignmentDrift = Math.max(0, actualPosition - currentPosition);
    const aligned = alignAutoMixPrebuffer(transitionBuffer, alignmentDrift);
    if (!aligned) {
      if (!process.killed && process.exitCode == null) process.kill('SIGKILL');
      console.info('[automix] Transition buffer arrived too late to align safely (' +
        Math.round((Date.now() - transitionSpawnedAt)) + 'ms setup; ' +
        Math.round(alignmentDrift * 1000) + 'ms playback drift). Keeping the original stream uninterrupted.');
      return false;
    }

    const alignedIncomingCue = cue + alignmentDrift * tempoRatio;
    const transitionRemaining = remaining - alignmentDrift;
    if (transitionRemaining < 1 || alignedIncomingCue >= incomingDuration - 5) {
      if (!process.killed && process.exitCode == null) process.kill('SIGKILL');
      console.info('[automix] Transition buffer alignment left too little safe overlap; natural track-end playback will continue.');
      return false;
    }

    if (generation !== this.autoMixGeneration ||
        this.store.state.current?.id !== outgoing.id ||
        !isAutoMixIncomingValid(this.store.state, outgoing, incoming) ||
        this.store.state.currentPausedAt || this.party?.current ||
        ![AudioPlayerStatus.Playing, AudioPlayerStatus.Buffering].includes(this.player.state.status) ||
        this.speakingDirect || this.mixer?.current || this.mixer?.speech?.length) {
      process.kill('SIGKILL');
      console.info('[automix] Transition canceled because playback, repeat mode, or the upcoming queue changed during decoder startup.');
      return false;
    }

    const mixer = this.createPcmMixer();
    mixer.write(aligned.buffer);
    process.stdout.pipe(mixer);
    const resource = createAudioResource(mixer, {
      inputType: StreamType.Raw,
      metadata: incoming,
    });
    const previousProcess = this.currentProcess;
    let applied = false;
    await this.store.update((state) => {
      if (generation !== this.autoMixGeneration ||
          state.current?.id !== outgoing.id || !isAutoMixIncomingValid(state, outgoing, incoming)) return;
      state.history = [...(state.history || []), state.current].slice(-30);
      if (!isCurrentTrackRepeat(state, outgoing, incoming)) state.queue.shift();
      state.current = incoming;
      state.currentStartedAt = Date.now() - Math.floor(alignedIncomingCue * 1000);
      state.currentPausedAt = null;
      state.currentPositionMs = Math.floor(alignedIncomingCue * 1000);
      applied = true;
    });
    if (!applied || generation !== this.autoMixGeneration ||
        this.store.state.current?.id !== incoming.id) {
      process.kill('SIGKILL');
      return false;
    }
    this.liveStream = null;
    this.currentProcess = process;
    this.mixer = mixer;
    this.player.play(resource);
    if (previousProcess && previousProcess !== process && !previousProcess.killed) {
      // AutoMix has already started the replacement crossfade process; this
      // SIGKILL is an intentional decoder handoff, not a playback failure.
      previousProcess.intentionalAutoMixHandoff = true;
      previousProcess.kill('SIGKILL');
    }
    this.notifyPlaybackUpdate();
    this.scheduleAutoMixTempoReset(incoming.id, transitionRemaining * 1000,
      (tempoRatio - 1) * transitionRemaining * 1000);
    console.info('[automix] Crossfading into ' + trackLabel(incoming) +
      ' at ' + alignedIncomingCue.toFixed(1) + 's; outgoing tail ' + transitionRemaining.toFixed(1) +
      's; PCM prebuffer ' + Math.round(aligned.buffer.length / PCM_BYTES_PER_SECOND * 1000) +
      'ms; alignment correction ' + Math.round(alignmentDrift * 1000) + 'ms; tempo stretch ' + tempoRatio.toFixed(3) + '.');
    void this.refreshAutoMix();
    return true;
  }

  stopProcess() {
    const process = this.currentProcess;
    const liveStream = this.liveStream;
    this.liveStream = null;
    if (liveStream) liveStream.cancelled = true;
    this.currentProcess = null;
    this.mixer = null;
    if (process && !process.killed) process.kill('SIGKILL');
  }

  stopPlayer() {
    this.clearAutoMixTimer();
    this.clearPartyAutoMixRefresh();
    this.clearAutoMixTempoReset();
    this.playbackGeneration += 1;
    if (this.player.state.status !== AudioPlayerStatus.Idle) this.suppressIdle = true;
    this.stopProcess();
    this.player.stop(true);
  }

  async pause({ syncParty = true } = {}) {
    const changed = this.player.pause();
    if (changed) {
      const positionMs = this.getCurrentPositionMs();
      await this.store.update((state) => {
        state.currentPausedAt = Date.now();
        state.currentPositionMs = positionMs;
      });
      if (syncParty) this.party.control('pause');
      this.clearAutoMixTimer();
      this.freezeAutoMixTempoReset();
      this.notifyPlaybackUpdate();
    }
    return changed;
  }

  async resume({ syncParty = true } = {}) {
    const changed = this.player.unpause();
    if (changed) {
      await this.store.update((state) => {
        const pausedAt = Number(state.currentPausedAt) || 0;
        if (pausedAt && Number(state.currentStartedAt)) {
          state.currentStartedAt += Math.max(0, Date.now() - pausedAt);
        }
        state.currentPausedAt = null;
      });
      if (syncParty) this.party.control('play');
      this.resumeAutoMixTempoReset();
      this.notifyPlaybackUpdate();
      void this.refreshAutoMix();
    }
    return changed;
  }

  async skip() {
    if (!this.store.state.current && !this.store.state.queue.length) return false;
    this.party.control('next');
    const oldCurrent = this.store.state.current;
    await this.store.update((state) => {
      if (oldCurrent) state.history = [...(state.history || []), oldCurrent].slice(-30);
      state.current = null;
      state.currentStartedAt = null;
      state.currentPausedAt = null;
      state.currentPositionMs = null;
    });
    this.stopPlayer();
    await this.playNext();
    this.notifyPlaybackUpdate();
    return true;
  }

  async previous() {
    const prior = this.store.state.history?.at(-1);
    if (!prior) return false;
    await this.store.update((state) => {
      if (state.current) state.queue.unshift(state.current);
      state.queue.unshift(prior);
      state.current = null;
      state.currentStartedAt = null;
      state.currentPausedAt = null;
      state.currentPositionMs = null;
      state.history = (state.history || []).slice(0, -1);
    });
    this.stopPlayer();
    await this.playNext();
    this.notifyPlaybackUpdate();
    this.party.control('previous');
    return true;
  }

  async stop() {
    this.stopPlayer();
    await this.store.update((state) => {
      state.current = null;
      state.queue = [];
      state.currentStartedAt = null;
      state.currentPausedAt = null;
      state.currentPositionMs = null;
    });
    this.notifyPlaybackUpdate();
    this.party.control('pause');
    this.party.control('queueClear');
  }

  async resetPlaybackState() {
    this.stopPlayer();
    await this.store.update((state) => {
      state.current = null;
      state.queue = [];
      state.history = [];
      state.loopMode = 'off';
      state.currentStartedAt = null;
      state.currentPausedAt = null;
      state.currentPositionMs = null;
    });
    this.notifyPlaybackUpdate();
    this.party.control('pause');
    this.party.control('queueClear');
  }

  async replay() {
    const current = this.store.state.current;
    if (!current) return false;
    this.stopPlayer();
    await this.store.update((state) => {
      state.queue.unshift(current);
      state.current = null;
      state.currentStartedAt = null;
      state.currentPausedAt = null;
      state.currentPositionMs = null;
    });
    await this.playNext();
    return true;
  }

  async seek(seconds, { syncParty = true } = {}) {
    const current = this.store.state.current;
    if (!current || !Number.isFinite(seconds) || seconds < 0) return false;
    // The live stream is restarted at the requested offset. Some signed streams
    // do not support seeking; in that case FFmpeg returns an error and playback
    // continues through the regular error/queue path.
    this.stopPlayer();
    await this.startStreamAt(seconds, current);
    await this.store.update((state) => {
      state.currentStartedAt = Date.now() - Math.floor(seconds * 1000);
      state.currentPausedAt = null;
      state.currentPositionMs = Math.floor(seconds * 1000);
    });
    this.notifyPlaybackUpdate();
    if (syncParty) this.party.control('seek', { positionMs: Math.floor(seconds * 1000) });
    void this.refreshAutoMix();
    return true;
  }

  async startStreamAt(seconds, track) {
    const stream = await this.addon.stream(track);
    return this.startStream(stream.url, track, { startSeconds: seconds });
  }

  async setLoop(mode) {
    await this.store.update((state) => { state.loopMode = mode; });
    // Repeat mode changes the identity of AutoMix's incoming track. Rebuild
    // the plan immediately instead of waiting for the current track to end.
    void this.refreshAutoMix().catch((error) => {
      console.warn('[automix] Could not refresh after changing repeat mode: ' +
        sanitizeText(error?.message || error, 180));
    });
  }

  async removeQueue(index) {
    if (!Number.isInteger(index) || index < 1 || index > this.store.state.queue.length) return false;
    const [removed] = this.store.state.queue.splice(index - 1, 1);
    await this.store.save();
    this.party.control('queueRemove', { videoId: String(removed.id || ''), index: index - 1 });
    if (index === 1) void this.refreshAutoMix();
    return removed;
  }

  async clearQueue() {
    this.clearAutoMixTimer();
    await this.store.update((state) => { state.queue = []; });
    this.party.control('queueClear');
  }

  async moveQueue(from, to) {
    const queue = this.store.state.queue;
    if (![from, to].every(Number.isInteger) || from < 1 || to < 1 || from > queue.length || to > queue.length) return false;
    const [item] = queue.splice(from - 1, 1);
    queue.splice(to - 1, 0, item);
    await this.store.save();
    this.party.control('queueMove', { fromIndex: from - 1, toIndex: to - 1, videoId: String(item.id || '') });
    void this.refreshAutoMix();
    return true;
  }

  async announce(text) {
    if (!this.config.ttsEnabled || !text) return false;
    this.ttsQueue = this.ttsQueue.then(() => this._announce(text)).catch((error) => {
      console.warn(`[tts] Speech unavailable: ${error.message}`);
      return false;
    });
    return this.ttsQueue;
  }

  async _announce(text) {
    const speechWav = await this.synthesize(text);
    if (!speechWav?.length) return false;
    const speechPcm = wavToDiscordPcm(speechWav);
    if (!speechPcm.length) return false;

    const status = this.player.state.status;
    if (this.speakingDirect && status !== AudioPlayerStatus.Idle) {
      this.pendingSpeech.push(speechPcm);
      return true;
    }
    if (this.mixer && status !== AudioPlayerStatus.Idle) {
      this.mixer.enqueue(speechPcm);
      return true;
    }
    if (status === AudioPlayerStatus.Idle) {
      this.speakingDirect = true;
      this.player.play(createAudioResource(Readable.from([speechPcm]), { inputType: StreamType.Raw }));
      return true;
    }
    return false;
  }

  async synthesize(text) {
    // text2wav bundles eSpeak NG as JavaScript/WebAssembly. FadeHost does
    // not need a separately installed espeak-ng executable.
    const wav = await text2wav(String(text).slice(0, 240), { voice: 'en-us', speed: 165 });
    return Buffer.from(wav);
  }
}
