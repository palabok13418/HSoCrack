import { EmbedBuilder, PermissionFlagsBits } from 'discord.js';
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
        const options = await this.addon.qualityOptions();
        const selected = options.find((item) => item.value === args.value);
        if (!selected) throw new Error('That quality option is not listed by the addon.');
        this.addon.setQuality(selected.value);
        await this.store.update((state) => { state.settings.quality = selected.value; });
        return `Addon quality set to **${selected.label}**.`;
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

  helpText() {
    return [
      '**BitChord Discord Bot commands**',
      '`/party create|end|status` — create and manage the bot\'s own party (never joins one).',
      '`/play`, `/playnow`, `/search` — search Ephemera and play music.',
      '`/pause`, `/resume`, `/skip`, `/previous`, `/stop`, `/seek`, `/replay`.',
      '`/queue`, `/queuenext`, `/remove`, `/clear`, `/move`, `/shuffle`, `/loop`.',
      '`/nowplaying`, `/status`, `/help`.',
      '`/voicecommands enable|disable` — opt in/out of local voice recognition.',
      '`/setup dj-role`, `/settings quality`, `/settings permissions`.',
      `Text aliases: start with **${this.config.commandPrefix}**, e.g. \`${this.config.commandPrefix} play Blinding Lights\`.`,
      'Wake phrases: **Hey BitChord**, **BitChord**, or **Hey Clanker**. Clanker replies begin with **Yes, master.**',
    ].join('\n');
  }

  async handleInteraction(interaction) {
    if (interaction.isAutocomplete()) {
      if (interaction.commandName === 'settings' && interaction.options.getSubcommand() === 'quality') {
        try {
          const query = interaction.options.getFocused().toLowerCase();
          const options = await this.addon.qualityOptions();
          await interaction.respond(options.filter((item) => `${item.label} ${item.value}`.toLowerCase().includes(query)).slice(0, 25).map((item) => ({ name: item.label.slice(0, 100), value: item.value.slice(0, 100) })));
        } catch { await interaction.respond([]); }
      }
      return;
    }
    if (!interaction.isChatInputCommand()) return;
    if (interaction.guildId !== this.config.guildId()) {
      await interaction.reply({ content: 'This bot is configured for one fixed server.', ephemeral: true }).catch(() => {});
      return;
    }
    await interaction.deferReply({ ephemeral: ['party', 'setup', 'settings', 'voicecommands'].includes(interaction.commandName) });
    try {
      const member = interaction.member;
      let text;
      const name = interaction.commandName;
      if (name === 'party') {
        const sub = interaction.options.getSubcommand();
        text = await this.execute(`party-${sub}`, { member, source: 'slash' });
      } else if (name === 'voicecommands') {
        text = await this.execute(`voice-${interaction.options.getSubcommand()}`, { member, source: 'slash' });
      } else if (name === 'setup') {
        text = await this.execute('dj-role', { member, source: 'slash', args: { roleId: interaction.options.getRole('role').id } });
      } else if (name === 'settings') {
        const sub = interaction.options.getSubcommand();
        const action = sub === 'quality' ? 'quality' : 'permissions';
        const args = sub === 'quality' ? { value: interaction.options.getString('value') } : { mode: interaction.options.getString('mode') };
        text = await this.execute(action, { member, source: 'slash', args });
      } else {
        const args = {};
        if (['play', 'playnow', 'queuenext'].includes(name)) args.query = interaction.options.getString('song');
        if (name === 'search') args.query = interaction.options.getString('query');
        if (name === 'seek') args.time = interaction.options.getString('time');
        if (name === 'loop') args.mode = interaction.options.getString('mode');
        if (name === 'remove') args.position = interaction.options.getInteger('position');
        if (name === 'move') { args.from = interaction.options.getInteger('from'); args.to = interaction.options.getInteger('to'); }
        text = await this.execute(name, { member, userId: interaction.user.id, source: 'slash', args, scope: interaction.guildId });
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
