import { ActionRowBuilder, EmbedBuilder, PermissionFlagsBits, StringSelectMenuBuilder } from 'discord.js';
import { commandData } from './commands.js';
import { formatDuration, trackLabel, parseTime, sanitizeText } from '../utils.js';
import { stripWakePhrase, parseVoiceCommand } from '../services/voice-command-parser.js';

const CONTROL_ACTIONS = new Set(['pause', 'resume', 'skip', 'previous', 'stop', 'seek', 'replay', 'shuffle', 'loop', 'clear', 'remove', 'move', 'queuenext', 'playnow']);

export class CommandHandler {
  constructor({ client, config, store, audio, addon, party, speech }) {
    Object.assign(this, { client, config, store, audio, addon, party, speech });
    this.pendingWake = new Map();
    this.lastSearch = new Map();
  }

  async canControl(member, action) {
    if (!member) return false;
    if (member.permissions?.has(PermissionFlagsBits.Administrator) || member.permissions?.has(PermissionFlagsBits.ManageGuild)) return true;
    const mode = this.store.state.settings.permissionMode || 'dj_only';
    if (mode === 'everyone' && !['stop', 'clear', 'party', 'settings'].includes(action)) return true;
    const roleId = this.store.state.settings.djRoleId;
    return Boolean(roleId && member.roles?.cache?.has(roleId));
  }

  async requireControl(member, action) {
    const allowed = await this.canControl(member, action);
    if (!allowed) throw new Error('You need the configured DJ role (or server management permission) to use that control.');
  }

  async playQuery(query, { now = false } = {}) {
    const { track } = await this.audio.enqueue(query, { playNow: now });
    return `${now ? 'Playing now' : 'Queued'}: **${trackLabel(track)}**${track.duration ? ` · ${formatDuration(track.duration)}` : ''}`;
  }

