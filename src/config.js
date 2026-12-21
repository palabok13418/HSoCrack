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
  partyAnnouncementChannelId: process.env.BITCHORD_PARTY_ANNOUNCEMENT_CHANNEL_ID?.trim() || '1583972980982030448',
  addonManifestUrl: process.env.ADDON_MANIFEST_URL?.trim() || '',
  jamendoClientId: process.env.JAMENDO_CLIENT_ID?.trim() || '',
  audiusRestreamAuthorized: process.env.AUDIUS_RESTREAM_AUTHORIZED?.trim().toLowerCase() === 'true',
  ytmusicEnabled: bool(process.env.YTMUSIC_ENABLED, false),
  ytmusicPython: process.env.YTMUSIC_PYTHON?.trim() || 'python3',
  ytmusicYtDlpPath: process.env.YTMUSIC_YTDLP_PATH?.trim() || 'yt-dlp',
  ytmusicOAuthFile: process.env.YTMUSIC_OAUTH_FILE?.trim() ? path.resolve(process.env.YTMUSIC_OAUTH_FILE.trim()) : '',
  ytmusicOAuthJson: process.env.YTMUSIC_OAUTH_JSON?.trim() || '',
  ytmusicClientId: process.env.YTMUSIC_CLIENT_ID?.trim() || '',
  ytmusicClientSecret: process.env.YTMUSIC_CLIENT_SECRET?.trim() || '',
  ytmusicCookiesFile: process.env.YTMUSIC_COOKIES_FILE?.trim() ? path.resolve(process.env.YTMUSIC_COOKIES_FILE.trim()) : '',
  ytmusicPoToken: process.env.YTMUSIC_PO_TOKEN?.trim() || '',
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
  config.voiceChannelId();
  if (!/^\d{15,25}$/.test(config.clientId)) throw new Error('DISCORD_CLIENT_ID must be a Discord application ID.');
  if (!/^\d{15,25}$/.test(config.guildId())) throw new Error('DISCORD_GUILD_ID is not a valid Discord ID.');
  if (!/^\d{15,25}$/.test(config.voiceChannelId())) throw new Error('DISCORD_VOICE_CHANNEL_ID is not a valid Discord ID.');
  if (!/^\d{15,25}$/.test(config.partyAnnouncementChannelId)) throw new Error('BITCHORD_PARTY_ANNOUNCEMENT_CHANNEL_ID is not a valid Discord ID.');
  if (!config.addonManifestUrl) throw new Error('Missing required environment variable: ADDON_MANIFEST_URL');
  if (!/^https?:\/\//i.test(config.addonManifestUrl)) throw new Error('ADDON_MANIFEST_URL must be an HTTP(S) URL.');
  try { new Intl.DateTimeFormat('en-US', { timeZone: config.idleSaveTimeZone }); }
  catch { throw new Error('IDLE_SAVE_TIMEZONE must be a valid IANA time zone.'); }
}
