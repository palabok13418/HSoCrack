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
    description: 'Start a private live lyrics message for the song that is playing. It advances the highlighted line using the song’s synced timing and follows playback, pauses, and seeks.',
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
  const commands = COMMANDS.map(({ name, description }) => new EmbedBuilder()
    .setColor(0xfd3f57)
    .setTitle(name)
    .setDescription(description));
  const activities = new EmbedBuilder()
    .setColor(0xfd3f57)
    .setTitle('Activities')
    .setDescription(
      'The Activities area is planned for web-based activities hosted alongside HSoCrack. The web server will bind to `0.0.0.0` and listen on the port assigned by the hosting panel (read from the host environment). `0.0.0.0` is the bind address, not a port or public link; users will open the host-provided public URL once an activity is added.',
    );
  return [...commands, activities];
}
