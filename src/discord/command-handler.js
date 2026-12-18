import { randomUUID } from 'node:crypto';
import { ActionRowBuilder, EmbedBuilder, PermissionFlagsBits, StringSelectMenuBuilder } from 'discord.js';
import { formatDuration, trackLabel, parseTime, sanitizeText } from '../utils.js';
import { stripWakePhrase, parseVoiceCommand } from '../services/voice-command-parser.js';

const CONTROL_ACTIONS = new Set(['pause', 'resume', 'previous', 'stop', 'seek', 'shuffle', 'loop', 'end-everything']);

export class CommandHandler {
  constructor({ client, config, store, audio, addon, party, speech, idleCleanup }) {
    Object.assign(this, { client, config, store, audio, addon, party, speech, idleCleanup });
    this.pendingWake = new Map();
    this.pendingSearches = new Map();
  }

  async canControl(member, action) {
    if (!member) return false;
    if (member.permissions?.has(PermissionFlagsBits.Administrator) || member.permissions?.has(PermissionFlagsBits.ManageGuild)) return true;
    const mode = this.store.state.settings.permissionMode || 'dj_only';
    if (mode === 'everyone' && !['stop', 'end-everything', 'party', 'settings'].includes(action)) return true;
    const roleId = this.store.state.settings.djRoleId;
    return Boolean(roleId && member.roles?.cache?.has(roleId));
  }

  async requireControl(member, action = 'playback') {
    if (!await this.canControl(member, action)) {
      throw new Error('You need the configured DJ role (or server management permission) to use that control.');
    }
  }

  async respond(text, source) {
    if (source === 'voice') await this.audio.announce(text);
    return text;
  }

  async execute(action, { member, userId, source = 'slash', args = {} } = {}) {
    if (CONTROL_ACTIONS.has(action)) await this.requireControl(member, action);

    switch (action) {
      case 'play': {
        await this.requireControl(member, 'play');
        const { track } = await this.audio.enqueue(args.query);
        return this.respond(`Added to playback: **${trackLabel(track)}**.`, source);
      }
      case 'pause':
        return this.respond(await this.audio.pause() ? 'Playback paused.' : 'Playback is not currently active.', source);
      case 'resume':
        return this.respond(await this.audio.resume() ? 'Playback resumed.' : 'Playback is not paused.', source);
      case 'previous':
        return this.respond(await this.audio.previous() ? 'Playing the previous song.' : 'There is no previous song in this session.', source);
      case 'stop':
        await this.audio.stop();
        return this.respond('Playback stopped and the queue was cleared.', source);
      case 'seek': {
        const seconds = typeof args.time === 'number' ? args.time : parseTime(args.time);
        if (seconds == null) throw new Error('Use a time like 1:25 or 85.');
        return this.respond(await this.audio.seek(seconds) ? `Seeking to ${formatDuration(seconds)}.` : 'There is no current song to seek.', source);
      }
      case 'shuffle':
        await this.store.update((state) => {
          for (let index = state.queue.length - 1; index > 0; index--) {
            const swap = Math.floor(Math.random() * (index + 1));
            [state.queue[index], state.queue[swap]] = [state.queue[swap], state.queue[index]];
          }
        });
        this.party.syncQueue();
        return this.respond('Shuffled the upcoming queue.', source);
      case 'loop': {
        const aliases = { song: 'track', all: 'queue', none: 'off' };
        const mode = aliases[String(args.mode || '').toLowerCase()] || String(args.mode || '').toLowerCase();
        if (!['off', 'track', 'queue'].includes(mode)) throw new Error('Loop mode must be off, track, or queue.');
        await this.audio.setLoop(mode);
        return this.respond(`Repeat mode set to **${mode}**.`, source);
      }
      case 'end-everything': {
        await this.requireControl(member, 'party');
        await this.audio.resetPlaybackState();
        if (this.party.current) await this.party.end();
        await this.idleCleanup.refresh();
        return this.respond('Everything has ended: playback stopped, queue cleared, playback state reset, and the BitChord party ended.', source);
      }
      case 'party-create': {
        await this.requireControl(member, 'party');
        const party = await this.party.create();
        await this.idleCleanup.refresh();
        return this.respond(
          party.alreadyExisted
            ? `The bot is already hosting BitChord party **${party.code}**. ${party.inviteUrl}`
            : `Created BitChord party **${party.code}**. ${party.inviteUrl}`,
          source,
        );
      }
      case 'party-end': {
        await this.requireControl(member, 'party');
        if (!this.party.current) return this.respond('The bot is not hosting a BitChord party.', source);
        await this.party.end();
        await this.idleCleanup.refresh();
        return this.respond('The BitChord party has ended.', source);
      }
      case 'transfer-ownership':
        return this.respond('Use **/transfer ownership** in Discord to choose a party member from the selection menu.', source);
      case 'save': {
        const until = await this.idleCleanup.saveUntilTomorrow();
        const stamp = new Intl.DateTimeFormat('en-US', {
          timeZone: this.config.idleSaveTimeZone,
          dateStyle: 'medium',
          timeStyle: 'short',
        }).format(new Date(until));
        return this.respond(`Playback has been saved from automatic cleanup until **${stamp}** (${this.config.idleSaveTimeZone}).`, source);
      }
      case 'status': {
        const idle = await this.idleCleanup.snapshot();
        const current = this.store.state.current;
        const party = this.party.current;
        const lines = [
          `Voice connection: ${idle.botPresent ? 'connected to the fixed voice channel' : 'not in the fixed voice channel'}`,
          `Other members in voice: ${idle.otherMemberCount}`,
          `Addon: ${this.addon._manifest?.name || 'not checked yet'}`,
          `Playback: ${current ? trackLabel(current) : 'idle'}`,
          `Queue: ${this.store.state.queue.length} upcoming songs`,
          `Loop: ${this.store.state.loopMode || 'off'}`,
          `Voice recognition: ${this.speech.enabled ? 'ONNX model active (wake phrase: Hey Bit)' : 'disabled'}`,
          `BitChord party: ${party ? party.code : 'not created'}`,
          `Empty-channel reset: ${idle.timeoutMinutes} minutes after the last member leaves`,
        ];
        if (idle.savedUntil > Date.now()) {
          lines.push(`Saved from cleanup until: ${new Intl.DateTimeFormat('en-US', { timeZone: idle.timeZone, dateStyle: 'medium', timeStyle: 'short' }).format(new Date(idle.savedUntil))}`);
        }
        return this.respond(lines.join('\n'), source);
      }
      default:
        throw new Error('Unknown command.');
    }
  }

