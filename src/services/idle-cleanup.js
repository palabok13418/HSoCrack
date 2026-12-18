function localDayKey(timestamp, timeZone) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date(timestamp));
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

export function nextMidnightTimestamp(timeZone = 'America/Los_Angeles', now = Date.now()) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date(now));
  const values = Object.fromEntries(parts.map((part) => [part.type, Number(part.value)]));
  const tomorrow = new Date(Date.UTC(values.year, values.month - 1, values.day + 1));
  const targetKey = tomorrow.toISOString().slice(0, 10);

  let low = now;
  let high = now + 36 * 60 * 60 * 1000;
  while (localDayKey(high, timeZone) < targetKey) high += 12 * 60 * 60 * 1000;
  while (high - low > 1) {
    const middle = Math.floor((low + high) / 2);
    if (localDayKey(middle, timeZone) >= targetKey) high = middle;
    else low = middle;
  }
  return high;
}

export class IdleCleanupService {
  constructor({ client, config, store, audio, party, now = Date.now, setTimer = setTimeout, clearTimer = clearTimeout }) {
    this.client = client;
    this.config = config;
    this.store = store;
    this.audio = audio;
    this.party = party;
    this.now = now;
    this.setTimer = setTimer;
    this.clearTimer = clearTimer;
    this.timer = null;
    this.refreshing = false;
    this.refreshPending = false;
    this.cleanupPromise = null;
  }

  async start() {
    // A process restart is not time spent with the bot present in the call.
    await this._setIdleSince(null);
    await this.refresh();
  }

  stop() {
    this._clearTimer();
  }

  async saveUntilTomorrow() {
    const until = nextMidnightTimestamp(this.config.idleSaveTimeZone, this.now());
    await this.store.update((state) => {
      state.idleCleanup ||= {};
      state.idleCleanup.savedUntil = until;
      state.idleCleanup.idleSince = null;
    });
    await this.refresh();
    return until;
  }

  async snapshot() {
    const channel = await this.client.channels.fetch(this.config.voiceChannelId()).catch(() => null);
    const members = Array.from(channel?.members?.values?.() || []);
    const botId = this.client.user?.id;
    const botPresent = members.some((member) => member.id === botId);
    const otherMemberCount = members.filter((member) => member.id !== botId).length;
    const humanMemberCount = members.filter((member) => member.id !== botId && !member.user?.bot).length;
    const otherBotCount = members.filter((member) => member.id !== botId && member.user?.bot).length;
    const state = this.store.state.idleCleanup || {};
    return {
      otherMemberCount,
      humanMemberCount,
      otherBotCount,
      totalMemberCount: members.length,
      botPresent,
      idleSince: Number(state.idleSince) || null,
      savedUntil: Number(state.savedUntil) || null,
      timeoutMinutes: this.config.emptyVoiceTimeoutMinutes,
      timeZone: this.config.idleSaveTimeZone,
    };
  }

  async refresh() {
    if (this.refreshing) {
      this.refreshPending = true;
      return;
    }
    this.refreshing = true;
    try {
      const channel = await this.client.channels.fetch(this.config.voiceChannelId()).catch((error) => {
        console.warn(`[idle-cleanup] Could not inspect the fixed voice channel: ${error.message}`);
        return null;
      });
      if (!channel?.members?.values) return;

      const members = Array.from(channel.members.values());
      const botPresent = members.some((member) => member.id === this.client.user?.id);
      const otherMemberCount = members.filter((member) => member.id !== this.client.user?.id).length;
      if (!botPresent || otherMemberCount > 0) {
        this._clearTimer();
        await this._setIdleSince(null);
        return;
      }

      const now = this.now();
      const savedUntil = Number(this.store.state.idleCleanup?.savedUntil) || 0;
      if (savedUntil > now) {
        this._clearTimer();
        await this._setIdleSince(null);
        this._schedule(savedUntil - now);
        return;
      }

      if (!this._hasPlaybackState()) {
        this._clearTimer();
        await this._setIdleSince(null);
        return;
      }

      let idleSince = Number(this.store.state.idleCleanup?.idleSince) || 0;
      if (!idleSince) {
        idleSince = now;
        await this._setIdleSince(idleSince);
      }
      const deadline = idleSince + this.config.emptyVoiceTimeoutMs;
      if (deadline <= now) {
        await this._cleanup();
        return;
      }
      this._schedule(deadline - now);
    } finally {
      this.refreshing = false;
      if (this.refreshPending) {
        this.refreshPending = false;
        queueMicrotask(() => this.refresh().catch((error) => {
          console.warn(`[idle-cleanup] Follow-up check failed: ${error.message}`);
        }));
      }
    }
  }

  _hasPlaybackState() {
    const state = this.store.state;
    return Boolean(
      state.current ||
      state.queue?.length ||
      state.history?.length ||
      (state.loopMode && state.loopMode !== 'off') ||
      this.party.current,
    );
  }

  async _setIdleSince(value) {
    const current = Number(this.store.state.idleCleanup?.idleSince) || null;
    if (current === value) return;
    await this.store.update((state) => {
      state.idleCleanup ||= {};
      state.idleCleanup.idleSince = value;
    });
  }

  _clearTimer() {
    if (this.timer) this.clearTimer(this.timer);
    this.timer = null;
  }

  _schedule(delay) {
    this._clearTimer();
    this.timer = this.setTimer(() => {
      this.timer = null;
      this.refresh().catch((error) => {
        console.warn(`[idle-cleanup] Timer check failed: ${error.message}`);
      });
    }, Math.max(25, delay));
    this.timer.unref?.();
  }

  async _cleanup() {
    if (this.cleanupPromise) return this.cleanupPromise;
    this.cleanupPromise = (async () => {
      console.info('[idle-cleanup] The bot is the only member left in its voice channel; resetting playback and ending its BitChord party.');
      try {
        await this.audio.resetPlaybackState();
      } finally {
        if (this.party.current) {
          await this.party.end().catch((error) => {
            console.warn(`[idle-cleanup] Could not cleanly end the BitChord party: ${error.message}`);
          });
        }
        await this.store.update((state) => {
          state.idleCleanup ||= {};
          state.idleCleanup.idleSince = null;
          state.idleCleanup.lastCleanupAt = this.now();
        });
      }
    })().finally(() => {
      this.cleanupPromise = null;
    });
    return this.cleanupPromise;
  }
}
