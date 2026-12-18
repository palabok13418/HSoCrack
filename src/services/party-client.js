import WebSocket from 'ws';
import { uuid, sleep, sanitizeText } from '../utils.js';

export function partyCapacityForVoiceChannel(channel) {
  const participantCount = Number(channel?.members?.size);
  if (!Number.isSafeInteger(participantCount) || participantCount < 1) {
    throw new Error('Could not read the current participant count in the configured Discord voice channel. Make sure the bot is connected and try again.');
  }
  // VoiceChannel.members includes HSoCrack itself, which also occupies one
  // BitChord device slot as the party host. BitChord accepts 2–10 members.
  return Math.min(10, Math.max(2, participantCount));
}

export class BitChordPartyClient {
  constructor({ server, appId, store }) {
    this.server = server.replace(/\/$/, '');
    this.appId = appId;
    this.store = store;
    this.socket = null;
    this.pingTimer = null;
    this.reconnectTimer = null;
    this.reconnectDelay = 1000;
    this.stopping = false;
    this.onPlayback = null;
    this.lastPlaybackSeqByParty = new Map();
  }

  get current() { return this.store.state.party; }

  async create({ maxMembers = 5 } = {}) {
    if (this.current?.code && this.current?.token) {
      return { ...this.current, alreadyExisted: true };
    }
    if (!Number.isInteger(maxMembers) || maxMembers < 2 || maxMembers > 10) {
      throw new Error('BitChord party capacity must be a whole number between 2 and 10.');
    }
    const request = {
      userId: `discord-app:${this.appId}`,
      deviceId: this.store.state.deviceId || uuid(),
      displayName: 'BitChord Discord Bot',
      avatarUrl: '',
      maxMembers,
    };
    const response = await fetch(`${this.server}/api/parties`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'accept': 'application/json' },
      body: JSON.stringify(request),
      signal: AbortSignal.timeout(60000),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.code || !data.token) {
      throw new Error(sanitizeText(data.message || data.error || `BitChord party server returned HTTP ${response.status}.`, 220));
    }
    const party = {
      code: String(data.code),
      token: String(data.token),
      createdAt: Date.now(),
      server: this.server,
      inviteUrl: `${this.server}/invite/${encodeURIComponent(data.code)}`,
      ownMemberId: data.you?.memberId || data.you?.id || '',
      members: Array.isArray(data.party?.members) ? data.party.members : [],
      maxMembers: Number.isInteger(data.party?.maxMembers) ? data.party.maxMembers : maxMembers,
    };
    await this.store.update((state) => { state.party = party; });
    this.lastPlaybackSeqByParty.delete(party.code);
    this.stopping = false;
    this.connect();
    return { ...party, alreadyExisted: false };
  }

  async reconnectOwnParty() {
    const party = this.current;
    if (!party?.code || !party?.token) return false;

    // Party rooms live in the server's memory. A backend restart can invalidate
    // a saved code/token, so validate it before retrying the WebSocket forever.
    let response;
    try {
      response = await fetch(`${this.server}/api/parties/${encodeURIComponent(party.code)}`, {
        headers: { accept: 'application/json', authorization: `Bearer ${party.token}` },
        signal: AbortSignal.timeout(10000),
      });
    } catch (error) {
      console.warn(`[party] Could not validate saved party ${party.code}: ${sanitizeText(error.message, 160)}; attempting its WebSocket reconnect.`);
      this.stopping = false;
      this.connect();
      return true;
    }
    if (response.status === 404 || response.status === 401) {
      console.warn(`[party] Saved party ${party.code} is no longer valid (HTTP ${response.status}); clearing the stale session. Use /party create to start a new one.`);
      await this.store.update((state) => {
        if (state.party?.code === party.code) state.party = null;
      });
      return false;
    }
    if (!response.ok) {
      console.warn(`[party] Could not validate saved party ${party.code}: HTTP ${response.status}; keeping the saved session and attempting reconnect.`);
    }

    // This reconnects only the membership returned by this bot's own create call.
    this.stopping = false;
    this.connect();
    return true;
  }

  connect() {
    const party = this.current;
    if (!party?.code || !party?.token || this.stopping) return;
    if (this.socket && [WebSocket.OPEN, WebSocket.CONNECTING].includes(this.socket.readyState)) return;
    const wsBase = this.server.replace(/^http:/i, 'ws:').replace(/^https:/i, 'wss:');
    const socket = new WebSocket(`${wsBase}/ws/parties/${encodeURIComponent(party.code)}`, {
      headers: { authorization: `Bearer ${party.token}` },
      handshakeTimeout: 12000,
    });
    this.socket = socket;
    socket.on('open', () => {
      this.reconnectDelay = 1000;
      clearInterval(this.pingTimer);
      this.pingTimer = setInterval(() => {
        if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ type: 'ping', clientMs: Date.now() }));
      }, 20000);
      socket.send(JSON.stringify({ type: 'sync' }));
      this.syncSnapshot();
      console.info(`[party] Connected to bot-created party ${party.code}.`);
    });
    socket.on('message', (raw) => {
      try {
        const frame = JSON.parse(raw.toString());
        this.handleFrame(frame, party.code);
      } catch { /* Ignore malformed server frames. */ }
    });
    socket.on('error', (error) => console.warn(`[party] WebSocket error: ${error.message}`));
    socket.on('close', () => {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
      if (this.socket === socket) this.socket = null;
      if (!this.stopping && this.current?.code) {
        const delay = this.reconnectDelay;
        this.reconnectDelay = Math.min(this.reconnectDelay * 2, 30000);
        clearTimeout(this.reconnectTimer);
        this.reconnectTimer = setTimeout(() => this.connect(), delay);
      }
    });
  }

  handleFrame(frame, partyCode = this.current?.code) {
    if (frame.type === 'welcome' && Array.isArray(frame.party?.members)) {
      const members = frame.party.members;
      void this.store.update((state) => {
        if (state.party?.code === partyCode) state.party.members = members;
      });
      this.forwardPlayback(frame.party.playback, partyCode);
      return;
    }

    if (frame.type === 'members' && Array.isArray(frame.members)) {
      void this.store.update((state) => {
        if (state.party?.code === partyCode) state.party.members = frame.members;
      });
      return;
    }

    if (frame.type === 'state') {
      this.forwardPlayback(frame.playback, partyCode);
      return;
    }

    if (frame.type === 'error') {
      console.warn(`[party] Server error: ${sanitizeText(frame.message || frame.error, 150)}`);
    }
    if (frame.type === 'bye') {
      console.warn('[party] The BitChord party server ended this membership.');
    }
  }

  forwardPlayback(playback, partyCode) {
    const sequence = Number(playback?.seq);
    if (!Number.isSafeInteger(sequence) || sequence < 0 || !playback?.track?.videoId) return false;

    const previous = this.lastPlaybackSeqByParty.get(partyCode) ?? -1;
    if (sequence <= previous) return false;
    this.lastPlaybackSeqByParty.set(partyCode, sequence);

    const ownMemberId = this.current?.ownMemberId;
    if (ownMemberId && (playback.updatedBy === ownMemberId ||
        (!playback.updatedBy && playback.startedBy === ownMemberId))) {
      return false;
    }

    try {
      Promise.resolve(this.onPlayback?.(playback)).catch((error) => {
        console.warn(`[party] Could not relay party playback to Discord: ${sanitizeText(error.message, 180)}`);
      });
      return true;
    } catch (error) {
      console.warn(`[party] Could not relay party playback to Discord: ${sanitizeText(error.message, 180)}`);
      return false;
    }
  }

  control(action, fields = {}) {
    if (this.socket?.readyState !== WebSocket.OPEN) return false;
    this.socket.send(JSON.stringify({ type: 'control', action, ...fields }));
    return true;
  }

  toWireTrack(track) {
    return {
      videoId: String(track.id || track.videoId || ''),
      title: track.title || 'Unknown title',
      artist: track.artist || 'Unknown artist',
      thumbnailUrl: track.artwork || track.thumbnailUrl || '',
      durationMs: Math.max(0, Math.floor((Number(track.duration) || 0) * 1000)),
      fromAutoplay: false,
    };
  }

  syncQueue() {
    const queue = (this.store.state.queue || []).map((track) => this.toWireTrack(track)).filter((track) => track.videoId);
    return this.control('setQueue', { queue, queueIndex: 0 });
  }

  syncSnapshot() {
    const current = this.store.state.current;
    if (current?.id || current?.videoId) {
      const elapsedMs = Math.max(0, Date.now() - (Number(this.store.state.currentStartedAt) || Date.now()));
      this.control('setTrack', {
        track: this.toWireTrack(current),
        positionMs: elapsedMs,
        isPlaying: true,
      });
    }
    this.syncQueue();
  }

  syncTrack(track, queueIndex = 0) {
    const wireTrack = this.toWireTrack(track);
    if (!wireTrack.videoId) return false;
    return this.control('setTrack', { track: wireTrack, positionMs: 0, isPlaying: true, queueIndex });
  }

  async waitForSocket(timeoutMs = 6000) {
    if (this.socket?.readyState === WebSocket.OPEN) return true;
    this.connect();
    return new Promise((resolve) => {
      const started = Date.now();
      const timer = setInterval(() => {
        if (this.socket?.readyState === WebSocket.OPEN) {
          clearInterval(timer);
          resolve(true);
        } else if (Date.now() - started >= timeoutMs) {
          clearInterval(timer);
          resolve(false);
        }
      }, 100);
    });
  }


  async end() {
    const party = this.current;
    if (!party?.code || !party?.token) return false;
    // BitChord has no public delete-party route. As host, the bot first kicks
    // current listeners over its authenticated socket and then leaves itself.
    const connected = await this.waitForSocket(5000);
    if (connected) {
      const members = this.current?.members || [];
      const ownId = party.ownMemberId;
      for (const member of members) {
        const memberId = member.memberId || member.id;
        if (memberId && memberId !== ownId) {
          this.control('kick', { memberId });
          await sleep(120);
        }
      }
    }
    this.stopping = true;
    clearTimeout(this.reconnectTimer);
    clearInterval(this.pingTimer);
    this.socket?.close(1000, 'Party ended by bot host');
    this.socket = null;
    try {
      const response = await fetch(`${this.server}/api/parties/${encodeURIComponent(party.code)}/leave`, {
        method: 'POST',
        headers: { authorization: `Bearer ${party.token}` },
        signal: AbortSignal.timeout(12000),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        console.warn(`[party] Leave request returned ${response.status}: ${body.message || body.error || 'unknown error'}`);
      }
    } finally {
      this.lastPlaybackSeqByParty.delete(party.code);
      await this.store.update((state) => { state.party = null; });
    }
    return true;
  }
}
