import WebSocket from 'ws';
import { uuid, sleep, sanitizeText } from '../utils.js';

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
  }

  get current() { return this.store.state.party; }

  async create() {
    if (this.current?.code && this.current?.token) {
      return { ...this.current, alreadyExisted: true };
    }
    const request = {
      userId: `discord-app:${this.appId}`,
      deviceId: this.store.state.deviceId || uuid(),
      displayName: 'BitChord Discord Bot',
      avatarUrl: '',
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
    };
    await this.store.update((state) => { state.party = party; });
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
        if ((frame.type === 'welcome' && Array.isArray(frame.party?.members)) || (frame.type === 'members' && Array.isArray(frame.members))) {
          const members = frame.type === 'welcome' ? frame.party.members : frame.members;
          void this.store.update((state) => { if (state.party?.code === party.code) state.party.members = members; });
        }
        if (frame.type === 'error') console.warn(`[party] Server error: ${sanitizeText(frame.message || frame.error, 150)}`);
        if (frame.type === 'bye') console.warn('[party] The BitChord party server ended this membership.');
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

  async transferOwnershipToMember(memberId) {
    const party = this.current;
    if (!party?.code || !party?.token) throw new Error('The bot is not hosting a BitChord party.');

    const members = Array.isArray(party.members) ? party.members : [];
    const remaining = members.filter((member) => (member.memberId || member.id) !== party.ownMemberId);
    const selected = remaining.find((member) => (member.memberId || member.id) === memberId);
    if (!selected) throw new Error('That member is no longer in the BitChord party.');
    if (selected.connected === false) throw new Error('That member must be connected to the BitChord party to receive ownership.');
    if (remaining.length !== 1) {
      throw new Error('BitChord’s public party server does not provide a direct owner-selection action. It only promotes an unspecified remaining member when the host leaves. To make the selected member the guaranteed next owner, they must be the only other member in the party.');
    }

    // The public backend promotes a remaining member when the host leaves.
    // Requiring exactly one remaining member makes the succession deterministic.
    this.stopping = true;
    clearTimeout(this.reconnectTimer);
    clearInterval(this.pingTimer);
    this.socket?.close(1000, 'Party ownership handed off');
    this.socket = null;

    try {
      const response = await fetch(`${this.server}/api/parties/${encodeURIComponent(party.code)}/leave`, {
        method: 'POST',
        headers: { authorization: `Bearer ${party.token}` },
        signal: AbortSignal.timeout(12000),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(sanitizeText(body.message || body.error || `BitChord returned HTTP ${response.status} while handing off ownership.`, 220));
      }
      await this.store.update((state) => { state.party = null; });
      console.info(`[party] Host membership left for member ${memberId}; they are now the only remaining member.`);
      return true;
    } catch (error) {
      this.stopping = false;
      this.connect();
      throw error;
    }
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
      await this.store.update((state) => { state.party = null; });
    }
    return true;
  }
}
