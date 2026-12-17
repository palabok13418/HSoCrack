import { SlashCommandBuilder } from 'discord.js';

const music = new SlashCommandBuilder()
  .setName('music')
  .setDescription('Play music and control the player.')
  .addSubcommand((s) => s.setName('play').setDescription('Search for a song and add it to the queue.')
    .addStringOption((o) => o.setName('song').setDescription('Song, artist, or album').setRequired(true).setMaxLength(180).setAutocomplete(true)))
  .addSubcommand((s) => s.setName('playnow').setDescription('Interrupt the current track and play a song now.')
    .addStringOption((o) => o.setName('song').setDescription('Song, artist, or album').setRequired(true).setMaxLength(180).setAutocomplete(true)))
  .addSubcommand((s) => s.setName('search').setDescription('Search the Ephemera music source.')
    .addStringOption((o) => o.setName('query').setDescription('Song, artist, or album').setRequired(true).setMaxLength(180)))
  .addSubcommand((s) => s.setName('pause').setDescription('Pause playback.'))
  .addSubcommand((s) => s.setName('resume').setDescription('Resume playback.'))
  .addSubcommand((s) => s.setName('skip').setDescription('Skip the current track.'))
  .addSubcommand((s) => s.setName('previous').setDescription('Play the previous track.'))
  .addSubcommand((s) => s.setName('stop').setDescription('Stop playback and clear the queue.'))
  .addSubcommand((s) => s.setName('seek').setDescription('Seek within the current track.')
    .addStringOption((o) => o.setName('time').setDescription('Position, e.g. 1:25 or 85').setRequired(true)))
  .addSubcommand((s) => s.setName('replay').setDescription('Restart the current track.'))
  .addSubcommand((s) => s.setName('shuffle').setDescription('Shuffle upcoming tracks.'))
  .addSubcommand((s) => s.setName('loop').setDescription('Set the repeat mode.')
    .addStringOption((o) => o.setName('mode').setDescription('Repeat mode').setRequired(true)
      .addChoices({ name: 'Off', value: 'off' }, { name: 'Track', value: 'track' }, { name: 'Queue', value: 'queue' })))
  .addSubcommand((s) => s.setName('nowplaying').setDescription('Show the current track.'));

const queue = new SlashCommandBuilder()
  .setName('queue')
  .setDescription('View and manage the music queue.')
  .addSubcommand((s) => s.setName('show').setDescription('Show upcoming tracks.'))
  .addSubcommand((s) => s.setName('next').setDescription('Add a song to play next.')
    .addStringOption((o) => o.setName('song').setDescription('Song, artist, or album').setRequired(true).setMaxLength(180).setAutocomplete(true)))
  .addSubcommand((s) => s.setName('remove').setDescription('Remove a track from the queue.')
    .addIntegerOption((o) => o.setName('position').setDescription('Queue position, starting at 1').setRequired(true).setMinValue(1)))
  .addSubcommand((s) => s.setName('clear').setDescription('Clear upcoming tracks.'))
  .addSubcommand((s) => s.setName('move').setDescription('Move a queue item.')
    .addIntegerOption((o) => o.setName('from').setDescription('Current position').setRequired(true).setMinValue(1))
    .addIntegerOption((o) => o.setName('to').setDescription('New position').setRequired(true).setMinValue(1)));

const party = new SlashCommandBuilder()
  .setName('party')
  .setDescription('Create and manage the BitChord party hosted by this bot.')
  .addSubcommand((s) => s.setName('create').setDescription('Create a new BitChord listening party.'))
  .addSubcommand((s) => s.setName('end').setDescription('End the party created by this bot.'))
  .addSubcommand((s) => s.setName('status').setDescription('Show this bot-created party.'));

export const commandData = [
  music.toJSON(),
  queue.toJSON(),
  party.toJSON(),
  new SlashCommandBuilder().setName('voicecommands').setDescription('Enable or disable opt-in spoken commands.')
    .addSubcommand((s) => s.setName('enable').setDescription('Enable wake-word listening in the fixed voice channel.'))
    .addSubcommand((s) => s.setName('disable').setDescription('Disable voice-command listening.')).toJSON(),
  new SlashCommandBuilder().setName('setup').setDescription('Configure DJ permissions (voice/text channels are fixed in the environment).')
    .addSubcommand((s) => s.setName('dj-role').setDescription('Choose the role allowed to control playback.')
      .addRoleOption((o) => o.setName('role').setDescription('DJ role').setRequired(true))).toJSON(),
  new SlashCommandBuilder().setName('settings').setDescription('Change music-bot preferences.')
    .addSubcommand((s) => s.setName('quality').setDescription('Choose an Ephemera addon quality.')
      .addStringOption((o) => o.setName('value').setDescription('Addon quality option').setRequired(true).setAutocomplete(true)))
    .addSubcommand((s) => s.setName('permissions').setDescription('Who can control playback?')
      .addStringOption((o) => o.setName('mode').setDescription('Permission mode').setRequired(true)
        .addChoices({ name: 'Everyone can control', value: 'everyone' }, { name: 'DJ role only', value: 'dj_only' }))).toJSON(),
  new SlashCommandBuilder().setName('status').setDescription('Show bot, voice, addon, and party status.').toJSON(),
  new SlashCommandBuilder().setName('help').setDescription('Open the interactive BitChord command menu.').toJSON(),
].map((command) => command);
