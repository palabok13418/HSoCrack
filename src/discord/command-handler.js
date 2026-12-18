import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, PermissionFlagsBits, StringSelectMenuBuilder } from 'discord.js';
import { formatDuration, trackLabel, parseTime, sanitizeText, formatQueueMessage, partyTrackForDisplay, partyQueueUpcomingTracks } from '../utils.js';
import { stripWakePhrase, parseVoiceCommand } from '../services/voice-command-parser.js';
import { partyCapacityForVoiceChannel } from '../services/party-client.js';
import { formatLyricWords, selectLyricFrame } from '../services/lyrics-service.js';

const { version: BOT_VERSION } = createRequire(import.meta.url)('../../package.json');

const CONTROL_ACTIONS = new Set(['pause', 'resume', 'previous', 'stop', 'seek', 'shuffle', 'loop', 'end-everything']);

export class CommandHandler {
  constructor({ client, config, store, audio, addon, party, speech, idleCleanup, lyrics }) {
    Object.assign(this, { client, config, store, audio, addon, party, speech, idleCleanup, lyrics });
    this.pendingWake = new Map();
    this.pendingSearches = new Map();
    this.lyricsSessions = new Map();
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

  currentLyricsPositionMs() {
    const startedAt = Number(this.store.state.currentStartedAt) || 0;
    if (!startedAt) return 0;
    const pausedAt = Number(this.store.state.currentPausedAt) || 0;
    return Math.max(0, (pausedAt || Date.now()) - startedAt);
  }

  createLyricsEmbed(track, result, positionMs) {
    const frame = selectLyricFrame(result.lines, positionMs);
    const previous = frame.previous?.text
      ? '-# ' + sanitizeText(frame.previous.text, 180).replace(/([*_~])/g, '\\$1')
      : '';
    const current = frame.current ? formatLyricWords(frame.current, positionMs) : '*Lyrics not available.*';
    const next = frame.next?.text
      ? '-# ' + sanitizeText(frame.next.text, 180).replace(/([*_~])/g, '\\$1')
      : '';
    const description = [previous, current, next].filter(Boolean).join('\n\n');
    const cells = 12;
    const filled = Math.round(frame.progress * cells);
    const progressBar = '━'.repeat(filled) + '─'.repeat(cells - filled);
    const embed = new EmbedBuilder()
      .setColor(0xfd3f57)
      .setTitle('🎤 ' + sanitizeText(track.title, 200))
      .setDescription(description + '\n\n' + progressBar)
      .setFooter({ text: result.source + ' · ' + formatDuration(positionMs / 1000) + ' · synchronized lyrics' });
    if (result.attributionUrl) {
      const label = result.attributionLabel || 'lrc.red';
      embed.addFields({ name: 'Lyrics credit', value: '[' + label + '](' + result.attributionUrl + ')', inline: true });
    }
    const artist = sanitizeText(track.artist || '', 180);
    if (artist) embed.setAuthor({ name: artist });
    try {
      const artwork = new URL(track.artwork || '');
      if (['http:', 'https:'].includes(artwork.protocol)) embed.setThumbnail(artwork.toString());
    } catch { /* Artwork is optional. */ }
    return embed;
  }

  lyricsControls(sessionId) {
    const stop = new ButtonBuilder()
      .setCustomId('bitchord:lyrics:stop:' + sessionId)
      .setLabel('Stop lyrics')
      .setStyle(ButtonStyle.Secondary);
    return [new ActionRowBuilder().addComponents(stop)];
  }

  async startLyricsDisplay(interaction) {
    const track = this.store.state.current;
    if (!track) throw new Error('Start a song before running /lyrics.');
    if (!this.lyrics) throw new Error('The lyrics service is unavailable in this build.');
    const result = await this.lyrics.lookup(track);
    const positionMs = this.currentLyricsPositionMs();
    const sessionId = randomUUID().replaceAll('-', '').slice(0, 12);

    for (const [existingId, existing] of this.lyricsSessions) {
      if (existing.channelId === interaction.channelId) {
        await this.finishLyricsDisplay(existingId, 'Replaced by a new lyrics request.');
      }
    }

    await interaction.editReply({
      embeds: [this.createLyricsEmbed(track, result, positionMs)],
      components: this.lyricsControls(sessionId),
    });
    const message = await interaction.fetchReply();
    const identity = String(track.id || track.videoId || track.title + '|' + (track.artist || ''));
    this.lyricsSessions.set(sessionId, {
      id: sessionId,
      channelId: interaction.channelId,
      ownerId: interaction.user.id,
      message,
      trackIdentity: identity,
      track,
      result,
      timer: null,
    });
    this.scheduleLyricsUpdate(sessionId);
  }

  scheduleLyricsUpdate(sessionId) {
    const session = this.lyricsSessions.get(sessionId);
    if (!session) return;
    clearTimeout(session.timer);
    session.timer = setTimeout(() => {
      void this.refreshLyricsDisplay(sessionId);
    }, this.store.state.currentPausedAt ? 5000 : 1200);
    session.timer.unref?.();
  }

  async refreshLyricsDisplay(sessionId) {
    const session = this.lyricsSessions.get(sessionId);
    if (!session) return;
    const current = this.store.state.current;
    const identity = current ? String(current.id || current.videoId || current.title + '|' + (current.artist || '')) : '';
    if (!current || identity !== session.trackIdentity) {
      await this.finishLyricsDisplay(sessionId, 'Playback changed; the lyrics display has ended.');
      return;
    }
    try {
      await session.message.edit({
        embeds: [this.createLyricsEmbed(session.track, session.result, this.currentLyricsPositionMs())],
        components: this.lyricsControls(sessionId),
      });
      this.scheduleLyricsUpdate(sessionId);
    } catch (error) {
      console.warn('[lyrics] Live lyrics message stopped updating: ' + sanitizeText(error?.message || error, 160));
      await this.finishLyricsDisplay(sessionId);
    }
  }

  async finishLyricsDisplay(sessionId, reason = '', updateMessage = true) {
    const session = this.lyricsSessions.get(sessionId);
    if (!session) return false;
    clearTimeout(session.timer);
    this.lyricsSessions.delete(sessionId);
    if (updateMessage && reason) {
      const embed = new EmbedBuilder().setColor(0x737780).setTitle('Lyrics display ended').setDescription(reason);
      await session.message.edit({ embeds: [embed], components: [] }).catch(() => {});
    }
    return true;
  }

  async handleLyricsButton(interaction) {
    const sessionId = interaction.customId.slice('bitchord:lyrics:stop:'.length);
    const session = this.lyricsSessions.get(sessionId);
    if (!session) {
      await interaction.reply({ content: 'This lyrics display has already ended.', ephemeral: true });
      return;
    }
    if (interaction.user.id !== session.ownerId) {
      await interaction.reply({ content: 'Only the person who started this lyrics display can stop it.', ephemeral: true });
      return;
    }
    await this.finishLyricsDisplay(sessionId, '', false);
    await interaction.update({ content: 'Lyrics display stopped.', embeds: [], components: [] });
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
      case 'queue': {
        const party = this.party.current;
        const partyQueue = partyQueueUpcomingTracks(party?.queue);
        if (party && partyQueue !== null) {
          const current = partyTrackForDisplay(party.playback?.track) || this.store.state.current;
          return this.respond(
            `**Bot-hosted BitChord party queue**\n${formatQueueMessage(current, partyQueue)}`,
            source,
          );
        }
        return this.respond(formatQueueMessage(this.store.state.current, this.store.state.queue), source);
      }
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
        const guildId = this.config.guildId();
        const channelId = this.config.voiceChannelId();
        const channel = await this.client.channels.fetch(channelId);
        if (!channel?.isVoiceBased?.() || channel.guild?.id !== guildId) {
          throw new Error('The configured party voice channel is unavailable or is not inside the configured Discord server.');
        }
        const maxMembers = partyCapacityForVoiceChannel(channel);
        const party = await this.party.create({ maxMembers });
        await this.idleCleanup.refresh();
        return this.respond(
          party.alreadyExisted
            ? `The bot is already hosting BitChord party **${party.code}** (capacity: ${party.maxMembers || maxMembers}/10). ${party.inviteUrl}`
            : `Created BitChord party **${party.code}** (capacity: ${party.maxMembers}/10, based on the current voice-channel participants). ${party.inviteUrl}`,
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
        const [idle, addonChecks] = await Promise.all([
          this.idleCleanup.snapshot(),
          this.addon.testAll({ query: this.store.state.current ? trackLabel(this.store.state.current) : '' }),
        ]);
        const current = this.store.state.current;
        const party = this.party.current;
        const botCount = (idle.otherBotCount || 0) + (idle.botPresent ? 1 : 0);
        const voiceSummary = [
          `${idle.humanMemberCount} user${idle.humanMemberCount === 1 ? '' : 's'}`,
          `${botCount} bot${botCount === 1 ? '' : 's'}`,
          `${idle.totalMemberCount} total participant${idle.totalMemberCount === 1 ? '' : 's'}`,
        ].join(' · ');
        const lines = [
          `Bot version: v${BOT_VERSION}`,
          `Voice connection: ${idle.botPresent ? 'connected to the fixed voice channel' : 'not in the fixed voice channel'}`,
          `Voice call: ${voiceSummary}`,
          'Addon health checks (all 3 slots):',
          ...addonChecks.map((check) => {
            if (check.status === 'not-configured') return `${check.index}. Not configured`;
            const label = `${check.index}. ${check.name} v${check.version}`;
            const status = check.status === 'pass' ? 'PASS' : check.status === 'reachable' ? 'REACHABLE' : 'FAIL';
            return `${label} — ${status} (${check.stage}): ${check.detail}`;
          }),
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

    return false;
  }

  async handleInteraction(interaction) {
    if (interaction.isStringSelectMenu?.()) {
      if (await this.handleSelectMenu(interaction)) return;
    }
    if (interaction.isButton?.() && interaction.customId.startsWith('bitchord:lyrics:stop:')) {
      await this.handleLyricsButton(interaction);
      return;
    }
    if (!interaction.isChatInputCommand()) return;
    if (interaction.guildId !== this.config.guildId()) {
      await interaction.reply({ content: 'This bot is configured for one fixed server.', ephemeral: true }).catch(() => {});
      return;
    }

    await interaction.deferReply({ ephemeral: interaction.commandName !== 'lyrics' });
    try {
      const member = interaction.member;
      const userId = interaction.user.id;
      const name = interaction.commandName;
      let text;

      if (name === 'lyrics') {
        await this.startLyricsDisplay(interaction);
        return;
      }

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

      if (name === 'pause' || name === 'resume' || name === 'previous' || name === 'stop' || name === 'shuffle' || name === 'queue') {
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