  createPlayMenu(userId, results) {
    for (const [id, value] of this.pendingSearches) {
      if (value.expiresAt <= Date.now()) this.pendingSearches.delete(id);
    }
    const searchId = randomUUID().replaceAll('-', '').slice(0, 12);
    this.pendingSearches.set(searchId, { userId, results, expiresAt: Date.now() + 120_000 });
    const menu = new StringSelectMenuBuilder()
      .setCustomId(`bitchord:play:${userId}:${searchId}`)
      .setPlaceholder('Choose a song to add to the queue')
      .setMinValues(1)
      .setMaxValues(1)
      .addOptions(results.slice(0, 25).map((track, index) => ({
        label: sanitizeText(trackLabel(track), 100) || 'Unknown song',
        description: track.duration ? formatDuration(track.duration).slice(0, 100) : 'Add this song to playback',
        value: String(index),
      })));
    return [new ActionRowBuilder().addComponents(menu)];
  }

  createTransferMenu(userId) {
    const party = this.party.current;
    if (!party?.code) throw new Error('The bot is not hosting a BitChord party.');
    const members = (Array.isArray(party.members) ? party.members : [])
      .filter((member) => (member.memberId || member.id) !== party.ownMemberId);
    if (!members.length) throw new Error('There are no other members in the BitChord party to transfer ownership to.');
    const menu = new StringSelectMenuBuilder()
      .setCustomId(`bitchord:transfer:${userId}`)
      .setPlaceholder('Choose a current BitChord party member')
      .setMinValues(1)
      .setMaxValues(1)
      .addOptions(members.slice(0, 25).map((member) => {
        const memberId = member.memberId || member.id;
        return {
          label: sanitizeText(member.displayName || member.name || `Party member ${memberId}`, 100) || `Party member ${memberId}`,
          description: member.connected === false ? 'Disconnected from the party' : 'Connected to the party',
          value: String(memberId),
        };
      }));
    return [new ActionRowBuilder().addComponents(menu)];
  }

  async handleSelectMenu(interaction) {
    if (interaction.customId.startsWith('bitchord:play:')) {
      const [, , ownerId, searchId] = interaction.customId.split(':');
      if (interaction.user.id !== ownerId) {
        await interaction.reply({ content: 'Only the person who searched for these songs can select one.', ephemeral: true });
        return true;
      }
      const search = this.pendingSearches.get(searchId);
      if (!search || search.expiresAt <= Date.now()) {
        this.pendingSearches.delete(searchId);
        await interaction.update({ content: 'This song menu has expired. Run /play again to search.', components: [] });
        return true;
      }
      const index = Number(interaction.values[0]);
      const track = search.results[index];
      if (!track) {
        await interaction.update({ content: 'That search result is no longer available. Run /play again.', components: [] });
        return true;
      }
      await interaction.deferUpdate();
      try {
        await this.audio.addTrack(track);
        this.pendingSearches.delete(searchId);
        await interaction.editReply({ content: `Added to the queue: **${trackLabel(track)}**.`, components: [] });
      } catch (error) {
        await interaction.editReply({ content: `⚠️ ${sanitizeText(error.message, 1500)}`, components: [] });
      }
      return true;
    }

    if (interaction.customId.startsWith('bitchord:transfer:')) {
      const ownerId = interaction.customId.split(':')[2];
      if (interaction.user.id !== ownerId) {
        await interaction.reply({ content: 'Only the person who opened this ownership menu can use it.', ephemeral: true });
        return true;
      }
      const memberId = interaction.values[0];
      const member = (this.party.current?.members || []).find((item) => (item.memberId || item.id) === memberId);
      await interaction.deferUpdate();
      try {
        await this.party.transferOwnershipToMember(memberId);
        await interaction.editReply({
          content: `Ownership was handed off. **${sanitizeText(member?.displayName || 'The selected member', 100)}** is now the only remaining party member and becomes its host.`,
          components: [],
        });
      } catch (error) {
        await interaction.editReply({ content: `⚠️ ${sanitizeText(error.message, 1500)}`, components: [] });
      }
      return true;
    }
    return false;
  }

