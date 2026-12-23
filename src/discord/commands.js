import { PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';

export const commandData = [
  new SlashCommandBuilder()
    .setName('play')
    .setDescription('Search for a song or paste a public playlist link.')
    .addStringOption((option) => option.setName('query')
      .setDescription('Song, artist, album, or Spotify / Apple Music / YouTube Music / Tidal playlist URL')
      .setRequired(true)
      .setMaxLength(500)),
  new SlashCommandBuilder().setName('pause').setDescription('Pause the current playback.'),
  new SlashCommandBuilder().setName('resume').setDescription('Resume paused playback.'),
  new SlashCommandBuilder()
    .setName('loop')
    .setDescription('Choose what repeats.')
    .addStringOption((option) => option.setName('mode').setDescription('Repeat mode').setRequired(true)
      .addChoices(
        { name: 'Off', value: 'off' },
        { name: 'Current track', value: 'track' },
        { name: 'Queue', value: 'queue' },
      )),
  new SlashCommandBuilder().setName('shuffle').setDescription('Shuffle the upcoming queue.'),
  new SlashCommandBuilder()
    .setName('seek')
    .setDescription('Seek within the current song.')
    .addStringOption((option) => option.setName('time').setDescription('Position, for example 1:25 or 85').setRequired(true).setMaxLength(12)),
  new SlashCommandBuilder().setName('previous').setDescription('Play the previous song.'),
  new SlashCommandBuilder().setName('fwd').setDescription('Skip the current song and play the next song.'),
  new SlashCommandBuilder().setName('stop').setDescription('Stop playback and clear the queue.'),
  new SlashCommandBuilder().setName('queue').setDescription('Show the currently playing song and upcoming queue.'),
  new SlashCommandBuilder().setName('lyrics').setDescription('Show lyrics for the song that is playing.'),
  new SlashCommandBuilder().setName('mute').setDescription('Silence HSoCrack in the Discord voice channel during a shared BitChord party.'),
  new SlashCommandBuilder()
    .setName('end')
    .setDescription('End the current session.')
    .addSubcommand((subcommand) => subcommand.setName('everything').setDescription('Stop playback, clear the queue, and end the BitChord party.'))
    .addSubcommand((subcommand) => subcommand.setName('party').setDescription('End only the BitChord party.')),
  new SlashCommandBuilder()
    .setName('start')
    .setDescription('Start a BitChord feature.')
    .addSubcommand((subcommand) => subcommand.setName('party').setDescription('Create a new BitChord listening party.')),
  new SlashCommandBuilder().setName('status').setDescription('Test all configured addons and view bot, voice, and playback status.'),
  new SlashCommandBuilder().setName('save').setDescription('Keep the current playback state from auto-resetting until tomorrow.'),
  new SlashCommandBuilder()
    .setName('test')
    .setDescription('Post one announcement, then retire this temporary command.')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addStringOption((option) => option.setName('message')
      .setDescription('The announcement to post publicly in this channel.')
      .setRequired(true)
      .setMaxLength(1900)),
].map((command) => command.toJSON());
