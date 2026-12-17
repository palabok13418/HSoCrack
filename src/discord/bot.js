import { Client, GatewayIntentBits, REST, Routes } from 'discord.js';
import { commandData } from './commands.js';
import { CommandHandler } from './command-handler.js';
import { AddonChain } from '../services/addon-client.js';
import { StateStore } from '../services/state-store.js';
import { BitChordPartyClient } from '../services/party-client.js';
import { AudioService } from '../services/audio-player.js';
import { SpeechService } from '../services/speech.js';
import { RichPresenceService } from '../services/rich-presence.js';
import { RpcFeedServer } from '../services/rpc-feed.js';

export async function startBot(config) {
  const store = new StateStore(config.stateFile);
  await store.load();
  const client = new Client({ intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildVoiceStates,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
  ] });

  const addon = new AddonChain([config.addonManifestUrl, ...(config.addonFallbackManifestUrls || [])]);
  console.info(`[addon] Configured ${addon.clients.length} addon source(s) (primary + ${addon.clients.length - 1} fallback(s)).`);
  if (store.state.settings.quality) addon.setQuality(store.state.settings.quality);
  const party = new BitChordPartyClient({ server: config.partyServer, appId: config.clientId, store });
  const audio = new AudioService({ client, config, store, addon, party });
  const richPresence = new RichPresenceService({ client, config, store, audio });
  audio.onPlaybackUpdate = () => richPresence.sync();
  let rpcFeed = null;
  if (config.rpcCompanionToken) {
    rpcFeed = new RpcFeedServer({
      presence: richPresence,
      token: config.rpcCompanionToken,
      port: config.rpcFeedPort,
    });
    try {
      await rpcFeed.start();
    } catch (error) {
      console.error('[rpc-feed] Could not start the desktop companion endpoint: ' + error.message);
      rpcFeed = null;
    }
  } else {
    console.warn('[rpc-feed] Desktop RPC companion feed disabled: set RPC_COMPANION_TOKEN in the host environment.');
  }
  const speech = new SpeechService({ modelPath: config.voskModelPath, onUtterance: async (userId, text) => handler.handleVoiceUtterance(userId, text) });
  const handler = new CommandHandler({ client, config, store, audio, addon, party, speech });

  let reconnecting = false;
  const joinFixedVoice = async () => {
    if (reconnecting) return;
    reconnecting = true;
    try { await audio.connectToFixedChannel(); }
    catch (error) {
      console.error(`[startup] Fixed voice channel connection failed: ${error.message}`);
      const retry = setTimeout(() => { void joinFixedVoice(); }, 15000);
      retry.unref?.();
    }
    finally { reconnecting = false; }
  };

  client.once('ready', async () => {
    console.info(`[discord] Logged in as ${client.user.tag}.`);
    try {
      const rest = new REST({ version: '10' }).setToken(config.token());
      const route = Routes.applicationGuildCommands(config.clientId, config.guildId());
      await rest.put(route, { body: commandData });
      console.info(`[discord] Registered ${commandData.length} slash commands for the fixed server.`);
    } catch (error) {
      console.error(`[discord] Slash-command registration failed: ${error.message}`);
    }
    await joinFixedVoice();
    // Recover a track that was playing when the process stopped, then continue
    // the persisted queue after the fixed voice connection is ready.
    if (store.state.current) {
      const interrupted = store.state.current;
      await store.update((state) => { state.queue.unshift(interrupted); state.current = null; });
    }
    await audio.playNext();
    await richPresence.sync();
    if (store.state.party?.code) await party.reconnectOwnParty();
    if (store.state.settings.voiceCommandsEnabled) {
      try { await speech.enable(audio.connection); }
      catch (error) {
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
  });

  audio.onConnection = (connection) => {
    if (speech.enabled) speech.bind(connection);
  };

  client.on('interactionCreate', (interaction) => handler.handleInteraction(interaction));
  client.on('messageCreate', (message) => handler.handleMessage(message));
  client.on('voiceStateUpdate', (oldState, newState) => {
    if (newState.id !== client.user?.id) return;
    const fixedId = config.voiceChannelId();
    if (newState.channelId !== fixedId) {
      console.warn('[voice] Bot left its assigned channel; restoring the fixed connection.');
      audio.connection?.destroy();
      audio.connection = null;
      setTimeout(() => { void joinFixedVoice(); }, 2500);
    }
  });

  client.on('error', (error) => console.error(`[discord] Client error: ${error.message}`));
  process.on('unhandledRejection', (error) => console.error('[process] Unhandled rejection:', error));
  process.on('uncaughtException', (error) => console.error('[process] Uncaught exception:', error));

  await client.login(config.token());
  return { client, store, addon, party, audio, speech, richPresence, rpcFeed };
}
