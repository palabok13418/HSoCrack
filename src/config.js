import 'dotenv/config';
import path from 'node:path';

function required(name) {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
}

function bool(value, fallback = false) {
  if (value == null || value === '') return fallback;
  return ['1', 'true', 'yes', 'on'].includes(String(value).toLowerCase());
}

function int(value, fallback, min, max) {
  const n = Number.parseInt(value ?? '', 10);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
}

export const config = {
  token: () => required('DISCORD_TOKEN'),
  clientId: process.env.DISCORD_CLIENT_ID?.trim() || '1582977609359294616',
  guildId: () => required('DISCORD_GUILD_ID'),
  voiceChannelId: () => required('DISCORD_VOICE_CHANNEL_ID'),
  commandPrefix: process.env.COMMAND_PREFIX?.trim() || '!b',
  addonManifestUrl: process.env.ADDON_MANIFEST_URL?.trim() || '',
  addonFallbackManifestUrls: [process.env.ADDON_FALLBACK_1_MANIFEST_URL, process.env.ADDON_FALLBACK_2_MANIFEST_URL].map((value) => value?.trim() || '').filter(Boolean),
  partyServer: (process.env.BITCHORD_PARTY_SERVER?.trim() || 'https://api.bitchord.kushagrasingh.in').replace(/\/$/, ''),
  // Desktop Rich Presence companion feed. The bearer token is only stored in
  // the host environment and on the user's own Windows machine.
  rpcCompanionToken: process.env.RPC_COMPANION_TOKEN?.trim() || '',
  rpcFeedPort: int(process.env.PORT || process.env.RPC_FEED_PORT, 3000, 1, 65535),
  rpcApplicationId: process.env.DISCORD_RPC_CLIENT_ID?.trim() || process.env.DISCORD_CLIENT_ID?.trim() || '1582977609359294616',
  nowPlayingChannelId: process.env.DISCORD_NOW_PLAYING_CHANNEL_ID?.trim() || '',
  musApiBaseUrl: (process.env.MUS_API_BASE_URL?.trim() || 'https://mus-api.palabokmagtiis.workers.dev').replace(/\/$/, ''),
  ffmpegPath: process.env.FFMPEG_PATH?.trim() || '',
  addonQuality: process.env.ADDON_QUALITY?.trim() || '',
  maxQueueLength: int(process.env.MAX_QUEUE_LENGTH, 100, 1, 500),
  voskModelPath: path.resolve(process.env.VOSK_MODEL_PATH || './models/vosk-model-small-en-us-0.15-onnx-int8'),
  voiceCommandsInitiallyEnabled: bool(process.env.VOICE_COMMANDS_ENABLED, false),
  ttsEnabled: bool(process.env.TTS_ENABLED, true),
  stateFile: path.resolve(process.env.STATE_FILE || './data/state.json'),
  logLevel: process.env.LOG_LEVEL?.toLowerCase() || 'info',
};

export function validateConfig() {
  config.token();
  config.voiceChannelId();
  if (!/^\d{15,25}$/.test(config.clientId)) throw new Error('DISCORD_CLIENT_ID must be a Discord application ID.');
  if (!/^\d{15,25}$/.test(config.guildId())) throw new Error('DISCORD_GUILD_ID is not a valid Discord ID.');
  if (!/^\d{15,25}$/.test(config.voiceChannelId())) throw new Error('DISCORD_VOICE_CHANNEL_ID is not a valid Discord ID.');
  if (!config.addonManifestUrl) throw new Error('Missing required environment variable: ADDON_MANIFEST_URL');
  if (config.rpcCompanionToken && config.rpcCompanionToken.length < 32) {
    throw new Error('RPC_COMPANION_TOKEN must contain at least 32 characters.');
  }
  if (!/^\\d{15,25}$/.test(config.rpcApplicationId)) {
    throw new Error('DISCORD_RPC_CLIENT_ID must be a Discord application ID.');
  }
  if (!/^https?:\/\//i.test(config.addonManifestUrl)) throw new Error('ADDON_MANIFEST_URL must be an HTTP(S) URL.');
}
