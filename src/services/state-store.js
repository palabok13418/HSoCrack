import fs from 'node:fs/promises';
import path from 'node:path';
import { uuid } from '../utils.js';

const DEFAULT_STATE = () => ({
  deviceId: uuid(),
  queue: [],
  current: null,
  settings: {
    djRoleId: process.env.DJ_ROLE_ID || '',
    permissionMode: 'dj_only',
    quality: process.env.ADDON_QUALITY || '',
    voiceCommandsEnabled: ['1', 'true', 'yes', 'on'].includes((process.env.VOICE_COMMANDS_ENABLED || '').toLowerCase()),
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
      const settings = { ...DEFAULT_STATE().settings, ...(parsed.settings || {}) };
      // An explicit environment setting takes precedence over saved state.
      // This lets hosted deployments keep voice commands enabled across restarts,
      // even if an older state.json recorded the feature as disabled.
      const voiceCommandsEnv = process.env.VOICE_COMMANDS_ENABLED;
      if (voiceCommandsEnv != null && voiceCommandsEnv.trim() !== '') {
        settings.voiceCommandsEnabled = ['1', 'true', 'yes', 'on'].includes(voiceCommandsEnv.trim().toLowerCase());
      }
      this.state = {
        ...DEFAULT_STATE(),
        ...parsed,
        settings,
        queue: Array.isArray(parsed.queue) ? parsed.queue : [],
      };
      // Discard the obsolete message-card ID from older state files.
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
