import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import QRCode from 'qrcode';
import { ActionRowBuilder, AttachmentBuilder, EmbedBuilder, PermissionFlagsBits, StringSelectMenuBuilder } from 'discord.js';
import { formatDuration, trackLabel, parseTime, sanitizeText, formatQueueMessage, partyTrackForDisplay, partyQueueUpcomingTracks } from '../utils.js';
import { stripWakePhrase, parseVoiceCommand } from '../services/voice-command-parser.js';
import { partyCapacityForVoiceChannel } from '../services/party-client.js';
import { BOT_MANUAL_TITLE, BOT_MANUAL_LEGACY_TITLES, buildBotManualEmbeds } from './manual.js';
import { formatSyncedLyricPages } from '../services/lyric-mixer.js';

const { version: BOT_VERSION } = createRequire(import.meta.url)('../../package.json');

const LYRIC_PROVIDER_SOURCES = {
  'lrc.red': { url: 'https://lrc.red/', label: 'lrc.red' },
  PaxSenix: { url: 'https://lyrics.paxsenix.org/', label: 'PaxSenix' },
  BiniLyrics: { url: 'https://www.binimum.org/', label: 'BiniLyrics' },
  BetterLyrics: { url: 'https://docs.betterlyrics.org/', label: 'Better Lyrics' },
  LyricsPlus: { url: 'https://lyricsplus.binimum.org/', label: 'LyricsPlus' },
  Unison: { url: 'https://unison.betterlyrics.org/', label: 'Unison' },
};

