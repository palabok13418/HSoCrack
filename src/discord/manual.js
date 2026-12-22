import { EmbedBuilder } from 'discord.js';

export const BOT_MANUAL_TITLE = '/play';
export const BOT_MANUAL_LEGACY_TITLES = [
  'Shared sessions and useful extras',
  'HSoCrack — Quick guide',
];

const COMMANDS = [
  {
    name: '/play',
    description: 'Search for a song, choose a result, and add it to playback. If nothing is playing, the selected song starts automatically.',
  },
  {
    name: '/end everything',
    description: 'Stop playback, clear the queue and history, reset repeat mode, and end the BitChord party.',
  },
  {
    name: '/stop',
    description: 'Stop the current playback and clear the upcoming queue.',
  },
  {
    name: '/lyrics',
    description: 'Show timestamped synced lyrics for the song that is currently playing, when available.',
  },
  {
    name: '/start party',
    description: 'Create a BitChord listening party hosted by HSoCrack. The bot posts the party invite and QR code in the configured announcement channel.',
  },
  {
    name: '/end party',
    description: 'End the BitChord party currently hosted by HSoCrack.',
  },
  {
    name: '/status',
    description: 'Check the bot version, Discord voice connection, addon health, current playback, queue, and party status.',
  },
];

export function buildBotManualEmbeds() {
  return COMMANDS.map(({ name, description }) => new EmbedBuilder()
    .setColor(0xfd3f57)
    .setTitle(name)
    .setDescription(description));
}
