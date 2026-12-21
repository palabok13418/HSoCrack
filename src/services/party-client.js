import WebSocket from 'ws';
import { uuid, sleep, sanitizeText } from '../utils.js';

const MAX_PARTY_MEMBERS = 10;

function normalizePartyQueue(queue) {
  if (!queue || (queue.items != null && !Array.isArray(queue.items))) return null;
  const rawSeq = Number(queue.seq);
  const rawIndex = Number(queue.index);
  // Older BitChord backends may serialize a nil Go slice as null. Treat it
  // as an empty queue locally, while new HSoCrack sessions avoid creating
  // that nil slice in the first place.
  const rawItems = Array.isArray(queue.items) ? queue.items : [];
  const items = rawItems.slice(0, 100).filter((item) => item && typeof item === 'object').map((item) => {
    const videoId = sanitizeText(item.videoId || item.id || '', 200);
    if (!videoId) return null;
    const durationMs = Number(item.durationMs);
    return {
      videoId,
      title: sanitizeText(item.title || 'Unknown title', 180) || 'Unknown title',
      artist: sanitizeText(item.artist || 'Unknown artist', 180) || 'Unknown artist',
      thumbnailUrl: sanitizeText(item.thumbnailUrl || item.artwork || '', 1000),
      durationMs: Number.isFinite(durationMs) && durationMs > 0 ? Math.floor(durationMs) : 0,
      fromAutoplay: Boolean(item.fromAutoplay),
    };
  }).filter(Boolean);
  return {
    seq: Number.isSafeInteger(rawSeq) && rawSeq >= 0 ? rawSeq : 0,
    index: Number.isSafeInteger(rawIndex) ? Math.max(-1, rawIndex) : -1,
    items,
  };
}

export function partyCapacityForVoiceChannel(channel) {
  if (!channel) {
    throw new Error('Could not read the configured voice channel. Make sure the bot is connected and try again.');
  }
  // Every bot-hosted room uses the same fixed ten-device capacity.
  return MAX_PARTY_MEMBERS;
}

export class BitChordPartyClient {
  constructor({ server, appId, store, client, guildId }) {
    this.server = server.replace(/\/$/, '');
    this.appId = appId;
    this.store = store;
    this.client = client;
    this.guildId = guildId;
    this.socket = null;
    this.pingTimer = null;
    this.reconnectTimer = null;
    this.reconnectDelay = 1000;
    this.stopping = false;
    this.onPlayback = null;
    this.onQueue = null;
    this.onEnded = null;
    this.lastPlaybackSeqByParty = new Map();
    this.inFlightPlaybackSeqByParty = new Map();
    this.capacityWaiters = new Map();
  }

  get current() { return this.store.state.party; }

  async discordDisplayName() {
    const user = this.client?.user;
    const guild = this.guildId
      ? this.client?.guilds?.cache?.get?.(this.guildId)
      : this.client?.guilds?.cache?.first?.();
    let member = guild?.members?.me || guild?.members?.cache?.get?.(user?.id);
    if (!member && typeof guild?.members?.fetchMe === 'function') {
      try {
        member = await guild.members.fetchMe();
      } catch {
        // The global Discord display name remains a safe fallback if the
        // bot's guild-member record is temporarily unavailable.
      }
    }
    return sanitizeText(member?.displayName || user?.globalName || user?.username || 'HSoCrack', 80) || 'HSoCrack';
  }

  async identityPayload() {
    let avatarUrl;
    try {
      avatarUrl = this.client?.user?.displayAvatarURL?.({ extension: 'png', size: 256 });
    } catch {
      avatarUrl = null;
    }

    return {
      userId: `discord-app:${this.appId}`,
      deviceId: this.store.state.deviceId || uuid(),
      displayName: await this.discordDisplayName(),
      ...(typeof avatarUrl === 'string' && /^https?:\/\//i.test(avatarUrl) && avatarUrl.length <= 1000
        ? { avatarUrl }
        : {}),
    };
  }

  async refreshIdentity(party = this.current) {
    if (!party?.code || !party?.token || !this.client?.user) return false;

    const response = await fetch(`${this.server}/api/parties/${encodeURIComponent(party.code)}/join`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        accept: 'application/json',
        authorization: `Bearer ${party.token}`,
      },
      body: JSON.stringify(await this.identityPayload()),
      signal: AbortSignal.timeout(10000),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || data.code !== party.code || !data.you) {
      throw new Error(sanitizeText(data.message || data.error || `BitChord identity refresh returned HTTP ${response.status}.`, 220));
    }