function lyricsSource(record) {
  const provider = String(record?.provider || 'Synced lyrics');
  const source = LYRIC_PROVIDER_SOURCES[provider] || { url: 'https://github.com/palabok13418/HSoCrack', label: provider };
  if (provider !== 'Unison') {
    return {
      label: 'Synced lyrics · ' + source.label,
      url: source.url,
      credit: 'Lyrics via [' + source.label + '](' + source.url + ').',
    };
  }

  const videoId = String(record?.attribution?.videoId || record?.videoId || '');
  const songUrl = /^[A-Za-z0-9_-]{11}$/.test(videoId)
    ? 'https://unison.betterlyrics.org/song/' + encodeURIComponent(videoId)
    : source.url;
  const submitter = record?.attribution?.submitter;
  const displayName = sanitizeText(submitter?.displayName || 'community contributor', 80)
    .replace(/[\[\]()*_~`|]/g, '');
  const keyId = String(submitter?.keyId || '');
  const contributorUrl = /^[a-f0-9]{32,64}$/i.test(keyId)
    ? 'https://unison.betterlyrics.org/curator/' + encodeURIComponent(keyId)
    : songUrl;
  return {
    label: 'Lyrics from Unison',
    url: songUrl,
    credit: '[Lyrics from Unison](' + songUrl + ') · [Submitted by ' + displayName + '](' + contributorUrl + ').',
  };
}

const CONTROL_ACTIONS = new Set(['pause', 'resume', 'previous', 'stop', 'seek', 'shuffle', 'loop', 'end-everything']);

export function isUnknownInteractionError(error) {
  const code = Number(error?.code ?? error?.rawError?.code ?? error?.data?.code);
  return code === 10062 || /unknown interaction/i.test(String(error?.message || ''));
}

function interactionLabel(interaction) {
  const kind = interaction?.isChatInputCommand?.()
    ? '/' + String(interaction.commandName || 'unknown')
    : interaction?.isStringSelectMenu?.()
      ? 'select-menu'
      : 'component';
  return kind + ' id=' + String(interaction?.id || 'unknown');
}

export class CommandHandler {
  constructor({ client, config, store, audio, addon, party, speech, idleCleanup, lyrics }) {
    Object.assign(this, { client, config, store, audio, addon, party, speech, idleCleanup, lyrics });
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

  async publishPartyAnnouncement(party) {
    const channelId = this.config.partyAnnouncementChannelId;
    const channel = await this.client.channels.fetch(channelId);
    if (!channel?.isTextBased?.() || typeof channel.send !== 'function' ||
        channel.guild?.id !== this.config.guildId()) {
      throw new Error('The configured BitChord announcement channel is unavailable, is not a text channel, or is outside the configured Discord server.');
    }

    const qrBuffer = await QRCode.toBuffer(party.inviteUrl, {
      type: 'png',
      errorCorrectionLevel: 'H',
      width: 512,
      margin: 3,
    });
    const attachmentName = 'hso-crack-bitchord-party-qr.png';
    const attachment = new AttachmentBuilder(qrBuffer, {
      name: attachmentName,
    });
    const bitChordInviteUrl = 'https://bitchord-8bw.pages.dev/invite/' + encodeURIComponent(party.code);
    const embed = new EmbedBuilder()
      .setColor(0xfd3f57)
      .setDescription([
        '[Download BitChord App](https://github.com/kushagrasinghx/BitChord/releases)',
        `[Visit BitChord](${bitChordInviteUrl})`,
        '',
        'Scan the QR code to open this party in BitChord.',
      ].join('\n'))
      .setImage(`attachment://${attachmentName}`);

    return channel.send({ embeds: [embed], files: [attachment] });
  }

  async publishManual() {
    const channel = await this.client.channels.fetch(this.config.manualChannelId);
    if (!channel?.isTextBased?.() || typeof channel.send !== 'function' || channel.guild?.id !== this.config.guildId()) {
      throw new Error('The configured manual channel is unavailable or is not a text channel in this server.');
    }
    const pinned = await channel.messages.fetchPinned().catch(() => null);
    const recent = await channel.messages.fetch({ limit: 50 }).catch(() => null);
    const messages = new Map();
    for (const message of [...(pinned?.values?.() || []), ...(recent?.values?.() || [])]) messages.set(message.id, message);
    const existing = [...messages.values()].find((message) => message.author?.id === this.client.user?.id &&
      message.embeds?.some((embed) => [BOT_MANUAL_TITLE, ...BOT_MANUAL_LEGACY_TITLES].includes(embed.title)));
    const payload = { embeds: buildBotManualEmbeds() };
    const manualMessage = existing ? await existing.edit(payload) : await channel.send(payload);
    if (!manualMessage.pinned) {
      await manualMessage.pin().catch((error) => {
        console.warn('[manual] Guide was posted but could not be pinned: ' + sanitizeText(error?.message || error, 160));
      });
    }
    console.info('[manual] Bot guide ' + (existing ? 'updated' : 'posted') + ' in the configured manual channel.');
    return manualMessage;
  }

  async getCurrentLyrics() {
    const current = this.store.state.current;
    if (!current) throw new Error('Nothing is playing right now. Start a song, then run /lyrics.');
    if (!this.lyrics?.fetchTrack) throw new Error('Synced lyrics are not available right now.');

    const record = await this.lyrics.fetchTrack(current);
    if (!record?.tokens?.length) {
      throw new Error('I could not find synced lyrics for the song that is playing. Plain-text lyrics are not used.');
    }
    const pages = formatSyncedLyricPages(record, 3400);
    if (!pages.length) {
      throw new Error('The available lyrics did not include usable timing information.');
    }
    return {
      title: current.title || current.name || 'Lyrics',
      artist: current.artist || current.artists || '',
      provider: record.provider || 'Synced lyrics',
      videoId: record.videoId || current.videoId || '',
      attribution: record.attribution || null,
      pages,
    };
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
      case 'mute': {
        const party = this.party?.current;
        if (!party?.code) throw new Error('/mute is only available while HSoCrack is hosting a BitChord party.');
        const ownMemberId = String(party.ownMemberId || '');
        if (!ownMemberId) throw new Error('HSoCrack could not verify its BitChord party membership. Try again after the party finishes syncing.');
        const hasOtherPartyMember = Array.isArray(party.members) && party.members.some((entry) => {
          const id = String(entry?.memberId || entry?.id || entry?.userId || '');
          return Boolean(id && id !== ownMemberId);
        });
        if (!hasOtherPartyMember) throw new Error('/mute becomes available after at least one other person joins the BitChord party.');
        const guild = this.client?.guilds?.cache?.get?.(this.config.guildId());
        const voiceChannelId = member?.voice?.channelId || guild?.voiceStates?.cache?.get?.(userId)?.channelId || null;
        if (voiceChannelId !== this.config.voiceChannelId()) throw new Error('Join HSoCrack’s configured Discord voice channel before using /mute.');
        if (!this.store.state.current || !['playing', 'buffering'].includes(this.audio.player?.state?.status)) {
          throw new Error('There is no active music stream to mute right now.');
        }
        const { mutedForUser, outputMuted } = this.audio.toggleOutputMuteForUser(userId);
        if (mutedForUser) {
          return this.respond(
            'HSoCrack is now silent for everyone in the Discord voice channel. BitChord party playback keeps running. Your mute request clears automatically when you leave this voice channel; run /mute again to remove your request early.',
            source,
          );
        }
        if (outputMuted) {
          return this.respond(
            'Your mute request is cleared, but HSoCrack remains silent for the call while another member still has an active /mute request.',
            source,
          );
        }
        return this.respond('HSoCrack’s Discord audio is audible again. BitChord party playback was never paused.', source);
      }
      case 'lyrics':
        return this.getCurrentLyrics();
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

        if (!this.party.current?.announcementMessageId) {
          try {
            const announcement = await this.publishPartyAnnouncement(party);
            if (announcement?.id) {
              await this.store.update((state) => {
                if (state.party?.code === party.code) {
                  state.party.announcementMessageId = announcement.id;
                  state.party.announcementChannelId = this.config.partyAnnouncementChannelId;
                }
              });
            }
          } catch (error) {
            console.warn(`[party] Could not post the QR announcement in channel ${this.config.partyAnnouncementChannelId}: ${sanitizeText(error?.message || error, 180)}`);
            throw new Error(`BitChord party ${party.code} was created, but its announcement could not be posted. Check the bot's permissions in <#${this.config.partyAnnouncementChannelId}> and run /start party again to retry.`);
          }
        }

        return this.respond('BitChord party created.', source);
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
        const [idle, addonChecks, catalogChecks] = await Promise.all([
          this.idleCleanup.snapshot(),
          this.addon.testAll({ query: this.store.state.current ? trackLabel(this.store.state.current) : '' }),
          this.addon.testCatalogs(),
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
          'Additional catalogue sources:',
          ...catalogChecks.map((check) => check.name + ': ' + check.status.toUpperCase() + ' — ' + check.detail),
          `Playback: ${current ? trackLabel(current) : 'idle'}`,
          `Queue: ${this.store.state.queue.length} upcoming songs`,
          `Loop: ${this.store.state.loopMode || 'off'}`,
          `Voice recognition: ${this.speech.enabled ? 'ONNX model active (wake phrase: Hey Bit)' : 'disabled'}`,
          `AutoMix: ${this.audio.autoMix?.status || 'unavailable'} (beat, harmonic-key and vocal-band analysis)`,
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
    try {
      return await this.processInteraction(interaction);
    } catch (error) {
      if (isUnknownInteractionError(error)) {
        console.warn('[discord] Ignored expired interaction response: ' + interactionLabel(interaction) +
          ' (Discord error 10062; acknowledgement window or interaction token expired).');
        return false;
      }

      console.error('[discord] Interaction handler failed for ' + interactionLabel(interaction) +
        ': ' + sanitizeText(error?.message || error, 300));
      if (interaction?.isRepliable?.()) {
        const payload = { content: '⚠️ The command could not be completed. Please try again.' };
        if (interaction.deferred || interaction.replied) {
          await interaction.editReply(payload).catch((replyError) => {
            if (isUnknownInteractionError(replyError)) {
              console.warn('[discord] Error reply skipped because the interaction expired: ' + interactionLabel(interaction));
            } else {
              console.warn('[discord] Could not send interaction error reply: ' + sanitizeText(replyError?.message || replyError, 220));
            }
          });
        } else {
          await interaction.reply({ ...payload, ephemeral: true }).catch((replyError) => {
            if (isUnknownInteractionError(replyError)) {
              console.warn('[discord] Initial interaction reply expired: ' + interactionLabel(interaction));
            } else {
              console.warn('[discord] Could not acknowledge interaction: ' + sanitizeText(replyError?.message || replyError, 220));
            }
          });
        }
      }
      return false;
    }
  }

  async processInteraction(interaction) {
    if (interaction.isStringSelectMenu?.()) {
      if (await this.handleSelectMenu(interaction)) return;
    }
    if (!interaction.isChatInputCommand()) return;
    if (interaction.guildId !== this.config.guildId()) {
      await interaction.reply({ content: 'This bot is configured for one fixed server.', ephemeral: true }).catch(() => {});
      return;
    }

    const name = interaction.commandName;
    await interaction.deferReply({ ephemeral: true });
    try {
      const member = interaction.member;
      const userId = interaction.user.id;
      let text;

      if (name === 'lyrics') {
        const result = await this.execute('lyrics', { member, userId, source: 'slash' });
        const pages = result.pages;
        const source = lyricsSource(result);
        const first = new EmbedBuilder()
          .setColor(0xfd3f57)
          .setAuthor({ name: source.label, url: source.url })
          .setTitle(result.title)
          .setDescription(pages[0] + '\n\n' + source.credit);
        first.setFooter({ text: (result.artist ? result.artist + ' • ' : '') + (pages.length > 1 ? 'Page 1/' + pages.length : 'Timestamps are relative to the start of the song') });
        await interaction.editReply({ embeds: [first], components: [] });
        for (let index = 1; index < pages.length; index++) {
          const embed = new EmbedBuilder()
            .setColor(0xfd3f57)
            .setAuthor({ name: source.label, url: source.url })
            .setTitle(result.title + ' (continued)')
            .setDescription(pages[index]);
          embed.setFooter({ text: (result.artist ? result.artist + ' • ' : '') + 'Page ' + (index + 1) + '/' + pages.length + ' · timestamps are relative to the start of the song' });
          await interaction.followUp({ embeds: [embed], ephemeral: true });
        }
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
      } else if (name === 'mute') {
        text = await this.execute('mute', { member, userId, source: 'slash' });
      } else if (name === 'loop') {
        text = await this.execute('loop', { member, userId, source: 'slash', args: { mode: interaction.options.getString('mode', true) } });
      } else if (name === 'seek') {
        text = await this.execute('seek', { member, userId, source: 'slash', args: { time: interaction.options.getString('time', true) } });
      } else if (name === 'end') {
        const subcommand = interaction.options.getSubcommand();
        text = await this.execute(subcommand === 'everything' ? 'end-everything' : 'party-end', { member, userId, source: 'slash' });
      } else if (name === 'start') {
        await this.execute('party-create', { member, userId, source: 'slash' });
        await interaction.deleteReply().catch(() => {});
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
      if (isUnknownInteractionError(error)) {
        console.warn('[discord] Command result could not be delivered because the interaction expired: ' +
          interactionLabel(interaction));
        return;
      }
      await interaction.editReply({ content: `⚠️ ${sanitizeText(error.message, 1500)}`, embeds: [], components: [] }).catch((replyError) => {
        if (isUnknownInteractionError(replyError)) {
          console.warn('[discord] Command error reply skipped because the interaction expired: ' +
            interactionLabel(interaction));
        } else {
          console.warn('[discord] Command error reply failed: ' + sanitizeText(replyError?.message || replyError, 220));
        }
      });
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