  async execute(action, { member, userId, source = 'text', args = {}, wake = null } = {}) {
    const reply = async (text) => {
      if (source === 'voice') {
        const prefix = wake === 'clanker' ? 'Yes, master. ' : '';
        await this.audio.announce(`${prefix}${text}`);
        return prefix + text;
      }
      return text;
    };
    if (CONTROL_ACTIONS.has(action)) await this.requireControl(member, action);

    switch (action) {
      case 'party-create': {
        await this.requireControl(member, 'party');
        const party = await this.party.create();
        return reply(party.alreadyExisted
          ? `The bot's party is already active: **${party.code}**. ${party.inviteUrl}`
          : `Created a new BitChord party: **${party.code}**. ${party.inviteUrl}`);
      }
      case 'party-end': {
        await this.requireControl(member, 'party');
        if (!this.party.current) return reply('This bot has not created an active party.');
        await this.party.end();
        return reply('The bot-created BitChord party has ended.');
      }
      case 'party-status': {
        const p = this.party.current;
        return reply(p ? `Bot-created party **${p.code}** is configured. Invite: ${p.inviteUrl}` : 'This bot has not created a party yet.');
      }
      case 'play': return reply(await this.playQuery(args.query));
      case 'playnow': return reply(await this.playQuery(args.query, { now: true }));
      case 'search': {
        const results = await this.addon.search(args.query, 8);
        if (!results.length) return reply(`No results found for **${sanitizeText(args.query)}**.`);
        this.lastSearch.set(args.scope || userId || 'global', results);
        return reply(results.map((track, index) => `**${index + 1}.** ${trackLabel(track)}${track.duration ? ` · ${formatDuration(track.duration)}` : ''}`).join('\n'));
      }
      case 'pause': return reply(await this.audio.pause() ? 'Music paused.' : 'Music is not currently playing.');
      case 'resume': return reply(await this.audio.resume() ? 'Music resumed.' : 'Music is not paused.');
      case 'skip': return reply(await this.audio.skip() ? 'Skipped the current track.' : 'There is nothing to skip.');
      case 'previous': return reply(await this.audio.previous() ? 'Playing the previous track.' : 'There is no previous track in this session.');
      case 'stop': await this.audio.stop(); return reply('Playback stopped and the queue was cleared.');
      case 'seek': {
        const seconds = typeof args.time === 'number' ? args.time : parseTime(args.time);
        if (seconds == null) throw new Error('Use a time like 1:25 or 85.');
        return reply(await this.audio.seek(seconds) ? `Seeking to ${formatDuration(seconds)}.` : 'There is no current track to seek.');
      }
      case 'replay': return reply(await this.audio.replay() ? 'Restarting the current track.' : 'There is no current track to replay.');
      case 'shuffle': {
        await this.store.update((state) => {
          for (let i = state.queue.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [state.queue[i], state.queue[j]] = [state.queue[j], state.queue[i]];
          }
        });
        return reply('Shuffled the upcoming queue.');
      }
      case 'loop': {
        const mode = ['song', 'track'].includes(args.mode) ? 'track' : ['all'].includes(args.mode) ? 'queue' : args.mode;
        if (!['off', 'track', 'queue'].includes(mode)) throw new Error('Loop mode must be off, track, or queue.');
        await this.audio.setLoop(mode);
        return reply(`Repeat mode set to **${mode}**.`);
      }
      case 'queue': {
        const queue = this.store.state.queue;
        if (!queue.length) return reply('The upcoming queue is empty.');
        return reply(queue.slice(0, 20).map((track, i) => `**${i + 1}.** ${trackLabel(track)}`).join('\n') + (queue.length > 20 ? `\n…and ${queue.length - 20} more.` : ''));
      }
      case 'queuenext': {
        const track = (await this.addon.search(args.query, 1))[0];
        if (!track) throw new Error('No matching track found.');
        await this.audio.addTrack(track, { next: true });
        return reply(`Added to play next: **${trackLabel(track)}**.`);
      }
      case 'remove': {
        const removed = await this.audio.removeQueue(Number(args.position));
        return reply(removed ? `Removed **${trackLabel(removed)}** from the queue.` : 'That queue position does not exist.');
      }
      case 'clear': await this.audio.clearQueue(); return reply('Cleared the upcoming queue.');
      case 'move': return reply(await this.audio.moveQueue(Number(args.from), Number(args.to)) ? 'Moved the queue item.' : 'Those queue positions are not valid.');
      case 'nowplaying': {
        const current = this.store.state.current;
        return reply(current ? `Now playing **${trackLabel(current)}**${current.duration ? ` · ${formatDuration(current.duration)}` : ''}.` : 'Nothing is playing right now.');
      }
      case 'voice-enable': {
        await this.requireControl(member, 'settings');
        await this.speech.enable(this.audio.connection);
        await this.store.update((state) => { state.settings.voiceCommandsEnabled = true; });
        return reply('Voice commands are enabled. Say Hey BitChord, BitChord, or Hey Clanker.');
      }
      case 'voice-disable': {
        await this.requireControl(member, 'settings');
        this.speech.disable();
        await this.store.update((state) => { state.settings.voiceCommandsEnabled = false; });
        return reply('Voice commands are disabled.');
      }
      case 'dj-role': {
        if (!member?.permissions?.has(PermissionFlagsBits.ManageGuild)) throw new Error('Manage Server permission is required to set the DJ role.');
        await this.store.update((state) => { state.settings.djRoleId = args.roleId; });
        return `DJ role updated to <@&${args.roleId}>.`;
      }
      case 'quality': {
        await this.requireControl(member, 'settings');
        if (String(args.value).toLowerCase() === 'auto') {
          this.addon.setQuality('');
          await this.store.update((state) => { state.settings.quality = ''; });
          return 'Audio quality set to Automatic: highest available non-Atmos stereo quality.';
        }
        const options = await this.addon.qualityOptions();
        const selected = options.find((item) => item.value === args.value);
        if (!selected) throw new Error('That quality option is not listed by the addon, or it is Atmos-only.');
        this.addon.setQuality(selected.value);
        await this.store.update((state) => { state.settings.quality = selected.value; });
        return `Addon quality set to **${selected.label}** (stereo only).`;
      }
      case 'permissions': {
        if (!member?.permissions?.has(PermissionFlagsBits.ManageGuild)) throw new Error('Manage Server permission is required to change permissions.');
        await this.store.update((state) => { state.settings.permissionMode = args.mode; });
        return args.mode === 'everyone' ? 'Playback controls are now available to everyone except destructive/admin actions.' : 'Playback controls are restricted to the DJ role and server managers.';
      }
      case 'status': {
        const current = this.store.state.current;
        const p = this.party.current;
        return [
          `Voice: ${this.audio.connection ? 'connected to the fixed voice channel' : 'disconnected'}`,
          `Addon: ${this.addon._manifest?.name || 'not checked yet'}`,
          `Playback: ${current ? trackLabel(current) : 'idle'}`,
          `Queue: ${this.store.state.queue.length} upcoming tracks`,
          `Voice commands: ${this.speech.enabled ? 'enabled' : 'disabled'}`,
          `BitChord party: ${p ? p.code : 'not created'}`,
        ].join('\n');
      }
      case 'help': return this.helpText();
      default: throw new Error('Unknown command. Use /help.');
    }
  }

