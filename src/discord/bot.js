import { Client, GatewayIntentBits, REST, Routes } from 'discord.js';
import { commandData } from './commands.js';
import { CommandHandler } from './command-handler.js';
import { AddonChain } from '../services/addon-client.js';
import { StateStore } from '../services/state-store.js';
import { BitChordPartyClient } from '../services/party-client.js';
import { AudioService } from '../services/audio-player.js';
import { SpeechService } from '../services/speech.js';
import { VoiceChannelStatusService } from '../services/voice-channel-status.js';
import { IdleCleanupService } from '../services/idle-cleanup.js';
import { AutoMixService } from '../services/automix.js';

export async function startBot(config) {
  const client = new Client({ intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildVoiceStates,
  ] });

  const servers = typeof config.guilds === 'function'
    ? config.guilds()
    : [{
      index: 0,
      guildId: config.guildId(),
      voiceChannelId: config.voiceChannelId(),
      partyAnnouncementChannelId: config.partyAnnouncementChannelId,
      stateFile: config.stateFile,
    }];
  if (!servers.length || servers.length > 11) {
    throw new Error('HSoCrack must be configured for one main Discord server and up to 10 additional servers.');
  }

  const addon = new AddonChain(
    [config.addonManifestUrl, ...(config.addonFallbackManifestUrls || [])],
    { jamendoClientId: config.jamendoClientId, audiusRestreamAuthorized: config.audiusRestreamAuthorized },
  );
  console.info('[addon] Configured ' + addon.clients.length + ' addon source(s) (primary + ' + (addon.clients.length - 1) + ' fallback(s)).');

  const autoMix = new AutoMixService({
    modelPath: config.automixModelPath,
    ffmpegPath: config.ffmpegPath,
    addon,
    threads: 1,
  });
  console.info('[automix] ' + autoMix.status + '.');

  const sessions = new Map();
  const speech = new SpeechService({
    modelPath: config.voskModelPath,
    onUtterance: async (userId, transcript, guildId) => {
      const handler = sessions.get(String(guildId))?.handler;
      if (handler) await handler.handleVoiceUtterance(userId, transcript);
    },
  });

  for (const server of servers) {
    const scopedConfig = {
      ...config,
      guildId: () => server.guildId,
      voiceChannelId: () => server.voiceChannelId,
      partyAnnouncementChannelId: server.partyAnnouncementChannelId || null,
    };
    const stateFile = server.stateFile || (
      server.guildId === config.guildId()
        ? config.stateFile
        : config.stateFileForGuild(server.guildId)
    );
    const store = new StateStore(stateFile);
    await store.load();
    if (server.index === 0 && store.state.settings.quality) {
      addon.setQuality(store.state.settings.quality);
    }

    const party = new BitChordPartyClient({
      server: config.partyServer,
      appId: config.clientId,
      store,
      client,
      guildId: server.guildId,
    });
    const audio = new AudioService({ client, config: scopedConfig, store, addon, party, autoMix });
    const channelStatus = new VoiceChannelStatusService({ client, config: scopedConfig, store });
    const idleCleanup = new IdleCleanupService({ client, config: scopedConfig, store, audio, party });
    const handler = new CommandHandler({
      client,
      config: scopedConfig,
      store,
      audio,
      addon,
      party,
      speech,
      idleCleanup,
    });
    const session = {
      guildId: server.guildId,
      config: scopedConfig,
      store,
      party,
      audio,
      channelStatus,
      idleCleanup,
      handler,
      speech,
      reconnecting: false,
      partyPlaybackQueue: Promise.resolve(),
      joinFixedVoice: null,
    };
    sessions.set(server.guildId, session);

    audio.onPlaybackUpdate = async () => {
      await Promise.allSettled([channelStatus.sync(), idleCleanup.refresh()]);
    };
    party.onEnded = () => audio.clearOutputMutes();
    party.onQueue = () => {
      void audio.refreshAutoMix().catch((error) => {
        console.warn('[automix] BitChord queue preloading failed in guild ' + server.guildId + ': ' + error.message);
      });
    };
    party.onPlayback = (playback) => {
      // Keep each guild's party-to-Discord bridge serialized independently.
      const task = session.partyPlaybackQueue.then(() => audio.handlePartyPlayback(playback));
      session.partyPlaybackQueue = task.catch((error) => {
        console.warn('[party] Could not relay party track to Discord in guild ' + server.guildId + ': ' + error.message);
      });
      void task.then(() => audio.refreshAutoMix()).catch((error) => {
        console.warn('[automix] Could not prepare the next BitChord track in guild ' + server.guildId + ': ' + error.message);
      });
      return task;
    };

    session.joinFixedVoice = async () => {
      if (session.reconnecting) return;
      session.reconnecting = true;
      try {
        await audio.connectToFixedChannel();
      } catch (error) {
        console.error('[startup] Fixed voice channel connection failed for guild ' + server.guildId + ': ' + error.message);
        const retry = setTimeout(() => { void session.joinFixedVoice(); }, 15000);
        retry.unref?.();
      } finally {
        session.reconnecting = false;
      }
    };

    audio.onConnection = (connection) => {
      if (speech.isEnabled(server.guildId)) speech.bind(connection, server.guildId);
    };
  }

  const mainSession = sessions.get(config.guildId());
  if (!mainSession) throw new Error('The main Discord server was not included in the configured server list.');

  client.once('ready', async () => {
    console.info('[discord] Logged in as ' + client.user.tag + '.');
    const rest = new REST({ version: '10' }).setToken(config.token());

    for (const session of sessions.values()) {
      try {
        const route = Routes.applicationGuildCommands(config.clientId, session.guildId);
        await rest.put(route, { body: commandData });
        console.info('[discord] Registered ' + commandData.length + ' slash commands for guild ' + session.guildId + '.');
      } catch (error) {
        console.error('[discord] Slash-command registration failed for guild ' + session.guildId + ': ' + error.message);
      }
    }

    await Promise.all(Array.from(sessions.values(), (session) => session.joinFixedVoice()));

    for (const session of sessions.values()) {
      const { store, audio, party, channelStatus, idleCleanup, guildId } = session;
      if (store.state.current) {
        const interrupted = store.state.current;
        await store.update((state) => {
          state.queue.unshift(interrupted);
          state.current = null;
          state.currentStartedAt = null;
          state.currentPausedAt = null;
        });
      }

      await audio.playNext().catch((error) => {
        console.warn('[audio] Could not restore queued playback in guild ' + guildId + ': ' + error.message);
      });
      await channelStatus.sync();
      if (store.state.party?.code) {
        await party.reconnectOwnParty().catch((error) => {
          console.warn('[party] Could not reconnect saved party in guild ' + guildId + ': ' + error.message);
        });
      }

      if (store.state.settings.voiceCommandsEnabled) {
        try {
          await speech.enable(audio.connection, guildId);
        } catch (error) {
          console.warn('[speech] Saved voice-command setting could not be restored for guild ' + guildId + ': ' + error.message);
          await store.update((state) => { state.settings.voiceCommandsEnabled = false; });
        }
      }

      await idleCleanup.start().catch((error) => {
        console.warn('[idle-cleanup] Could not start for guild ' + guildId + ': ' + error.message);
      });
    }

    try {
      const manifest = await addon.manifest();
      console.info('[addon] Connected to ' + (manifest.name || manifest.id) + ' v' + (manifest.version || 'unknown') + '.');
    } catch (error) {
      console.warn('[addon] Manifest check failed: ' + error.message);
    }
  });

  client.on('interactionCreate', (interaction) => {
    const session = sessions.get(String(interaction.guildId || ''));
    if (!session) {
      if (interaction?.isRepliable?.()) {
        void interaction.reply({
          content: 'This server is not configured for HSoCrack. Ask the bot administrator to add its server ID and voice channel to the environment settings.',
          ephemeral: true,
        }).catch(() => {});
      }
      return;
    }
    void session.handler.handleInteraction(interaction).catch((error) => {
      const code = Number(error?.code ?? error?.rawError?.code);
      if (code === 10062 || /unknown interaction/i.test(String(error?.message || ''))) {
        console.warn('[discord] Ignored stale interaction event (Discord error 10062).');
        return;
      }
      console.error('[discord] Interaction event handler failed in guild ' + session.guildId + ':', error);
    });
  });

  client.on('voiceStateUpdate', (oldState, newState) => {
    const guildId = String(newState.guild?.id || oldState.guild?.id || '');
    const session = sessions.get(guildId);
    if (!session) return;
    const fixedId = session.config.voiceChannelId();
    const { audio, channelStatus, idleCleanup } = session;

    if (oldState.channelId === fixedId && newState.channelId !== fixedId) {
      if (newState.id === client.user?.id) audio.clearOutputMutes();
      else audio.clearOutputMuteForUser(newState.id);
    }
    if (oldState.channelId === fixedId || newState.channelId === fixedId) {
      void idleCleanup.refresh().catch((error) => {
        console.warn('[idle-cleanup] Voice-state check failed in guild ' + guildId + ': ' + error.message);
      });
    }

    if (newState.id !== client.user?.id) return;
    if (newState.channelId === fixedId) {
      void channelStatus.sync();
      return;
    }

    console.warn('[voice] Bot left its assigned channel in guild ' + guildId + '; restoring the fixed connection.');
    audio.connection?.destroy();
    audio.connection = null;
    const retry = setTimeout(() => { void session.joinFixedVoice(); }, 2500);
    retry.unref?.();
  });

  client.on('error', (error) => {
    const code = Number(error?.code ?? error?.rawError?.code);
    if (code === 10062 || /unknown interaction/i.test(String(error?.message || ''))) {
      console.warn('[discord] Discord rejected an expired interaction callback (10062).');
      return;
    }
    console.error('[discord] Client error' + (Number.isFinite(code) && code ? ' [' + code + ']' : '') + ': ' + error.message);
  });
  process.on('unhandledRejection', (error) => console.error('[process] Unhandled rejection:', error));
  process.on('uncaughtException', (error) => console.error('[process] Uncaught exception:', error));

  await client.login(config.token());
  return {
    client,
    store: mainSession.store,
    addon,
    party: mainSession.party,
    audio: mainSession.audio,
    autoMix,
    speech,
    channelStatus: mainSession.channelStatus,
    idleCleanup: mainSession.idleCleanup,
    sessions,
  };
}