  async handleInteraction(interaction) {
    if (interaction.isStringSelectMenu?.()) {
      if (await this.handleSelectMenu(interaction)) return;
    }
    if (!interaction.isChatInputCommand()) return;
    if (interaction.guildId !== this.config.guildId()) {
      await interaction.reply({ content: 'This bot is configured for one fixed server.', ephemeral: true }).catch(() => {});
      return;
    }

    await interaction.deferReply({ ephemeral: true });
    try {
      const member = interaction.member;
      const userId = interaction.user.id;
      const name = interaction.commandName;
      let text;

      if (name === 'play') {
        await this.requireControl(member, 'play');
        const query = interaction.options.getString('song', true).trim();
        const results = await this.addon.search(query, 25);
        if (!results.length) {
          await interaction.editReply({ content: `No songs found for **${sanitizeText(query, 180)}**.` });
          return;
        }
        await interaction.editReply({
          content: `Search results for **${sanitizeText(query, 180)}**. Choose a song below; it will be queued if something is already playing.`,
          components: this.createPlayMenu(userId, results),
        });
        return;
      }

      if (name === 'pause' || name === 'resume' || name === 'previous' || name === 'stop' || name === 'shuffle') {
        text = await this.execute(name, { member, userId, source: 'slash' });
      } else if (name === 'loop') {
        text = await this.execute('loop', { member, userId, source: 'slash', args: { mode: interaction.options.getString('mode', true) } });
      } else if (name === 'seek') {
        text = await this.execute('seek', { member, userId, source: 'slash', args: { time: interaction.options.getString('time', true) } });
      } else if (name === 'end') {
        const subcommand = interaction.options.getSubcommand();
        text = await this.execute(subcommand === 'everything' ? 'end-everything' : 'party-end', { member, userId, source: 'slash' });
      } else if (name === 'start') {
        text = await this.execute('party-create', { member, userId, source: 'slash' });
      } else if (name === 'transfer') {
        await this.requireControl(member, 'party');
        const components = this.createTransferMenu(userId);
        const otherCount = (this.party.current?.members || []).filter((item) => (item.memberId || item.id) !== this.party.current?.ownMemberId).length;
        const note = otherCount > 1
          ? '\n\nNote: BitChord currently only promotes an unspecified remaining member when the host leaves. A selected member can be guaranteed the new host only when they are the sole other member.'
          : '\n\nSelecting this sole other member lets BitChord promote them when the bot leaves the party.';
        await interaction.editReply({ content: `Select the party member to receive ownership.${note}`, components });
        return;
      } else if (name === 'save') {
        text = await this.execute('save', { member, userId, source: 'slash' });
      } else if (name === 'status') {
        text = await this.execute('status', { member, userId, source: 'slash' });
      } else {
        throw new Error('Unknown command.');
      }

      const embed = new EmbedBuilder().setColor(0xfd3f57).setDescription(String(text).slice(0, 3900));
      await interaction.editReply({ embeds: [embed], components: [] });
    } catch (error) {
      await interaction.editReply({ content: `⚠️ ${sanitizeText(error.message, 1500)}`, embeds: [], components: [] }).catch(() => {});
    }
  }

  async handleVoiceUtterance(userId, transcript) {
    const parsedWake = stripWakePhrase(transcript);
    let commandText = '';
    if (parsedWake) {
      commandText = parsedWake.command;
      if (!commandText) {
        this.pendingWake.set(userId, { expires: Date.now() + 9000 });
        await this.audio.announce('Ready.');
        return;
      }
    } else {
      const pending = this.pendingWake.get(userId);
      if (!pending || pending.expires < Date.now()) {
        this.pendingWake.delete(userId);
        return;
      }
      commandText = transcript;
      this.pendingWake.delete(userId);
    }

    const parsed = parseVoiceCommand(commandText);
    if (parsed.action === 'empty') return;
    const guild = this.client.guilds.cache.get(this.config.guildId());
    const voiceMember = guild?.voiceStates.cache.get(userId)?.member;
    const member = voiceMember || guild?.members.cache.get(userId) || null;
    if (!member) return;
    try {
      if (parsed.action === 'unknown') {
        await this.audio.announce('I did not understand that command.');
        return;
      }
      const response = await this.execute(parsed.action, { member, userId, source: 'voice', args: parsed });
      console.info(`[speech] ${userId}: ${sanitizeText(transcript, 180)} -> ${sanitizeText(response, 180)}`);
    } catch (error) {
      await this.audio.announce(sanitizeText(error.message, 180));
    }
  }
}