  helpMenuEmbed(category = 'overview') {
    const pages = {
      overview: {
        title: 'BitChord command center',
        description: 'Choose a category from the menu below. Commands are grouped the same way they appear in Discord.',
        fields: [
          { name: '🎵 Music', value: '`/music play`, `/music pause`, `/music skip` and more.' },
          { name: '📜 Queue', value: '`/queue show`, `/queue next`, `/queue remove` and more.' },
          { name: '👥 Listening party', value: '`/party create`, `/party status`, `/party end`.' },
          { name: '⚙️ Bot', value: '`/settings`, `/setup`, `/voicecommands`, `/status`.' },
        ],
      },
      music: {
        title: '🎵 Music commands',
        description: 'Playback controls for the track currently playing in the bot’s fixed voice channel.',
        fields: [
          { name: 'Start music', value: '`/music play song:` — search and add a song.\n`/music playnow song:` — interrupt and play immediately.\n`/music search query:` — search the addon.' },
          { name: 'Playback', value: '`/music pause` · `/music resume` · `/music skip` · `/music previous` · `/music stop`' },
          { name: 'More controls', value: '`/music seek time:` · `/music replay` · `/music shuffle` · `/music loop` · `/music nowplaying`' },
          { name: 'Text aliases', value: '`!b play` · `!b pause` · `!b resume` · `!b skip` · `!b previous` · `!b stop`' },
        ],
      },
      queue: {
        title: '📜 Queue commands',
        description: 'Manage upcoming songs. Positions start at 1.',
        fields: [
          { name: 'View and add', value: '`/queue show` — show upcoming tracks.\n`/queue next song:` — put a song next.' },
          { name: 'Organize', value: '`/queue remove position:` · `/queue move from: to:` · `/queue clear`' },
          { name: 'Text aliases', value: '`!b queue` · `!b next <song>` · `!b remove <position>` · `!b move <from> <to>` · `!b clear`' },
        ],
      },
      party: {
        title: '👥 BitChord party commands',
        description: 'The bot can create and host its own BitChord Listen Together party. It does not join parties created by other people.',
        fields: [
          { name: 'Create', value: '`/party create` — create a new party and return its invite code.' },
          { name: 'Manage', value: '`/party status` — show the bot-created party.\n`/party end` — end the party hosted by this bot.' },
          { name: 'Text aliases', value: '`!b party create` · `!b party status` · `!b party end`' },
        ],
      },
      voice: {
        title: '🎙️ Voice commands',
        description: 'Voice recognition is optional and disabled by default. It requires the Vosk model and supported host resources.',
        fields: [
          { name: 'Enable / disable', value: '`/voicecommands enable` · `/voicecommands disable`' },
          { name: 'Wake phrases', value: '“Hey BitChord”, “BitChord”, or “Hey Clanker”. “Hey Clanker” replies begin with “Yes, master.”' },
          { name: 'Text aliases', value: '`!b voice-on` · `!b voice-off`' },
        ],
      },
      settings: {
        title: '⚙️ Settings and status',
        description: 'Server preferences and bot diagnostics.',
        fields: [
          { name: 'Settings', value: '`/settings quality` — choose a quality exposed by the addon.\n`/settings permissions` — allow everyone or DJ-only playback controls.' },
          { name: 'DJ role', value: '`/setup dj-role role:` — choose the DJ role. Requires Manage Server.' },
          { name: 'Status', value: '`/status` — inspect voice, addon, playback, queue, and party status.' },
        ],
      },
    };
    const page = pages[category] || pages.overview;
    return new EmbedBuilder().setColor(0xfd3f57).setTitle(page.title).setDescription(page.description)
      .addFields(page.fields).setFooter({ text: 'BitChord • Use the selector to browse commands' });
  }

