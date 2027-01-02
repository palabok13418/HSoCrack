import { EmbedBuilder } from 'discord.js';

export const BOT_MANUAL_TITLE = 'HSoCrack — Quick Guide';
export const BOT_MANUAL_LEGACY_TITLES = [
  '/play',
  'Shared sessions and useful extras',
  'HSoCrack — Quick guide',
];

const COMMANDS = [
  { name: '/play', description: 'Enter a song name to search, or paste a public playlist link. HSoCrack detects playlists automatically.' },
  { name: '/end everything', description: 'Stop the music, clear the queue, and end the BitChord party.' },
  { name: '/stop', description: 'Stop the music and clear the upcoming queue.' },
  { name: '/fwd', description: 'Skip the current song and play the next one.' },
  { name: '/lyrics', description: 'Show live synced lyrics for the song that is playing.' },
  { name: '/start party', description: 'Start a BitChord listening party. The bot posts the invite and QR code.' },
  { name: '/end party', description: 'End the BitChord party hosted by HSoCrack.' },
  { name: '/status', description: 'Check the bot, voice connection, addons, and current playback.' },
];

export function buildBotManualEmbeds() {
  const commands = COMMANDS.map(({ name, description }) => new EmbedBuilder()
    .setColor(0xfd3f57).setTitle(name).setDescription(description));
  return commands;
}
export const OBSOLETE_ROLES_MANUAL_DESCRIPTION =
  'Open roles and use the buttons to choose your pronouns and name color.';

export function isObsoleteRolesManualMessage(message, botUserId) {
  const embeds = Array.isArray(message?.embeds) ? message.embeds : [];
  return Boolean(botUserId) &&
    message.author?.id === botUserId &&
    String(message.content || '').trim() === '' &&
    embeds.length === 1 &&
    embeds[0]?.title === 'Roles' &&
    String(embeds[0]?.description || '').trim() === OBSOLETE_ROLES_MANUAL_DESCRIPTION &&
    !(message.components?.length);
}
