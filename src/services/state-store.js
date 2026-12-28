import fs from 'node:fs/promises';
import path from 'node:path';
import { uuid } from '../utils.js';

const DEFAULT_STATE = () => ({
  deviceId: uuid(),
  queue: [],
  current: null,
  history: [],
  loopMode: 'off',
  currentStartedAt: null,
  currentPausedAt: null,
  currentPositionMs: null,
  idleCleanup: {
    idleSince: null,
    savedUntil: null,
    lastCleanupAt: null,
  },
  settings: {
    djRoleId: process.env.DJ_ROLE_ID || '',
    permissionMode: 'dj_only',
    quality: process.env.ADDON_QUALITY || '',
    voiceCommandsEnabled: process.env.VOICE_COMMANDS_ENABLED != null && process.env.VOICE_COMMANDS_ENABLED.trim() !== '' && ['1', 'true', 'yes', 'on'].includes(process.env.VOICE_COMMANDS_ENABLED.trim().toLowerCase()),
    temporaryTestCommandUsed: false,
  },
  party: null,
  minecraftWhitelist: {
    reminders: {},
    managedPlayers: {},
    lastWeeklyReminderDate: null,
  },
});

export function getRecoveryPositionMs(state, now = Date.now()) {
  const checkpoint = state?.currentPositionMs;
  if (checkpoint != null && Number.isFinite(Number(checkpoint))) {
    return Math.max(0, Math.round(Number(checkpoint)));
  }
  const startedAt = Number(state?.currentStartedAt);
  if (!Number.isFinite(startedAt) || startedAt <= 0) return 0;
  const anchor = Number(state?.currentPausedAt) || now;
  return Math.max(0, Math.round(anchor - startedAt));
}

export class StateStore {
  constructor(filePath) {
    this.filePath = filePath;
    this.state = DEFAULT_STATE();
    this.writeChain = Promise.resolve();
  }

  async load() {
    await fs.mkdir(path.dirname(this.filePath), { recursive: true });
    try {
      const raw = await fs.readFile(this.filePath, 'utf8');
      const parsed = JSON.parse(raw);
      const defaults = DEFAULT_STATE();
      const settings = { ...defaults.settings, ...(parsed.settings || {}) };
      const voiceCommandsEnv = process.env.VOICE_COMMANDS_ENABLED;
      settings.voiceCommandsEnabled = voiceCommandsEnv != null && voiceCommandsEnv.trim() !== '' &&
        ['1', 'true', 'yes', 'on'].includes(voiceCommandsEnv.trim().toLowerCase());
      this.state = {
        ...defaults,
        ...parsed,
        settings,
        idleCleanup: { ...defaults.idleCleanup, ...(parsed.idleCleanup || {}) },
        queue: Array.isArray(parsed.queue) ? parsed.queue : [],
        history: Array.isArray(parsed.history) ? parsed.history : [],
        loopMode: ['off', 'track', 'queue'].includes(parsed.loopMode) ? parsed.loopMode : 'off',
        currentPositionMs: parsed.currentPositionMs == null ? null : Math.max(0, Number.isFinite(Number(parsed.currentPositionMs)) ? Number(parsed.currentPositionMs) : 0),
        minecraftWhitelist: {
          ...defaults.minecraftWhitelist,
          ...(parsed.minecraftWhitelist || {}),
          reminders: { ...(parsed.minecraftWhitelist?.reminders || {}) },
          managedPlayers: { ...(parsed.minecraftWhitelist?.managedPlayers || {}) },
        },
      };
      delete this.state.nowPlayingMessageId;
    } catch (error) {
      if (error.code !== 'ENOENT') {
        const backup = `${this.filePath}.corrupt-${Date.now()}`;
        await fs.rename(this.filePath, backup).catch(() => {});
        console.warn(`[state] Invalid state moved aside to ${backup}: ${error.message}`);
      }
      await this.save();
    }
    return this.state;
  }

  async save() {
    const snapshot = JSON.stringify(this.state, null, 2);
    this.writeChain = this.writeChain.then(async () => {
      await fs.mkdir(path.dirname(this.filePath), { recursive: true });
      const tmp = `${this.filePath}.tmp`;
      await fs.writeFile(tmp, snapshot, { mode: 0o600 });
      await fs.rename(tmp, this.filePath);
      await fs.chmod(this.filePath, 0o600).catch(() => {});
    });
    return this.writeChain;
  }

  async update(mutator) {
    mutator(this.state);
    await this.save();
    return this.state;
  }
}
