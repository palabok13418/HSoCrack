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
  const roles = new EmbedBuilder().setColor(0xfd3f57).setTitle('Roles')
    .setDescription('Open <#1585217452701130833> and use the buttons to choose your pronouns and name color.');
  const activities = new EmbedBuilder().setColor(0xfd3f57).setTitle('BitChord Activity')
    .setDescription('[Open the BitChord web player](https://7df9da61.bots.kravn.org/).');
  return [...commands, roles, activities];
}