  helpMenuComponents(userId, selected = 'overview') {
    const options = [
      { label: 'Overview', value: 'overview', description: 'Browse all command categories', emoji: '📖' },
      { label: 'Music', value: 'music', description: 'Playback and track controls', emoji: '🎵' },
      { label: 'Queue', value: 'queue', description: 'Upcoming tracks and queue editing', emoji: '📜' },
      { label: 'Listening party', value: 'party', description: 'Create and manage a BitChord party', emoji: '👥' },
      { label: 'Voice commands', value: 'voice', description: 'Wake words and spoken controls', emoji: '🎙️' },
      { label: 'Settings', value: 'settings', description: 'DJ role, permissions, and status', emoji: '⚙️' },
    ].map((option) => ({ ...option, default: option.value === selected }));
    const menu = new StringSelectMenuBuilder()
      .setCustomId(`bitchord:help:${userId}`)
      .setPlaceholder('Choose a command category')
      .setMinValues(1)
      .setMaxValues(1)
      .addOptions(options);
    return [new ActionRowBuilder().addComponents(menu)];
  }

  helpText() {
    return [
      '**BitChord Discord Bot commands**',
      '`/music` — play, playnow, search, pause, resume, skip, previous, stop, seek, replay, shuffle, loop, and nowplaying.',
      '`/queue` — show, next, remove, clear, and move upcoming tracks.',
      '`/party create|end|status` — create and manage the bot\'s own party (never joins one).',
      '`/status` and `/help` — diagnostics and the interactive command menu.',
      '`/voicecommands enable|disable` — opt in/out of local voice recognition.',
      '`/setup dj-role`, `/settings quality`, and `/settings permissions`.',
      `Text aliases: start with **${this.config.commandPrefix}**, e.g. \`${this.config.commandPrefix} play Blinding Lights\`.`,
      'Wake phrases: **Hey BitChord**, **BitChord**, or **Hey Clanker**. Clanker replies begin with **Yes, master.**',
    ].join('\n');
  }


