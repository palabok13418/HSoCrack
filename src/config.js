import 'dotenv/config';
import path from 'node:path';

function required(name) {
  const value = process.env[name]?.trim();
  if (!value) throw new Error('Missing required environment variable: ' + name);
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

const DISCORD_ID_PATTERN = /^\d{15,25}$/;
const DEFAULT_PARTY_ANNOUNCEMENT_CHANNEL_ID = '1583972980982030448';

export function getConfiguredGuilds(env = process.env) {
  const guilds = [];
  const seenGuildIds = new Set();
  const seenVoiceChannels = new Set();

  for (let index = 0; index <= 10; index++) {
    const suffix = index === 0 ? '' : '_' + index;
    const guildVariable = 'DISCORD_GUILD_ID' + suffix;
    const voiceVariable = 'DISCORD_VOICE_CHANNEL_ID' + suffix;
    const announcementVariable = 'BITCHORD_PARTY_ANNOUNCEMENT_CHANNEL_ID' + suffix;
    const guildId = String(env[guildVariable] || '').trim();
    const voiceChannelId = String(env[voiceVariable] || '').trim();
    const partyAnnouncementChannelId = index === 0
      ? String(env[announcementVariable] || DEFAULT_PARTY_ANNOUNCEMENT_CHANNEL_ID).trim()
      : String(env[announcementVariable] || '').trim();

    if (!guildId) {
      if (index === 0) throw new Error('Missing required environment variable: DISCORD_GUILD_ID');
      if (voiceChannelId || partyAnnouncementChannelId) {
        throw new Error(guildVariable + ' is empty, but ' + voiceVariable + ' or ' + announcementVariable + ' is set.');
      }
      continue;
    }

    if (!DISCORD_ID_PATTERN.test(guildId)) throw new Error(guildVariable + ' is not a valid Discord ID.');
    if (!voiceChannelId) throw new Error('Set ' + voiceVariable + ' for configured server ' + guildId + '.');
    if (!DISCORD_ID_PATTERN.test(voiceChannelId)) throw new Error(voiceVariable + ' is not a valid Discord ID.');
    if (partyAnnouncementChannelId && !DISCORD_ID_PATTERN.test(partyAnnouncementChannelId)) {
      throw new Error(announcementVariable + ' is not a valid Discord ID.');
    }
    if (seenGuildIds.has(guildId)) throw new Error(guildVariable + ' duplicates a Discord server already configured.');
    if (seenVoiceChannels.has(voiceChannelId)) throw new Error(voiceVariable + ' duplicates a voice channel already assigned to another server.');

    seenGuildIds.add(guildId);
    seenVoiceChannels.add(voiceChannelId);
    guilds.push({ index, guildId, voiceChannelId, partyAnnouncementChannelId });
  }

  return guilds;
}

export const config = {
  token: () => required('DISCORD_TOKEN'),
  clientId: process.env.DISCORD_CLIENT_ID?.trim() || '1582977609359294616',
  guildId: () => required('DISCORD_GUILD_ID'),
  voiceChannelId: () => required('DISCORD_VOICE_CHANNEL_ID'),
  guilds: () => getConfiguredGuilds().map((server) => ({
    ...server,
    stateFile: config.stateFileForGuild(server.guildId),
  })),
  stateFileForGuild: (guildId) => {
    if (String(guildId) === required('DISCORD_GUILD_ID')) return config.stateFile;
    const extension = path.extname(config.stateFile) || '.json';
    const baseName = path.basename(config.stateFile, path.extname(config.stateFile));
    return path.join(path.dirname(config.stateFile), baseName + '.' + String(guildId) + extension);
  },
  partyAnnouncementChannelId: process.env.BITCHORD_PARTY_ANNOUNCEMENT_CHANNEL_ID?.trim() || DEFAULT_PARTY_ANNOUNCEMENT_CHANNEL_ID,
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
  voiceCommandsInitiallyEnabled: bool(process.env.VOICE_COMMANDS_ENABLED, true),
  ttsEnabled: bool(process.env.TTS_ENABLED, true),
  stateFile: path.resolve(process.env.STATE_FILE || './data/state.json'),
  logLevel: process.env.LOG_LEVEL?.toLowerCase() || 'info',
};

export function validateConfig() {
  config.token();
  if (!DISCORD_ID_PATTERN.test(config.clientId)) throw new Error('DISCORD_CLIENT_ID must be a Discord application ID.');
  const servers = getConfiguredGuilds();
  if (!servers.length || servers.length > 11) throw new Error('Configure one main Discord server and no more than 10 additional servers.');
  if (!config.addonManifestUrl) throw new Error('Missing required environment variable: ADDON_MANIFEST_URL');
  if (!/^https?:\/\//i.test(config.addonManifestUrl)) throw new Error('ADDON_MANIFEST_URL must be an HTTP(S) URL.');
  try { new Intl.DateTimeFormat('en-US', { timeZone: config.idleSaveTimeZone }); }
  catch { throw new Error('IDLE_SAVE_TIMEZONE must be a valid IANA time zone.'); }
}
