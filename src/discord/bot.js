import { Client, GatewayIntentBits, REST, Routes } from 'discord.js';
import { commandData } from './commands.js';
import { CommandHandler } from './command-handler.js';
import { AddonChain } from '../services/addon-client.js';
import { StateStore, getRecoveryPositionMs } from '../services/state-store.js';
import { BitChordPartyClient } from '../services/party-client.js';
import { AudioService } from '../services/audio-player.js';
import { SpeechService } from '../services/speech.js';
import { VoiceChannelStatusService } from '../services/voice-channel-status.js';
import { IdleCleanupService } from '../services/idle-cleanup.js';
import { AutoMixService } from '../services/automix.js';
import { LyricMixerService } from '../services/lyric-mixer.js';
import { PlaylistResolver } from '../services/playlist-resolver.js';
import { RolesPanelService } from './roles-panel.js';
import { LinksChannelService } from './links-channel.js';
import { PartyAnnouncementChannelLock } from './party-channel-lock.js';
import { ReadOnlyChannelsService } from './read-only-channels.js';
import { MinecraftServerStatusService } from './minecraft-server-status.js';
import { MinecraftWhitelistService } from './minecraft-whitelist.js';

export async function startBot(config) {
  const store = new StateStore(config.stateFile);
  await store.load();
  const gatewayIntents = [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildVoiceStates,
    GatewayIntentBits.GuildMessages,
  ];
  // Message Content is only needed for the owner-only !turn off mc ping command.
  // Keep it disabled until the separate Minecraft server-status feature is enabled.
  if (config.minecraftServerStatusEnabled) gatewayIntents.push(GatewayIntentBits.MessageContent);
  const client = new Client({ intents: gatewayIntents });

  const addon = new AddonChain([config.addonManifestUrl, ...(config.addonFallbackManifestUrls || [])], {
    jamendoClientId: config.jamendoClientId,
    audiusRestreamAuthorized: config.audiusRestreamAuthorized,
  });
  console.info(`[addon] Configured ${addon.clients.length} addon source(s) (primary + ${addon.clients.length - 1} fallback(s)).`);
  if (store.state.settings.quality) addon.setQuality(store.state.settings.quality);
  const party = new BitChordPartyClient({ server: config.partyServer, appId: config.clientId, store, client, guildId: config.guildId() });
  const lyrics = new LyricMixerService();
  const playlistResolver = new PlaylistResolver();
  const autoMix = new AutoMixService({ enabled: config.autoMixEnabled, modelPath: config.automixModelPath, ffmpegPath: config.ffmpegPath, addon, threads: 1, lyricMixer: lyrics });
  console.info('[automix] ' + autoMix.status + '.');
  const audio = new AudioService({ client, config, store, addon, party, autoMix });
  const channelStatus = new VoiceChannelStatusService({ client, config, store });
  const speech = new SpeechService({
    modelPath: config.voskModelPath,
    onUtterance: async (userId, text) => handler.handleVoiceUtterance(userId, text),
  });
  const idleCleanup = new IdleCleanupService({ client, config, store, audio, party });
  const handler = new CommandHandler({ client, config, store, audio, addon, party, speech, idleCleanup, lyrics, playlistResolver });
  const rolesPanel = new RolesPanelService({ client, config });
  const linksChannel = new LinksChannelService({ client, config });
  const partyChannelLock = new PartyAnnouncementChannelLock({ client, config });
  const readOnlyChannels = new ReadOnlyChannelsService({ client, config });
  const minecraftServerStatus = new MinecraftServerStatusService({ client, config });
  const minecraftWhitelist = new MinecraftWhitelistService({ client, config, store });
  audio.onPlaybackUpdate = async () => {
    await Promise.allSettled([channelStatus.sync(), idleCleanup.refresh()]);
  };
  let partyPlaybackQueue = Promise.resolve();
  party.onEnded = () => audio.clearOutputMutes();
  party.onQueue = () => {
    void audio.refreshAutoMix().catch((error) => {
      console.warn('[automix] BitChord queue preloading failed: ' + error.message);
    });
  };
  party.onPlayback = (playback) => {
    // Return the rejecting task to BitChordPartyClient so it can retry this
    // playback sequence, but keep the internal serial queue usable afterward.
    const task = partyPlaybackQueue.then(() => audio.handlePartyPlayback(playback));
    partyPlaybackQueue = task.catch((error) => {
      console.warn(`[party] Could not relay party track to Discord: ${error.message}`);
    });
    void task.then(() => audio.refreshAutoMix()).catch((error) => {
      console.warn('[automix] Could not prepare the next BitChord track: ' + error.message);
    });
    return task;
  };

  let reconnecting = false;
  const joinFixedVoice = async () => {
    if (reconnecting) return;
    reconnecting = true;
    try {
      await audio.connectToFixedChannel();
    } catch (error) {
      console.error(`[startup] Fixed voice channel connection failed: ${error.message}`);
      const retry = setTimeout(() => { void joinFixedVoice(); }, 15000);
      retry.unref?.();
    } finally {
      reconnecting = false;
    }
  };

  client.once('ready', async () => {
    console.info(`[discord] Logged in as ${client.user.tag}.`);
    try {
      const rest = new REST({ version: '10' }).setToken(config.token());
      const route = Routes.applicationGuildCommands(config.clientId, config.guildId());
      await rest.put(route, { body: commandData });
      console.info(`[discord] Registered ${commandData.length} simplified slash commands for the fixed server.`);
    } catch (error) {
      console.error(`[discord] Slash-command registration failed: ${error.message}`);
    }

    try {
      await handler.publishManual();
    } catch (error) {
      console.warn('[manual] Could not publish the bot guide: ' + error.message);
    }

    try {
      await partyChannelLock.enforce();
    } catch (error) {
      console.error('[party-channel] Could not enforce announcement-channel posting restrictions: ' + error.message);
    }

    try {
      await linksChannel.publish();
    } catch (error) {
      console.warn('[links] Could not create or publish the Links channel: ' + error.message);
    }

    try {
      await minecraftWhitelist.start();
    } catch (error) {
      console.warn('[mc-whitelist] Could not start Minecraft whitelist service: ' + error.message);
    }

    if (config.minecraftServerStatusEnabled) {
      try {
        await minecraftServerStatus.start();
      } catch (error) {
        console.warn('[mc-status] Could not start Minecraft server status monitoring: ' + error.message);
      }
    } else {
      console.info('[mc-status] Monitoring is held until the Minecraft whitelist feature is fully launched.');
    }

    try {
      await rolesPanel.publish();
    } catch (error) {
      console.warn('[roles] Could not publish the self-service roles panel: ' + error.message);
    }

    try {
      await readOnlyChannels.enforce();
    } catch (error) {
      console.error('[channels] Could not enforce read-only Manual, Roles, and Links channels: ' + error.message);
    }

    await joinFixedVoice();
    if (store.state.current) {
      const interrupted = store.state.current;
      const resumePositionMs = getRecoveryPositionMs(store.state);
      const resumePaused = Boolean(store.state.currentPausedAt);
      await store.update((state) => {
        state.queue.unshift({
          ...interrupted,
          _resumePositionMs: resumePositionMs,
          _resumePaused: resumePaused,
        });
        state.current = null;
        state.currentStartedAt = null;
        state.currentPausedAt = null;
        state.currentPositionMs = null;
      });
      console.info('[recovery] Restoring ' + (interrupted.title || interrupted.name || 'the previous track') +
        ' at ' + (resumePositionMs / 1000).toFixed(1) + 's' +
        (resumePaused ? ' (paused).' : '.'));
    }
    await audio.playNext();
    await channelStatus.sync();
    if (store.state.party?.code) await party.reconnectOwnParty();

    if (store.state.settings.voiceCommandsEnabled) {
      try {
        await speech.enable(audio.connection);
      } catch (error) {
        console.warn(`[speech] Saved voice-command setting could not be restored: ${error.message}`);
        await store.update((state) => { state.settings.voiceCommandsEnabled = false; });
      }
    }

    try {
      const manifest = await addon.manifest();
      console.info(`[addon] Connected to ${manifest.name || manifest.id} v${manifest.version || 'unknown'}.`);
    } catch (error) {
      console.warn(`[addon] Manifest check failed: ${error.message}`);
    }

    await idleCleanup.start();
  });

  audio.onConnection = (connection) => {
    if (speech.enabled) speech.bind(connection);
  };

  client.on('messageCreate', async (message) => {
    if (message.author?.bot || message.guild?.id !== config.guildId()) return;
    if (message.author?.username !== 'palabok13418') return;
    if (String(message.content || '').trim().toLowerCase() !== '!turn off mc ping') return;
    minecraftServerStatus.snoozeForTenMinutes();
    await message.reply('Minecraft server status announcements are paused for 10 minutes. Monitoring will continue, and the latest status will be announced after the pause if it changed.').catch((error) => {
      console.warn('[mc-status] Could not confirm the 10-minute pause: ' + error.message);
    });
  });

  client.on('interactionCreate', async (interaction) => {
    try {
      if (await rolesPanel.handleInteraction(interaction)) return;
      if (await minecraftWhitelist.handleInteraction(interaction)) return;
      await handler.handleInteraction(interaction);
    } catch (error) {
      const code = Number(error?.code ?? error?.rawError?.code);
      if (code === 10062 || /unknown interaction/i.test(String(error?.message || ''))) {
        console.warn('[discord] Ignored stale interaction event (Discord error 10062).');
        return;
      }
      console.error('[discord] Interaction event handler failed:', error);
    }
  });
  client.on('voiceStateUpdate', (oldState, newState) => {
    const fixedId = config.voiceChannelId();
    if (oldState.channelId === fixedId && newState.channelId !== fixedId) {
      if (newState.id === client.user?.id) audio.clearOutputMutes();
      else audio.clearOutputMuteForUser(newState.id);
    }
    if (oldState.channelId === fixedId || newState.channelId === fixedId) {
      void idleCleanup.refresh().catch((error) => {
        console.warn(`[idle-cleanup] Voice-state check failed: ${error.message}`);
      });
    }

    if (newState.id !== client.user?.id) return;
    if (newState.channelId === fixedId) {
      void channelStatus.sync();
      return;
    }
    console.warn('[voice] Bot left its assigned channel; restoring the fixed connection.');
    audio.connection?.destroy();
    audio.connection = null;
    const retry = setTimeout(() => { void joinFixedVoice(); }, 2500);
    retry.unref?.();
  });

  client.on('error', (error) => {
    const code = Number(error?.code ?? error?.rawError?.code);
    if (code === 10062 || /unknown interaction/i.test(String(error?.message || ''))) {
      console.warn('[discord] Discord rejected an expired interaction callback (10062).');
      return;
    }
    console.error(`[discord] Client error${Number.isFinite(code) && code ? ' [' + code + ']' : ''}: ${error.message}`);
  });
  process.on('unhandledRejection', (error) => console.error('[process] Unhandled rejection:', error));

  let shuttingDown = false;
  const saveAndExit = async (code, reason) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.warn('[runtime] Saving playback state before ' + reason + '.');
    try {
      await audio.checkpointPlayback({ force: true });
      await store.save();
    } catch (error) {
      console.error('[runtime] Playback snapshot save failed: ' + error.message);
    }
    try { audio.connection?.destroy(); } catch { /* Connection may already be closed. */ }
    try { client.destroy(); } catch { /* Client may already be closed. */ }
    process.exit(code);
  };
  process.once('SIGINT', () => { void saveAndExit(0, 'SIGINT'); });
  process.once('SIGTERM', () => { void saveAndExit(0, 'SIGTERM'); });
  process.on('uncaughtException', (error) => {
    console.error('[process] Uncaught exception:', error);
    void saveAndExit(1, 'an uncaught exception');
  });

  await client.login(config.token());
  return { client, store, addon, party, audio, autoMix, speech, channelStatus, idleCleanup, lyrics, linksChannel, partyChannelLock, minecraftServerStatus, minecraftWhitelist };
}