  async handleInteraction(interaction) {
    if (interaction.isStringSelectMenu?.() && interaction.customId.startsWith('bitchord:help:')) {
      const ownerId = interaction.customId.split(':')[2];
      if (interaction.user.id !== ownerId) {
        await interaction.reply({ content: 'Open /help yourself to use this command menu.', ephemeral: true });
        return;
      }
      const category = interaction.values[0] || 'overview';
      await interaction.update({
        embeds: [this.helpMenuEmbed(category)],
        components: this.helpMenuComponents(ownerId, category),
      });
      return;
    }

    if (interaction.isAutocomplete()) {
      const name = interaction.commandName;
      const sub = interaction.options.getSubcommand(false);
      try {
        if (name === 'settings' && sub === 'quality') {
          const query = interaction.options.getFocused().toLowerCase();
          const options = [
            { label: 'Automatic — highest non-Atmos stereo quality', value: 'auto' },
            ...(await this.addon.qualityOptions()),
          ];
          await interaction.respond(options.filter((item) => `${item.label} ${item.value}`.toLowerCase().includes(query)).slice(0, 25)
            .map((item) => ({ name: item.label.slice(0, 100), value: item.value.slice(0, 100) })));
          return;
        }
        const musicSearch = name === 'music' && ['play', 'playnow'].includes(sub);
        const queueSearch = name === 'queue' && sub === 'next';
        if (musicSearch || queueSearch) {
          const query = interaction.options.getFocused().trim();
          if (!query) return interaction.respond([]);
          const tracks = await this.addon.search(query, 25);
          await interaction.respond(tracks.slice(0, 25).map((track) => ({
            name: sanitizeText(`${track.title} — ${track.artist}`, 100) || 'Unknown track',
            value: sanitizeText(`${track.title} ${track.artist}`, 100),
          })));
          return;
        }
        await interaction.respond([]);
      } catch {
        await interaction.respond([]).catch(() => {});
      }
      return;
    }

    if (!interaction.isChatInputCommand()) return;
    if (interaction.guildId !== this.config.guildId()) {
      await interaction.reply({ content: 'This bot is configured for one fixed server.', ephemeral: true }).catch(() => {});
      return;
    }

    const name = interaction.commandName;
    await interaction.deferReply({ ephemeral: ['party', 'setup', 'settings', 'voicecommands', 'help'].includes(name) });
    if (name === 'help') {
      await interaction.editReply({
        embeds: [this.helpMenuEmbed('overview')],
        components: this.helpMenuComponents(interaction.user.id, 'overview'),
      });
      return;
    }

    try {
      const member = interaction.member;
      const userId = interaction.user.id;
      const sub = interaction.options.getSubcommand(false);
      let text;

      if (name === 'party') {
        text = await this.execute(`party-${sub}`, { member, source: 'slash' });
      } else if (name === 'voicecommands') {
        text = await this.execute(`voice-${sub}`, { member, source: 'slash' });
      } else if (name === 'setup') {
        text = await this.execute('dj-role', { member, source: 'slash', args: { roleId: interaction.options.getRole('role').id } });
      } else if (name === 'settings') {
        const args = sub === 'quality'
          ? { value: interaction.options.getString('value') }
          : { mode: interaction.options.getString('mode') };
        text = await this.execute(sub, { member, source: 'slash', args });
      } else if (name === 'music') {
        const args = {};
        if (['play', 'playnow'].includes(sub)) args.query = interaction.options.getString('song');
        if (sub === 'search') args.query = interaction.options.getString('query');
        if (sub === 'seek') args.time = interaction.options.getString('time');
        if (sub === 'loop') args.mode = interaction.options.getString('mode');
        text = await this.execute(sub, { member, userId, source: 'slash', args, scope: interaction.guildId });
      } else if (name === 'queue') {
        const action = sub === 'show' ? 'queue' : sub === 'next' ? 'queuenext' : sub;
        const args = {};
        if (sub === 'next') args.query = interaction.options.getString('song');
        if (sub === 'remove') args.position = interaction.options.getInteger('position');
        if (sub === 'move') {
          args.from = interaction.options.getInteger('from');
          args.to = interaction.options.getInteger('to');
        }
        text = await this.execute(action, { member, userId, source: 'slash', args, scope: interaction.guildId });
      } else {
        text = await this.execute('status', { member, userId, source: 'slash' });
      }

      const embed = new EmbedBuilder().setColor(0xfd3f57).setDescription(String(text).slice(0, 3900));
      await interaction.editReply({ embeds: [embed] });
    } catch (error) {
      await interaction.editReply({ content: `⚠️ ${sanitizeText(error.message, 1500)}`, embeds: [] }).catch(() => {});
    }
  }
  async handleMessage(message) {
    if (message.author.bot || !message.guild || message.guild.id !== this.config.guildId() || !message.content.startsWith(this.config.commandPrefix)) return;
    const body = message.content.slice(this.config.commandPrefix.length).trim();
    if (!body) return;
    const [command, ...rest] = body.split(/\s+/);
    const query = rest.join(' ').trim();
    const args = {};
    const aliases = {
      'party': async () => {
        const sub = (rest[0] || 'status').toLowerCase();
        if (sub === 'create') return this.execute('party-create', { member: message.member, source: 'text' });
        if (sub === 'end') return this.execute('party-end', { member: message.member, source: 'text' });
        return this.execute('party-status', { member: message.member, source: 'text' });
      },
      'play': () => this.execute('play', { member: message.member, userId: message.author.id, source: 'text', args: { query } }),
      'playnow': () => this.execute('playnow', { member: message.member, source: 'text', args: { query } }),
      'search': () => this.execute('search', { member: message.member, userId: message.author.id, source: 'text', args: { query, scope: message.guildId } }),
      'pause': () => this.execute('pause', { member: message.member, source: 'text' }),
      'resume': () => this.execute('resume', { member: message.member, source: 'text' }),
      'skip': () => this.execute('skip', { member: message.member, source: 'text' }),
      'previous': () => this.execute('previous', { member: message.member, source: 'text' }),
      'stop': () => this.execute('stop', { member: message.member, source: 'text' }),
      'seek': () => this.execute('seek', { member: message.member, source: 'text', args: { time: query } }),
      'replay': () => this.execute('replay', { member: message.member, source: 'text' }),
      'shuffle': () => this.execute('shuffle', { member: message.member, source: 'text' }),
      'loop': () => this.execute('loop', { member: message.member, source: 'text', args: { mode: (rest[0] || 'off').toLowerCase() } }),
      'queue': () => this.execute('queue', { member: message.member, source: 'text' }),
      'next': () => this.execute('queuenext', { member: message.member, source: 'text', args: { query } }),
      'queuenext': () => this.execute('queuenext', { member: message.member, source: 'text', args: { query } }),
      'remove': () => this.execute('remove', { member: message.member, source: 'text', args: { position: Number(rest[0]) } }),
      'clear': () => this.execute('clear', { member: message.member, source: 'text' }),
      'move': () => this.execute('move', { member: message.member, source: 'text', args: { from: Number(rest[0]), to: Number(rest[1]) } }),
      'nowplaying': () => this.execute('nowplaying', { member: message.member, source: 'text' }),
      'status': () => this.execute('status', { member: message.member, source: 'text' }),
      'help': () => this.execute('help', { member: message.member, source: 'text' }),
      'voice-on': () => this.execute('voice-enable', { member: message.member, source: 'text' }),
      'voice-off': () => this.execute('voice-disable', { member: message.member, source: 'text' }),
    };
    try {
      const runner = aliases[command.toLowerCase()];
      if (!runner) return;
      const result = await runner();
      await message.reply(String(result).slice(0, 1900));
    } catch (error) {
      await message.reply(`⚠️ ${sanitizeText(error.message, 1700)}`).catch(() => {});
    }
  }

