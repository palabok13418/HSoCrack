import { EmbedBuilder } from 'discord.js';

export const BOT_MANUAL_TITLE = '/play';
export const BOT_MANUAL_LEGACY_TITLES = [
  'Shared sessions and useful extras',
  'HSoCrack — Quick guide',
];

const COMMANDS = [
  {
    name: '/play',
    description: 'Use /play song to search for a track, or /play playlist to import a Spotify, Apple Music, YouTube Music, or Tidal playlist. Playlist songs are matched through the configured addons; the first match stays first and the remaining tracks are shuffled.',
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
    name: '/fwd',
    description: 'Skip the song that is playing and immediately move to the next song in the queue.',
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
      'Open the HSoCrack Activities page: [Open Activities](https://7df9da61.bots.kravn.org/). The activity server binds internally to `0.0.0.0` and listens on the port assigned by Kravn. The link above is the public address members should use.',
    );
  return [...commands, activities];
}
