import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';

// Render environment variables and other process.env values take precedence.
// Keep the legacy Kravn filename supported during the hosting transition.
function loadEnvironmentFiles() {
  const candidates = [
    process.env.DOTENV_CONFIG_PATH?.trim(),
    '.env',
    'env',
    'HSoCrack-Render.env',
    'HSoCrack-Kravn.env',
  ].filter(Boolean);
  const loadedPaths = new Set();

  for (const candidate of candidates) {
    const resolvedPath = path.resolve(process.cwd(), candidate);
    if (loadedPaths.has(resolvedPath)) continue;
    loadedPaths.add(resolvedPath);

    let isFile = false;
    try {
      isFile = fs.statSync(resolvedPath).isFile();
    } catch {
      // Missing candidate files are normal; Render usually supplies values in its dashboard.
    }
    if (!isFile) continue;

    const result = dotenv.config({ path: resolvedPath });
    if (result.error) {
      throw new Error(`Unable to load environment file "${resolvedPath}": ${result.error.message}`, {
        cause: result.error,
      });
    }
  }
}

loadEnvironmentFiles();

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
  partyAnnouncementChannelId: process.env.BITCHORD_PARTY_ANNOUNCEMENT_CHANNEL_ID?.trim() || '1583972980982030448',
  manualChannelId: process.env.BOT_MANUAL_CHANNEL_ID?.trim() || '1584767775778545734',
  rolesChannelId: process.env.BOT_ROLES_CHANNEL_ID?.trim() || '1585217452701130833',
  addonManifestUrl: process.env.ADDON_MANIFEST_URL?.trim() || '',
  jamendoClientId: process.env.JAMENDO_CLIENT_ID?.trim() || '',
  audiusRestreamAuthorized: process.env.AUDIUS_RESTREAM_AUTHORIZED?.trim().toLowerCase() === 'true',
  addonFallbackManifestUrls: [process.env.ADDON_FALLBACK_1_MANIFEST_URL, process.env.ADDON_FALLBACK_2_MANIFEST_URL].map((value) => value?.trim() || '').filter(Boolean),
  partyServer: (process.env.BITCHORD_PARTY_SERVER?.trim() || 'https://api.bitchord.kushagrasingh.in').replace(/\/$/, ''),
  ffmpegPath: process.env.FFMPEG_PATH?.trim() || '',
  addonQuality: process.env.ADDON_QUALITY?.trim() || '',
  maxQueueLength: int(process.env.MAX_QUEUE_LENGTH, 100, 1, 500),
  emptyVoiceTimeoutMinutes: int(process.env.EMPTY_VOICE_TIMEOUT_MINUTES, 10, 5, 10),
  emptyVoiceTimeoutMs: int(process.env.EMPTY_VOICE_TIMEOUT_MINUTES, 10, 5, 10) * 60_000,
  idleSaveTimeZone: process.env.IDLE_SAVE_TIMEZONE?.trim() || 'America/Los_Angeles',
  voskModelPath: path.resolve(process.env.VOSK_MODEL_PATH || './models/vosk-model-small-en-us-0.15-onnx-int8'),
  automixModelPath: path.resolve(process.env.AUTOMIX_MODEL_PATH || './assets/automix/model_beat_this_final0_q8.onnx'),
  autoMixEnabled: bool(process.env.AUTOMIX_ENABLED, false),
  ttsEnabled: bool(process.env.TTS_ENABLED, true),
  stateFile: path.resolve(process.env.STATE_FILE || './data/state.json'),
  minecraftLinksUrl: process.env.MINECRAFT_LINKS_URL?.trim() || 'https://hsocrack.vercel.app/minecraft/links',
  minecraftSyncToken: process.env.MINECRAFT_SYNC_TOKEN?.trim() || '',
  minecraftRconHost: process.env.MINECRAFT_RCON_HOST?.trim() || '',
  minecraftRconPort: int(process.env.MINECRAFT_RCON_PORT, 25575, 1, 65535),
  minecraftRconPassword: process.env.MINECRAFT_RCON_PASSWORD?.trim() || '',
  minecraftReminderTimeZone: process.env.MINECRAFT_REMINDER_TIMEZONE?.trim() || 'America/Los_Angeles',
  minecraftReminderHour: int(process.env.MINECRAFT_REMINDER_HOUR, 9, 0, 23),
  minecraftServerStatusEnabled: bool(process.env.MC_SERVER_STATUS_ENABLED, false),
  logLevel: process.env.LOG_LEVEL?.toLowerCase() || 'info',
};

export function validateConfig() {
  config.token();
  config.voiceChannelId();
  if (!/^\d{15,25}$/.test(config.clientId)) throw new Error('DISCORD_CLIENT_ID must be a Discord application ID.');
  if (!/^\d{15,25}$/.test(config.guildId())) throw new Error('DISCORD_GUILD_ID is not a valid Discord ID.');
  if (!/^\d{15,25}$/.test(config.voiceChannelId())) throw new Error('DISCORD_VOICE_CHANNEL_ID is not a valid Discord ID.');
  if (!/^\d{15,25}$/.test(config.partyAnnouncementChannelId)) throw new Error('BITCHORD_PARTY_ANNOUNCEMENT_CHANNEL_ID is not a valid Discord ID.');
  if (!/^\d{15,25}$/.test(config.manualChannelId)) throw new Error('BOT_MANUAL_CHANNEL_ID is not a valid Discord ID.');
  if (!config.addonManifestUrl) throw new Error('Missing required environment variable: ADDON_MANIFEST_URL');
  if (!/^https?:\/\//i.test(config.addonManifestUrl)) throw new Error('ADDON_MANIFEST_URL must be an HTTP(S) URL.');
  try { new Intl.DateTimeFormat('en-US', { timeZone: config.idleSaveTimeZone }); }
  catch { throw new Error('IDLE_SAVE_TIMEZONE must be a valid IANA time zone.'); }
  try { new Intl.DateTimeFormat('en-US', { timeZone: config.minecraftReminderTimeZone }); }
  catch { throw new Error('MINECRAFT_REMINDER_TIMEZONE must be a valid IANA time zone.'); }
}