  async handleVoiceUtterance(userId, transcript) {
    const parsedWake = stripWakePhrase(transcript);
    let wake = null;
    let commandText = transcript;
    if (parsedWake) {
      wake = parsedWake.wake;
      commandText = parsedWake.command;
      console.info(`[speech] Wake phrase accepted as ${wake === 'clanker' ? 'Hey Clanker' : 'BitChord'}.`);
      if (!commandText) {
        this.pendingWake.set(userId, { wake, expires: Date.now() + 9000 });
        await this.audio.announce(wake === 'clanker' ? 'Yes, master.' : 'Yes?');
        return;
      }
    } else {
      const pending = this.pendingWake.get(userId);
      if (!pending || pending.expires < Date.now()) return;
      wake = pending.wake;
      commandText = transcript;
      this.pendingWake.delete(userId);
    }
    const parsed = parseVoiceCommand(commandText);
    const guild = this.client.guilds.cache.get(this.config.guildId());
    const member = guild ? await guild.members.fetch(userId).catch(() => null) : null;
    if (!member) return;
    try {
      const action = parsed.action;
      if (action === 'empty') return;
      if (action === 'unknown') {
        await this.audio.announce(wake === 'clanker' ? 'Yes, master. I did not understand that command.' : 'I did not understand that command.');
        return;
      }
      const response = await this.execute(action, { member, userId, source: 'voice', wake, args: parsed });
      console.info(`[speech] ${userId}: ${sanitizeText(transcript, 180)} -> ${sanitizeText(response, 180)}`);
    } catch (error) {
      const prefix = wake === 'clanker' ? 'Yes, master. ' : '';
      await this.audio.announce(`${prefix}${sanitizeText(error.message, 180)}`);
    }
  }
}
