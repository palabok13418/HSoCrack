import { SlashCommandBuilder, PermissionFlagsBits } from 'discord.js';

export const commandData = [
  new SlashCommandBuilder().setName('party').setDescription('Create and manage a BitChord Listen Together party.')
    .addSubcommand((s) => s.setName('create').setDescription('Create a new party (the bot never joins existing parties).'))
    .addSubcommand((s) => s.setName('end').setDescription('End the party created by this bot.'))
    .addSubcommand((s) => s.setName('status').setDescription('Show this bot-created party.')),
  new SlashCommandBuilder().setName('play').setDescription('Search the Ephemera addon and play or queue the first result.')
    .addStringOption((o) => o.setName('song').setDescription('Song, artist, or album').setRequired(true).setMaxLength(180)),
  new SlashCommandBuilder().setName('playnow').setDescription('Interrupt the current track and play a search result now.')
    .addStringOption((o) => o.setName('song').setDescription('Song, artist, or album').setRequired(true).setMaxLength(180)),
  new SlashCommandBuilder().setName('search').setDescription('Search the Ephemera addon.')
    .addStringOption((o) => o.setName('query').setDescription('Song, artist, or album').setRequired(true).setMaxLength(180)),
  new SlashCommandBuilder().setName('pause').setDescription('Pause music.'),
  new SlashCommandBuilder().setName('resume').setDescription('Resume music.'),
  new SlashCommandBuilder().setName('skip').setDescription('Skip the current track.'),
  new SlashCommandBuilder().setName('previous').setDescription('Play the previous track.'),
  new SlashCommandBuilder().setName('stop').setDescription('Stop playback and clear the queue.'),
  new SlashCommandBuilder().setName('seek').setDescription('Seek within the current track.')
    .addStringOption((o) => o.setName('time').setDescription('Position, e.g. 1:25 or 85').setRequired(true)),
  new SlashCommandBuilder().setName('replay').setDescription('Restart the current track.'),
  new SlashCommandBuilder().setName('shuffle').setDescription('Shuffle upcoming tracks.'),
  new SlashCommandBuilder().setName('loop').setDescription('Set repeat mode.')
    .addStringOption((o) => o.setName('mode').setDescription('Repeat mode').setRequired(true)
      .addChoices({ name: 'Off', value: 'off' }, { name: 'Track', value: 'track' }, { name: 'Queue', value: 'queue' })),
  new SlashCommandBuilder().setName('queue').setDescription('Show the upcoming queue.'),
  new SlashCommandBuilder().setName('queuenext').setDescription('Add a track to play next.')
    .addStringOption((o) => o.setName('song').setDescription('Song, artist, or album').setRequired(true).setMaxLength(180)),
  new SlashCommandBuilder().setName('remove').setDescription('Remove a track from the queue.')
    .addIntegerOption((o) => o.setName('position').setDescription('Queue position, starting at 1').setRequired(true).setMinValue(1)),
  new SlashCommandBuilder().setName('clear').setDescription('Clear upcoming tracks.'),
  new SlashCommandBuilder().setName('move').setDescription('Move a queue item.')
    .addIntegerOption((o) => o.setName('from').setDescription('Current position').setRequired(true).setMinValue(1))
    .addIntegerOption((o) => o.setName('to').setDescription('New position').setRequired(true).setMinValue(1)),
  new SlashCommandBuilder().setName('nowplaying').setDescription('Show the current track.'),
  new SlashCommandBuilder().setName('voicecommands').setDescription('Enable or disable opt-in spoken commands.')
    .addSubcommand((s) => s.setName('enable').setDescription('Enable wake-word listening in the fixed voice channel.'))
    .addSubcommand((s) => s.setName('disable').setDescription('Disable voice-command listening.')),
  new SlashCommandBuilder().setName('setup').setDescription('Configure DJ permissions (voice/text channels are fixed in the environment).')
    .addSubcommand((s) => s.setName('dj-role').setDescription('Choose the role allowed to control playback.')
      .addRoleOption((o) => o.setName('role').setDescription('DJ role').setRequired(true))),
  new SlashCommandBuilder().setName('settings').setDescription('Change music-bot preferences.')
    .addSubcommand((s) => s.setName('quality').setDescription('Choose an Ephemera addon quality.')
      .addStringOption((o) => o.setName('value').setDescription('Addon quality option').setRequired(true).setAutocomplete(true)))
    .addSubcommand((s) => s.setName('permissions').setDescription('Who can control playback?')
      .addStringOption((o) => o.setName('mode').setDescription('Permission mode').setRequired(true)
        .addChoices({ name: 'Everyone can control', value: 'everyone' }, { name: 'DJ role only', value: 'dj_only' }))),
  new SlashCommandBuilder().setName('status').setDescription('Show bot, voice, addon, and party status.'),
  new SlashCommandBuilder().setName('help').setDescription('List commands and text aliases.'),
].map((command) => command.toJSON());
