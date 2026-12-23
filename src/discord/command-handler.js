import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import QRCode from 'qrcode';
import { ActionRowBuilder, AttachmentBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, PermissionFlagsBits, StringSelectMenuBuilder } from 'discord.js';
import { formatDuration, trackLabel, parseTime, sanitizeText, formatQueueMessage, partyTrackForDisplay, partyQueueUpcomingTracks } from '../utils.js';
import { stripWakePhrase, parseVoiceCommand } from '../services/voice-command-parser.js';
import { partyCapacityForVoiceChannel } from '../services/party-client.js';
import { BOT_MANUAL_TITLE, BOT_MANUAL_LEGACY_TITLES, buildBotManualEmbeds } from './manual.js';
import { formatLiveLyricLines } from '../services/lyric-mixer.js';
import { identifyPlaylistProvider, shufflePlaylistTail } from '../services/playlist-resolver.js';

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

const CONTROL_ACTIONS = new Set(['pause', 'resume', 'previous', 'fwd', 'stop', 'seek', 'shuffle', 'loop', 'end-everything']);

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
  constructor({ client, config, store, audio, addon, party, speech, idleCleanup, lyrics, playlistResolver }) {
    Object.assign(this, { client, config, store, audio, addon, party, speech, idleCleanup, lyrics, playlistResolver });
    this.pendingWake = new Map();
    this.pendingSearches = new Map();
    this.liveLyricsDisplays = new Map();
    this.testAnnouncementInProgress = false;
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
    // Discord link buttons only accept HTTPS/HTTP/discord URLs. BitChord's
    // Android App Link opens the native app when its domain association is verified
    // and accepts the same custom-server query as the bitchord://party intent.
    const bitChordAppInviteUrl = 'https://bitchord.kushagrasingh.in/invite/' +
      encodeURIComponent(party.code) + '?server=' + encodeURIComponent(this.config.partyServer);
    const downloadButton = new ButtonBuilder()
      .setLabel('Download BitChord App')
      .setStyle(ButtonStyle.Link)
      .setURL('https://github.com/kushagrasinghx/BitChord/releases');
    const visitButton = new ButtonBuilder()
      .setLabel('Visit BitChord')
      .setStyle(ButtonStyle.Link)
      .setURL(bitChordInviteUrl);
    const appButton = new ButtonBuilder()
      .setLabel('BitChord App')
      .setStyle(ButtonStyle.Link)
      .setURL(bitChordAppInviteUrl);
    const buttonRow = new ActionRowBuilder().addComponents(downloadButton, visitButton, appButton);
    const embed = new EmbedBuilder()
      .setColor(0xfd3f57)
      .setDescription('Scan the QR code to open this party in BitChord.')
      .setImage(`attachment://${attachmentName}`);

    return channel.send({ embeds: [embed], files: [attachment], components: [buttonRow] });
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
    const trackId = String(current.id || current.videoId || trackLabel(current));

    const record = await this.lyrics.fetchTrack(current);
    if (!record?.tokens?.length) {
      throw new Error('I could not find synced lyrics for the song that is playing. Plain-text lyrics are not used.');
    }
    const lines = formatLiveLyricLines(record);
    if (!lines.length) {
      throw new Error('The available lyrics did not include usable timing information.');
    }
    const latest = this.store.state.current;
    if (!latest || String(latest.id || latest.videoId || trackLabel(latest)) !== trackId) {
      throw new Error('The song changed while I was loading its lyrics. Run /lyrics again for the current track.');
    }
    return {
      trackId,
      title: current.title || current.name || 'Lyrics',
      artist: current.artist || current.artists || '',
      duration: Number(current.duration) || 0,
      provider: record.provider || 'Synced lyrics',
      videoId: record.videoId || current.videoId || '',
      attribution: record.attribution || null,
      lines,
    };
  }

  getPlaybackPositionMs() {
    const startedAt = Number(this.store.state.currentStartedAt);
    if (!Number.isFinite(startedAt) || startedAt <= 0) return 0;
    const explicitPause = Number(this.store.state.currentPausedAt);
    const autoPause = Number(this.audio?.autoPausedAt);
    const anchor = explicitPause || (Number.isFinite(autoPause) && autoPause > 0 ? autoPause : Date.now());
    return Math.max(0, anchor - startedAt);
  }

  getLiveLyricLineIndex(lines, positionMs) {
    let low = 0;
    let high = lines.length - 1;
    let active = -1;
    while (low <= high) {
      const middle = (low + high) >> 1;
      if (lines[middle].startMs <= positionMs) {
        active = middle;
        low = middle + 1;
      } else {
        high = middle - 1;
      }
    }
    return active;
  }

  buildLiveLyricsEmbed(result, source, lineIndex, positionMs, paused, ending = '') {
    const escapeMarkdown = (value) => sanitizeText(value, 500).replace(/([_*\x60~|])/g, '\\$1');
    const previous = lineIndex > 0 ? result.lines[lineIndex - 1] : null;
    const current = lineIndex >= 0 ? result.lines[lineIndex] : null;
    const next = result.lines[lineIndex + 1] || null;
    const description = ending
      ? ending + '\n\n' + source.credit
      : [
          '━━━━━━━━━━━━━━━━━━━━',
          previous ? '*' + escapeMarkdown(previous.text) + '*' : null,
          current ? '**' + escapeMarkdown(current.text) + '**' : '♪ Waiting for the first timed line…',
          next ? '*' + escapeMarkdown(next.text) + '*' : null,
          '',
          source.credit,
        ].filter((line) => line !== null).join('\n');
    const footer = [
      result.artist ? sanitizeText(result.artist, 160) : null,
      paused ? 'Paused' : 'Live timed lyrics',
    ].filter(Boolean).join(' • ');
    return new EmbedBuilder()
      .setColor(0xfd3f57)
      .setAuthor({ name: source.label, url: source.url })
      .setTitle(sanitizeText(result.title, 240) || 'Live lyrics')
      .setDescription(description.slice(0, 4000))
      .setFooter({ text: footer.slice(0, 2048) });
  }

  async startLiveLyricsDisplay(interaction, result, source, userId) {
    const previous = this.liveLyricsDisplays.get(userId);
    if (previous) previous.stop();

    const initialPosition = this.getPlaybackPositionMs();
    const initialIndex = this.getLiveLyricLineIndex(result.lines, initialPosition);
    const initialPaused = Boolean(this.store.state.currentPausedAt) || this.audio?.player?.state?.status === 'autopaused';
    await interaction.editReply({
      embeds: [this.buildLiveLyricsEmbed(result, source, initialIndex, initialPosition, initialPaused)],
      components: [],
    });

    const display = {
      timer: null,
      stopped: false,
      running: false,
      lastKey: initialIndex + ':' + initialPaused,
      lastEditAt: Date.now(),
      expiresAt: Date.now() + 14 * 60 * 1000,
      stop: null,
    };
    const cleanup = () => {
      display.stopped = true;
      if (display.timer) clearTimeout(display.timer);
      display.timer = null;
      if (this.liveLyricsDisplays.get(userId) === display) this.liveLyricsDisplays.delete(userId);
    };
    display.stop = cleanup;
    this.liveLyricsDisplays.set(userId, display);

    const schedule = (delay = 300) => {
      if (display.stopped) return;
      display.timer = setTimeout(() => { void tick(); }, delay);
      display.timer.unref?.();
    };
    const finish = async (message) => {
      if (display.stopped) return;
      try {
        await interaction.editReply({
          embeds: [this.buildLiveLyricsEmbed(result, source, -1, this.getPlaybackPositionMs(),
            Boolean(this.store.state.currentPausedAt) || this.audio?.player?.state?.status === 'autopaused', message)],
          components: [],
        });
      } catch { /* The interaction token may have expired. */ }
      cleanup();
    };
    const tick = async () => {
      if (display.stopped || display.running) return;
      display.running = true;
      let nextDelay = 300;
      try {
        if (Date.now() >= display.expiresAt) {
          await finish('This live lyrics message has expired. Run /lyrics again to start a new session.');
          return;
        }
        const currentTrack = this.store.state.current;
        const currentTrackId = currentTrack
          ? String(currentTrack.id || currentTrack.videoId || trackLabel(currentTrack))
          : '';
        if (!currentTrack || currentTrackId !== result.trackId) {
          await finish('Playback changed, so this live lyrics session has ended. Run /lyrics again to follow the current song.');
          return;
        }
        const positionMs = this.getPlaybackPositionMs();
        const lineIndex = this.getLiveLyricLineIndex(result.lines, positionMs);
        const paused = Boolean(this.store.state.currentPausedAt) || this.audio?.player?.state?.status === 'autopaused';
        const key = lineIndex + ':' + paused;
        if (key !== display.lastKey) {
          const elapsedSinceEdit = Date.now() - display.lastEditAt;
          const remainingThrottle = Math.max(0, 1100 - elapsedSinceEdit);
          if (remainingThrottle > 0) {
            nextDelay = remainingThrottle;
          } else {
            await interaction.editReply({
              embeds: [this.buildLiveLyricsEmbed(result, source, lineIndex, positionMs, paused)],
              components: [],
            });
            display.lastKey = key;
            display.lastEditAt = Date.now();
          }
        }
      } catch (error) {
        console.warn('[lyrics] Live message update stopped: ' +
          sanitizeText(error?.message || error, 180));
        cleanup();
        return;
      } finally {
        display.running = false;
      }
      schedule(nextDelay);
    };
    schedule();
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
      case 'fwd':
        return this.respond(await this.audio.skip() ? 'Skipped to the next song.' : 'There is no song to skip.', source);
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

  async importPlaylist(interaction, rawUrl) {
    if (!this.playlistResolver?.resolve) throw new Error('Playlist imports are unavailable right now.');
    const queued = this.store.state.queue.length;
    const idleCanStartFirst = !this.store.state.current && this.audio.player?.state?.status === 'idle' && !this.audio.speakingDirect;
    const maxQueueLength = Math.max(1, Number(this.config.maxQueueLength) || 100);
    const capacity = Math.max(0, maxQueueLength - queued + (idleCanStartFirst ? 1 : 0));
    if (!capacity) throw new Error(`The upcoming queue is full (maximum ${maxQueueLength}). Clear or play some queued songs before importing a playlist.`);

    await interaction.editReply({ content: 'Reading playlist details…', embeds: [], components: [] });
    const playlist = await this.playlistResolver.resolve(rawUrl, { limit: capacity });
    if (!playlist.tracks?.length) throw new Error('No songs were found in that playlist.');
    await interaction.editReply({
      content: `Found **${sanitizeText(playlist.title, 150)}** from **${playlist.provider}** ( ${playlist.tracks.length} tracks ). Matching songs with the configured playback sources…`,
      embeds: [],
      components: [],
    });

    const matched = [];
    let completed = 0;
    const concurrency = 3;
    for (let offset = 0; offset < playlist.tracks.length; offset += concurrency) {
      const batch = playlist.tracks.slice(offset, offset + concurrency);
      const resolved = await Promise.all(batch.map(async (track) => {
        try {
          return await this.addon.findMatchingTrack(track.title, track.artist, {
            durationMs: Number.isFinite(Number(track.durationSeconds)) ? Number(track.durationSeconds) * 1000 : null,
          });
        } catch (error) {
          console.warn('[playlist] Could not match “' + sanitizeText(track.title, 100) + '”: ' +
            sanitizeText(error?.message || error, 160));
          return null;
        }
      }));
      matched.push(...resolved.filter(Boolean));
      completed += batch.length;
      if (completed < playlist.tracks.length && completed % 12 < concurrency) {
        await interaction.editReply({
          content: `Matching **${sanitizeText(playlist.title, 120)}**: ${completed}/${playlist.tracks.length} checked, ${matched.length} found…`,
          embeds: [],
          components: [],
        });
      }
    }

    if (!matched.length) {
      throw new Error('I could not match any songs from that playlist using the configured addon sources.');
    }

    // Keep the playlist's first available match at the front. Shuffle only
    // the remaining songs, preserving duplicate playlist entries.
    const ordered = [matched[0], ...shufflePlaylistTail(matched.slice(1))];
    const queueResult = await this.audio.addTracks(ordered);
    const unavailable = playlist.tracks.length - matched.length;
    const current = queueResult.startedTrack;
    const startedLine = current
      ? `Current playback: **${sanitizeText(trackLabel(current), 180)}**.`
      : 'The playlist was added to the queue; playback will start when the player is ready.';
    const details = [
      `Imported **${sanitizeText(playlist.title, 150)}** from **${playlist.provider}**.`,
      startedLine,
      `Added ${queueResult.added} playlist track(s); the remaining matches were shuffled.`,
      unavailable ? `Skipped ${unavailable} track(s) that could not be matched.` : null,
      queueResult.skipped ? `The queue limit prevented ${queueResult.skipped} more track(s) from being added.` : null,
      playlist.truncated ? 'The provider or queue limit restricted how many playlist entries could be read.' : null,
      'Existing playback and queued songs were kept; the playlist was added after the songs already waiting.',
    ].filter(Boolean);
    return details.join('\n');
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

      if (name === 'test') {
        if (this.store.state.settings.temporaryTestCommandUsed || this.testAnnouncementInProgress) {
          throw new Error('The temporary /test command has already been used and is being retired.');
        }
        this.testAnnouncementInProgress = true;
        try {
          const message = interaction.options.getString('message', true).trim();
          if (!message) throw new Error('Enter the announcement message you want posted.');
          const channel = interaction.channel;
          if (!channel?.isTextBased?.() || typeof channel.send !== 'function' ||
              channel.guild?.id !== this.config.guildId()) {
            throw new Error('Run /test in a regular text channel in the configured server.');
          }

          await channel.send({ content: message, allowedMentions: { parse: [] } });

          let stateSaved = true;
          try {
            await this.store.update((state) => {
              state.settings.temporaryTestCommandUsed = true;
            });
          } catch (error) {
            stateSaved = false;
            this.store.state.settings.temporaryTestCommandUsed = true;
            console.error('[discord] Could not persist temporary /test retirement: ' +
              sanitizeText(error?.message || error, 220));
          }

          let commandRemoved = false;
          try {
            if (interaction.guild?.commands && interaction.commandId) {
              await interaction.guild.commands.delete(interaction.commandId);
              commandRemoved = true;
            }
          } catch (error) {
            console.warn('[discord] Could not immediately remove the temporary /test command: ' +
              sanitizeText(error?.message || error, 220));
          }

          const retirement = commandRemoved
            ? 'The temporary /test command has been removed.'
            : 'The temporary /test command is disabled and will be removed during startup synchronization.';
          const storageNote = stateSaved ? '' :
            ' The announcement was posted, but the retirement flag could not be saved; check the bot storage before restarting.';
          await interaction.editReply({
            content: 'The announcement was posted in this channel. ' + retirement + storageNote,
            embeds: [],
            components: [],
          });
        } finally {
          this.testAnnouncementInProgress = false;
        }
        return;
      }

      if (name === 'lyrics') {
        const result = await this.execute('lyrics', { member, userId, source: 'slash' });
        await this.startLiveLyricsDisplay(interaction, result, lyricsSource(result), userId);
        return;
      }

      if (name === 'play') {
        await this.requireControl(member, 'play');
        const query = interaction.options.getString('query', true).trim();
        let isPlaylist = false;
        try {
          identifyPlaylistProvider(query);
          isPlaylist = true;
        } catch {
          isPlaylist = false;
        }
        if (isPlaylist) {
          const result = await this.importPlaylist(interaction, query);
          await interaction.editReply({
            embeds: [new EmbedBuilder().setColor(0xfd3f57).setDescription(result.slice(0, 3900))],
            content: null,
            components: [],
          });
          return;
        }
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

      if (name === 'pause' || name === 'resume' || name === 'previous' || name === 'fwd' || name === 'stop' || name === 'shuffle' || name === 'queue') {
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