    await this.store.update((state) => {
      if (state.party?.code !== party.code) return;
      if (Array.isArray(data.party?.members)) state.party.members = data.party.members;
      if (Number.isInteger(data.party?.maxMembers)) state.party.maxMembers = data.party.maxMembers;
      state.party.ownMemberId = data.you.memberId || data.you.id || state.party.ownMemberId;
    });
    return true;
  }

  async create({ maxMembers = MAX_PARTY_MEMBERS } = {}) {
    if (maxMembers !== MAX_PARTY_MEMBERS) {
      throw new Error('BitChord party capacity must use the configured setting.');
    }
    if (this.current?.code && this.current?.token) {
      if (Number(this.current.maxMembers) !== MAX_PARTY_MEMBERS) {
        await this.ensureMaxMembers(MAX_PARTY_MEMBERS);
      }
      return { ...this.current, alreadyExisted: true };
    }
    const request = {
      ...(await this.identityPayload()),
      maxMembers: MAX_PARTY_MEMBERS,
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
      maxMembers: Number.isInteger(data.party?.maxMembers) ? data.party.maxMembers : null,
      queue: null,
      playback: null,
      needsInitialSnapshot: true,
    };
    await this.store.update((state) => { state.party = party; });
    this.lastPlaybackSeqByParty.delete(party.code);
    this.inFlightPlaybackSeqByParty.delete(party.code);
    this.stopping = false;
    this.connect();
    if (Number(party.maxMembers) !== MAX_PARTY_MEMBERS) {
      await this.ensureMaxMembers(MAX_PARTY_MEMBERS);
    }
    return { ...this.current, alreadyExisted: false };
  }

  async ensureMaxMembers(maxMembers = MAX_PARTY_MEMBERS) {
    if (maxMembers !== MAX_PARTY_MEMBERS) {
      throw new Error('BitChord party capacity is fixed at 10 members.');
    }
    const party = this.current;
    if (!party?.code || !party?.token) {
      throw new Error('There is no active BitChord party to update.');
    }
    if (Number(party.maxMembers) === MAX_PARTY_MEMBERS) return true;
    if (!await this.waitForSocket(8000)) {
      throw new Error('Could not connect to BitChord to apply the configured party capacity.');
    }
    const existing = this.capacityWaiters.get(party.code);
    if (existing) return existing.promise;

    let waiter;
    const promise = new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        if (this.capacityWaiters.get(party.code) !== waiter) return;
        this.capacityWaiters.delete(party.code);
        reject(new Error('BitChord did not confirm the configured party capacity.'));
      }, 6000);
      waiter = { maxMembers: MAX_PARTY_MEMBERS, resolve, reject, timeout, promise: null };
      this.capacityWaiters.set(party.code, waiter);
    });
    waiter.promise = promise;

    if (!this.control('setMaxMembers', { maxMembers: MAX_PARTY_MEMBERS })) {
      clearTimeout(waiter.timeout);
      this.capacityWaiters.delete(party.code);
      throw new Error('Could not send the configured party capacity to BitChord.');
    }
    return promise;
  }

  settleCapacityWaiter(partyCode, error = null) {
    const waiter = this.capacityWaiters.get(partyCode);
    if (!waiter) return false;
    clearTimeout(waiter.timeout);
    this.capacityWaiters.delete(partyCode);
    if (error) waiter.reject(error);
    else waiter.resolve(true);
    return true;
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
      await this.handleServerEndedParty(party.code);
      return false;
    }
    if (!response.ok) {
      console.warn(`[party] Could not validate saved party ${party.code}: HTTP ${response.status}; keeping the saved session and attempting reconnect.`);
    }

    // Refresh the same device's BitChord member identity with its saved token.
    // This updates the name/avatar in place rather than adding a second device.
    try {
      await this.refreshIdentity(party);
    } catch (error) {
      console.warn(`[party] Could not refresh the HSoCrack display name/avatar: ${sanitizeText(error.message, 160)}; reconnecting with the saved membership.`);
    }

    this.stopping = false;
    this.connect();
    if (Number(this.current?.maxMembers) !== MAX_PARTY_MEMBERS) {
      try {
        await this.ensureMaxMembers(MAX_PARTY_MEMBERS);
      } catch (error) {
        console.warn(`[party] Could not restore the configured party capacity: ${sanitizeText(error.message, 160)}`);
      }
    }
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
      // Seed the just-created room once. On reconnect, the party server's
      // queue is authoritative and must not be replaced by a stale local copy.
      if (this.current?.needsInitialSnapshot === true) this.syncSnapshot();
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
      const queue = normalizePartyQueue(frame.party.queue);
      void this.store.update((state) => {
        if (state.party?.code !== partyCode) return;
        state.party.members = members;
        if (Number.isInteger(frame.party.maxMembers)) state.party.maxMembers = frame.party.maxMembers;
        if (queue && (!state.party.queue || queue.seq >= Number(state.party.queue.seq || 0))) {
          state.party.queue = queue;
        }
        if (frame.party.playback && typeof frame.party.playback === 'object') {
          state.party.playback = frame.party.playback;
        }
      }).then(() => {
        this.onQueue?.(this.current?.queue || null);
      }).catch((error) => {
        console.warn('[party] Could not refresh the party queue snapshot: ' + sanitizeText(error?.message || error, 180));
      });
      this.forwardPlayback(frame.party.playback, partyCode);
      return;
    }

    if (frame.type === 'members' && Array.isArray(frame.members)) {
      void Promise.resolve(this.store.update((state) => {
        if (state.party?.code !== partyCode) return;
        state.party.members = frame.members;
        if (Number.isInteger(frame.maxMembers)) state.party.maxMembers = frame.maxMembers;
      })).then(() => {
        const waiter = this.capacityWaiters.get(partyCode);
        if (!waiter || !Number.isInteger(frame.maxMembers)) return;
        if (frame.maxMembers === waiter.maxMembers) {
          this.settleCapacityWaiter(partyCode);
        } else {
          this.settleCapacityWaiter(partyCode, new Error(`BitChord confirmed a different party capacity than requested.`));
        }
      }).catch((error) => {
        this.settleCapacityWaiter(partyCode, error);
      });
      return;
    }

    if (frame.type === 'queue') {
      this.updatePartyQueue(frame.queue, partyCode);
      return;
    }

    if (frame.type === 'state') {
      this.updatePartyPlayback(frame.playback, partyCode);
      this.forwardPlayback(frame.playback, partyCode);
      return;
    }

    if (frame.type === 'error') {
      this.settleCapacityWaiter(partyCode, new Error(sanitizeText(frame.message || frame.error || 'BitChord rejected the capacity update.', 180)));
      console.warn(`[party] Server error: ${sanitizeText(frame.message || frame.error, 150)}`);
    }
    if (frame.type === 'bye') {
      console.warn('[party] The BitChord party server ended this membership; removing its announcement.');
      void this.handleServerEndedParty(partyCode).catch((error) => {
        console.warn(`[party] Could not finish server-ended party cleanup: ${sanitizeText(error?.message || error, 180)}`);
      });
    }
  }

  updatePartyQueue(queue, partyCode) {
    const snapshot = normalizePartyQueue(queue);
    if (!snapshot) return false;
    void this.store.update((state) => {
      if (state.party?.code !== partyCode) return;
      const previousSeq = Number(state.party.queue?.seq);
      if (Number.isSafeInteger(previousSeq) && snapshot.seq < previousSeq) return;
      state.party.queue = snapshot;
      if (state.party.needsInitialSnapshot === true) state.party.needsInitialSnapshot = false;
    }).then(() => {
      this.onQueue?.(this.current?.queue || null);
    }).catch((error) => {
      console.warn('[party] Could not store the updated party queue: ' + sanitizeText(error?.message || error, 180));
    });
    return true;
  }

  updatePartyPlayback(playback, partyCode) {
    if (!playback || typeof playback !== 'object') return false;
    void this.store.update((state) => {
      if (state.party?.code !== partyCode) return;
      const previousSeq = Number(state.party.playback?.seq);
      const nextSeq = Number(playback.seq);
      if (Number.isSafeInteger(previousSeq) && Number.isSafeInteger(nextSeq) && nextSeq < previousSeq) return;
      state.party.playback = playback;
      const queueIndex = Number(playback.queueIndex);
      if (state.party.queue && Number.isSafeInteger(queueIndex)) {
        state.party.queue.index = Math.max(-1, queueIndex);
      }
    }).then(() => {
      this.onQueue?.(this.current?.queue || null);
    }).catch((error) => {
      console.warn('[party] Could not store the party playback cursor: ' + sanitizeText(error?.message || error, 180));
    });
    return true;
  }

  forwardPlayback(playback, partyCode) {
    const sequence = Number(playback?.seq);
    if (!Number.isSafeInteger(sequence) || sequence < 0 || !playback?.track?.videoId) return false;

    const previous = this.lastPlaybackSeqByParty.get(partyCode) ?? -1;
    const inFlight = this.inFlightPlaybackSeqByParty.get(partyCode) ?? -1;
    if (sequence <= previous || sequence <= inFlight) return false;

    const ownMemberId = this.current?.ownMemberId;
    if (ownMemberId && (playback.updatedBy === ownMemberId ||
        (!playback.updatedBy && playback.startedBy === ownMemberId))) {
      // The bot already applied its own local playback action. Remember the
      // sequence so a reconnect/welcome snapshot does not echo it back.
      this.lastPlaybackSeqByParty.set(partyCode, sequence);
      return false;
    }

    if (typeof this.onPlayback !== 'function') return false;

    // Do not mark an update as handled until the addon lookup and Discord
    // stream startup complete. If either fails, a repeated state frame can
    // retry the same sequence. The in-flight guard prevents duplicate streams.
    this.inFlightPlaybackSeqByParty.set(partyCode, sequence);
    Promise.resolve()
      .then(() => this.onPlayback(playback))
      .then((handled) => {
        if (handled === false) {
          throw new Error('The party playback handler did not start the remote track.');
        }
        const latest = this.lastPlaybackSeqByParty.get(partyCode) ?? -1;
        if (sequence > latest) this.lastPlaybackSeqByParty.set(partyCode, sequence);
      })
      .catch((error) => {
        console.warn(`[party] Could not relay party playback sequence ${sequence}: ${sanitizeText(error?.message || error, 180)}`);
      })
      .finally(() => {
        if (this.inFlightPlaybackSeqByParty.get(partyCode) === sequence) {
          this.inFlightPlaybackSeqByParty.delete(partyCode);
        }
      });
    return true;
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
    // HSoCrack stores the current track separately, so every synced item is upcoming.
    if (queue.length) return this.control('setQueue', { queue, queueIndex: -1 });

    // Do not send setQueue([]): the current BitChord Go backend converts that
    // empty input into a nil slice and broadcasts queue.items as JSON null.
    // Its queueClear action truncates the existing slice and keeps it [].
    const remoteQueue = normalizePartyQueue(this.current?.queue);
    const remoteUpcoming = remoteQueue
      ? remoteQueue.items.slice(remoteQueue.index + 1)
      : [];
    if (!remoteUpcoming.length) return true;
    return this.control('queueClear');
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

  async deleteAnnouncement(party) {
    const channelId = party?.announcementChannelId;
    const messageId = party?.announcementMessageId;
    if (!channelId || !messageId || !this.client?.channels?.fetch) return false;

    try {
      const channel = await this.client.channels.fetch(channelId);
      if (!channel?.messages?.fetch) {
        throw new Error('The saved announcement channel does not support message lookup.');
      }
      let message;
      try {
        message = await channel.messages.fetch(messageId);
      } catch (error) {
        // The message may already have been manually deleted.
        if (Number(error?.code) === 10008) return true;
        throw error;
      }
      await message.delete();
      console.info(`[party] Deleted the announcement message for party ${party.code}.`);
      return true;
    } catch (error) {
      // A deleted channel also means there is no remaining announcement to clean up.
      if (Number(error?.code) === 10003) return true;
      console.warn(`[party] Could not delete the announcement for party ${party?.code || 'unknown'}: ${sanitizeText(error?.message || error, 180)}`);
      return false;
    }
  }

  async handleServerEndedParty(partyCode) {
    const party = this.current;
    if (!party?.code || party.code !== partyCode || this.stopping) return false;

    this.stopping = true;
    clearTimeout(this.reconnectTimer);
    clearInterval(this.pingTimer);
    this.socket?.close(1000, 'BitChord party ended by server');
    this.socket = null;

    await this.deleteAnnouncement(party);
    this.lastPlaybackSeqByParty.delete(partyCode);
    this.inFlightPlaybackSeqByParty.delete(partyCode);
    this.settleCapacityWaiter(partyCode, new Error('The BitChord party ended before its capacity was confirmed.'));
    await this.store.update((state) => {
      if (state.party?.code === partyCode) state.party = null;
    });
    this.onEnded?.();
    return true;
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
      await this.deleteAnnouncement(party);
      this.lastPlaybackSeqByParty.delete(party.code);
      this.inFlightPlaybackSeqByParty.delete(party.code);
      this.settleCapacityWaiter(party.code, new Error('The BitChord party ended before its capacity was confirmed.'));
      await this.store.update((state) => {
        if (state.party?.code === party.code) state.party = null;
      });
      this.onEnded?.();
    }
    return true;
  }
}
