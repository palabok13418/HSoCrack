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
  idleCleanup: {
    idleSince: null,
    savedUntil: null,
    lastCleanupAt: null,
  },
  settings: {
    djRoleId: process.env.DJ_ROLE_ID || '',
    permissionMode: 'dj_only',
    quality: process.env.ADDON_QUALITY || '',
    voiceCommandsEnabled: process.env.VOICE_COMMANDS_ENABLED == null || process.env.VOICE_COMMANDS_ENABLED.trim() === '' || ['1', 'true', 'yes', 'on'].includes(process.env.VOICE_COMMANDS_ENABLED.toLowerCase()),
  },
  party: null,
});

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
      settings.voiceCommandsEnabled = voiceCommandsEnv == null || voiceCommandsEnv.trim() === ''
        ? true
        : ['1', 'true', 'yes', 'on'].includes(voiceCommandsEnv.trim().toLowerCase());
      this.state = {
        ...defaults,
        ...parsed,
        settings,
        idleCleanup: { ...defaults.idleCleanup, ...(parsed.idleCleanup || {}) },
        queue: Array.isArray(parsed.queue) ? parsed.queue : [],
        history: Array.isArray(parsed.history) ? parsed.history : [],
        loopMode: ['off', 'track', 'queue'].includes(parsed.loopMode) ? parsed.loopMode : 'off',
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
