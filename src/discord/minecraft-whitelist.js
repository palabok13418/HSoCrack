import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
} from 'discord.js';
import { MinecraftRconClient } from '../services/minecraft-rcon.js';

export const MINECRAFT_LINK_URL = 'https://hsocrack.vercel.app/minecraft/connect';
export const MINECRAFT_REMINDER_TEXT =
  "Your Xbox/Microsoft account isn't linked to your Discord account to play the HSoCrack Minecraft server.";
export const MINECRAFT_REMINDER_INTERVAL_MS = 60_000;
export const MINECRAFT_SYNC_INTERVAL_MS = 5 * 60_000;
export const MINECRAFT_REMINDER_SNOOZE_MS = 14 * 24 * 60 * 60_000;

export function normalizeMinecraftGamertag(value) {
  const gamertag = String(value || '').normalize('NFC').trim();
  if (!gamertag || gamertag.length > 16 || /[\u0000-\u001f\u007f-\u009f]/u.test(gamertag)) return '';
  if (!/[\p{L}\p{N}]/u.test(gamertag)) return '';
  return gamertag;
}

export function quoteMinecraftCommandArgument(value) {
  const gamertag = normalizeMinecraftGamertag(value);
  if (!gamertag) throw new Error('The linked Xbox gamertag is not valid for Floodgate.');
  return JSON.stringify(gamertag);
}

export function floodgateUuidFromXuid(value) {
  const decimal = String(value ?? '').trim();
  if (!/^\d{1,20}$/.test(decimal)) return '';
  let xuid;
  try { xuid = BigInt(decimal); } catch { return ''; }
  if (xuid <= 0n || xuid > 0xffffffffffffffffn) return '';
  const hex = xuid.toString(16).padStart(16, '0');
  return '00000000-0000-0000-' + hex.slice(0, 4) + '-' + hex.slice(4);
}

export function localReminderParts(now = Date.now(), timeZone = 'America/Los_Angeles') {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone, weekday: 'short', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  });
  const parts = Object.fromEntries(formatter.formatToParts(new Date(now)).map((part) => [part.type, part.value]));
  return {
    weekday: parts.weekday,
    dateKey: parts.year + '-' + parts.month + '-' + parts.day,
    hour: Number(parts.hour),
    minute: Number(parts.minute),
  };
}

function isCommandFailure(reply) {
  return /unknown command|unknown or incomplete command|not found|permission denied|no permission|cannot execute|failed to|error:/i
    .test(String(reply || ''));
}

function isAlreadyWhitelisted(reply) {
  return /already (?:is )?(?:on the )?whitelist|already whitelisted|already exists/i
    .test(String(reply || ''));
}

function collectionValues(collection) {
  if (collection && typeof collection.values === 'function') return [...collection.values()];
  if (Array.isArray(collection)) return collection;
  return [];
}

function buildReminderComponents() {
  return [new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('minecraft-whitelist:snooze')
      .setLabel('Remind me in 2 weeks')
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId('minecraft-whitelist:optout')
      .setLabel("I don't own Minecraft")
      .setStyle(ButtonStyle.Secondary),
  )];
}

export class MinecraftWhitelistService {
  constructor({
    client,
    config,
    store,
    fetchImpl = fetch,
    rcon = null,
    now = Date.now,
    setTimer = setTimeout,
    clearTimer = clearTimeout,
    syncIntervalMs = MINECRAFT_SYNC_INTERVAL_MS,
    reminderIntervalMs = MINECRAFT_REMINDER_INTERVAL_MS,
  }) {
    Object.assign(this, {
      client, config, store, fetchImpl, now, setTimer, clearTimer,
      syncIntervalMs, reminderIntervalMs,
    });
    this.rcon = rcon || new MinecraftRconClient({
      host: config.minecraftRconHost,
      port: config.minecraftRconPort,
      password: config.minecraftRconPassword,
    });
    this.running = false;
    this.stopped = false;
    this.timer = null;
    this.lastSyncAt = 0;
    this.linksSnapshot = new Map();
    this.syncInProgress = false;
    this.rconReady = false;
    this.lastRconWarningAt = 0;
  }

  async start() {
    if (this.running) return;
    this.running = true;
    this.stopped = false;
    await this.sync().catch((error) => {
      console.warn('[mc-whitelist] Initial sync failed: ' + error.message);
    });
    await this.checkWeeklyReminders().catch((error) => {
      console.warn('[mc-whitelist] Initial reminder check failed: ' + error.message);
    });
    this.schedule(this.reminderIntervalMs);
  }

  stop() {
    this.stopped = true;
    this.running = false;
    if (this.timer) this.clearTimer(this.timer);
    this.timer = null;
  }

  schedule(delay) {
    if (this.stopped) return;
    if (this.timer) this.clearTimer(this.timer);
    this.timer = this.setTimer(() => {
      this.timer = null;
      void this.tick().finally(() => this.schedule(this.reminderIntervalMs));
    }, delay);
    this.timer.unref?.();
  }

  async tick() {
    if (this.stopped) return;
    if (this.now() - this.lastSyncAt >= this.syncIntervalMs) {
      await this.sync().catch((error) => {
        console.warn('[mc-whitelist] Scheduled sync failed: ' + error.message);
      });
    }
    await this.checkWeeklyReminders().catch((error) => {
      console.warn('[mc-whitelist] Weekly reminder check failed: ' + error.message);
    });
  }

  async fetchLinks() {
    const endpoint = String(this.config.minecraftLinksUrl || MINECRAFT_LINK_URL).trim();
    const token = String(this.config.minecraftSyncToken || '').trim();
    if (!token) throw new Error('MINECRAFT_SYNC_TOKEN is not configured on the bot host.');
    const response = await this.fetchImpl(endpoint, {
      headers: { Authorization: 'Bearer ' + token, Accept: 'application/json' },
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok) throw new Error('Private Minecraft link feed returned HTTP ' + response.status + '.');
    const payload = await response.json();
    if (!payload || payload.ok !== true || !Array.isArray(payload.links)) {
      throw new Error('Private Minecraft link feed returned an invalid response.');
    }
    return payload.links;
  }

  async fetchCurrentMembers(guild) {
    const members = await guild.members.fetch();
    return collectionValues(members);
  }

  async resolveFloodgateIdentity(gamertag) {
    const normalized = normalizeMinecraftGamertag(gamertag);
    if (!normalized) return null;
    const url = 'https://api.geysermc.org/v2/xbox/xuid/' + encodeURIComponent(normalized);
    const response = await this.fetchImpl(url, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(12_000),
    });
    if (response.status === 400 || response.status === 404 || response.status === 503) return null;
    if (!response.ok) throw new Error('Geyser Global API returned HTTP ' + response.status + '.');
    const raw = await response.text();
    const match = raw.match(/"xuid"\s*:\s*"?([0-9]{1,20})"?/);
    const xuid = match?.[1] || '';
    const uuid = floodgateUuidFromXuid(xuid);
    return uuid ? { xuid, uuid } : null;
  }


  async sync() {
    if (this.syncInProgress) return;
    this.syncInProgress = true;
    try {
      const links = await this.fetchLinks();
      const guild = await this.client.guilds.fetch(this.config.guildId());
      const members = await this.fetchCurrentMembers(guild);
      const memberIds = new Set(members.filter((member) => !member.user?.bot && member.pending !== true).map((member) => String(member.id)));
      const verified = new Map();

      for (const link of links) {
        const discordId = String(link?.discordId || '');
        const gamertag = normalizeMinecraftGamertag(link?.gamertag);
        if (!/^\d{15,25}$/.test(discordId) || !memberIds.has(discordId) ||
            link?.verified !== true || !gamertag) continue;
        const key = gamertag.toLocaleLowerCase('en-US');
        const existing = verified.get(key) || { gamertag, discordIds: [] };
        if (!existing.discordIds.includes(discordId)) existing.discordIds.push(discordId);
        verified.set(key, existing);
      }

      const linkedIds = new Map();
      for (const link of links) {
        const id = String(link?.discordId || '');
        const gamertag = normalizeMinecraftGamertag(link?.gamertag);
        if (/^\d{15,25}$/.test(id) && memberIds.has(id) &&
            link?.verified === true && gamertag) linkedIds.set(id, { gamertag });
      }
      this.linksSnapshot = linkedIds;
      this.lastSyncAt = this.now();

      if (!this.rcon.configured) {
        if (this.now() - this.lastRconWarningAt > 60 * 60_000) {
          console.warn('[mc-whitelist] Discord/Xbox links are syncing, but RCON is not configured; Minecraft whitelist changes are paused.');
          this.lastRconWarningAt = this.now();
        }
        return;
      }

      const state = this.store.state.minecraftWhitelist || {};
      const managedPlayers = { ...(state.managedPlayers || {}) };

      for (const [key, record] of Object.entries(managedPlayers)) {
        if (verified.has(key)) continue;
        if (record?.managed === true && (record.floodgateUuid || record.gamertag)) {
          const identity = record.floodgateUuid || quoteMinecraftCommandArgument(record.gamertag);
          const response = await this.rcon.command('fwhitelist remove ' + identity);
          if (isCommandFailure(response)) {
            console.warn('[mc-whitelist] Could not remove a managed Floodgate whitelist entry: ' + response);
            continue;
          }
        }
        delete managedPlayers[key];
      }

      let hasResolvedEligiblePlayer = false;
      for (const [key, player] of verified) {
        const identity = await this.resolveFloodgateIdentity(player.gamertag);
        if (!identity) continue;
        const previous = managedPlayers[key];
        if (previous?.floodgateUuid === identity.uuid) {
          hasResolvedEligiblePlayer = true;
          managedPlayers[key] = {
            ...previous,
            xuid: identity.xuid,
            gamertag: player.gamertag,
            discordIds: player.discordIds,
          };
          continue;
        }
        if (previous?.managed === true && previous.floodgateUuid) {
          const removed = await this.rcon.command('fwhitelist remove ' + previous.floodgateUuid);
          if (isCommandFailure(removed)) {
            console.warn('[mc-whitelist] Could not replace a changed Floodgate identity: ' + removed);
            continue;
          }
        }
        const response = await this.rcon.command('fwhitelist add ' + identity.uuid);
        const alreadyWhitelisted = isAlreadyWhitelisted(response);
        if (isCommandFailure(response) && !alreadyWhitelisted) {
          console.warn('[mc-whitelist] Floodgate could not add the resolved Bedrock UUID: ' + response);
          continue;
        }
        hasResolvedEligiblePlayer = true;
        managedPlayers[key] = {
          gamertag: player.gamertag,
          xuid: identity.xuid,
          floodgateUuid: identity.uuid,
          discordIds: player.discordIds,
          // Never claim ownership of a pre-existing manual Floodgate entry.
          managed: alreadyWhitelisted ? false : true,
          addedAtMs: alreadyWhitelisted ? null : (previous?.addedAtMs || this.now()),
        };
      }

      // The vanilla whitelist also affects Java players. Do not turn it on
      // until at least one current, verified Xbox identity resolves successfully.
      if (hasResolvedEligiblePlayer && !this.rconReady) {
        const response = await this.rcon.command('whitelist on');
        if (isCommandFailure(response)) throw new Error('Could not enable the Minecraft whitelist: ' + response);
        this.rconReady = true;
      }

      await this.store.update((current) => {
        current.minecraftWhitelist ||= { reminders: {}, managedPlayers: {}, lastWeeklyReminderDate: null };
        current.minecraftWhitelist.managedPlayers = managedPlayers;
      });
    } finally {
      this.syncInProgress = false;
    }
  }

  async checkWeeklyReminders() {
    if (!this.lastSyncAt) return;
    const timeZone = this.config.minecraftReminderTimeZone || 'America/Los_Angeles';
    const hourTarget = Number.isInteger(this.config.minecraftReminderHour) ? this.config.minecraftReminderHour : 9;
    const local = localReminderParts(this.now(), timeZone);
    if (local.weekday !== 'Mon' || local.hour < hourTarget) return;

    const state = this.store.state.minecraftWhitelist || {};
    if (state.lastWeeklyReminderDate === local.dateKey) return;

    const guild = await this.client.guilds.fetch(this.config.guildId());
    const members = await this.fetchCurrentMembers(guild);
    for (const member of members) {
      if (member.pending === true) continue;
      const user = member.user;
      const discordId = String(member.id || user?.id || '');
      if (!discordId || user?.bot || this.linksSnapshot.has(discordId)) continue;
      const existing = this.store.state.minecraftWhitelist?.reminders?.[discordId] || {};
      if (existing.optedOut === true || Number(existing.snoozedUntilMs || 0) > this.now() ||
          existing.lastAttemptDate === local.dateKey) continue;

      await this.store.update((current) => {
        current.minecraftWhitelist ||= { reminders: {}, managedPlayers: {}, lastWeeklyReminderDate: null };
        current.minecraftWhitelist.reminders ||= {};
        current.minecraftWhitelist.reminders[discordId] = {
          ...current.minecraftWhitelist.reminders[discordId],
          lastAttemptDate: local.dateKey,
        };
      });
      try {
        await member.send({
          content: MINECRAFT_REMINDER_TEXT,
          components: buildReminderComponents(),
        });
        await this.store.update((current) => {
          current.minecraftWhitelist ||= { reminders: {}, managedPlayers: {}, lastWeeklyReminderDate: null };
          current.minecraftWhitelist.reminders ||= {};
          current.minecraftWhitelist.reminders[discordId] = {
            ...current.minecraftWhitelist.reminders[discordId],
            lastSentDate: local.dateKey,
          };
        });
      } catch (error) {
        console.warn('[mc-whitelist] Could not DM weekly reminder to Discord user ' + discordId + ': ' + error.message);
      }
    }

    await this.store.update((current) => {
      current.minecraftWhitelist ||= { reminders: {}, managedPlayers: {}, lastWeeklyReminderDate: null };
      current.minecraftWhitelist.lastWeeklyReminderDate = local.dateKey;
    });
  }

  async handleInteraction(interaction) {
    if (interaction.isButton?.() && String(interaction.customId || '').startsWith('minecraft-whitelist:')) {
      const discordId = String(interaction.user?.id || '');
      if (!/^\d{15,25}$/.test(discordId)) {
        await interaction.reply({ content: 'I could not identify your Discord account.', ephemeral: true });
        return true;
      }
      const action = interaction.customId.split(':')[1];
      if (action === 'snooze') {
        const until = this.now() + MINECRAFT_REMINDER_SNOOZE_MS;
        await this.store.update((state) => {
          state.minecraftWhitelist ||= { reminders: {}, managedPlayers: {}, lastWeeklyReminderDate: null };
          state.minecraftWhitelist.reminders ||= {};
          state.minecraftWhitelist.reminders[discordId] = {
            ...state.minecraftWhitelist.reminders[discordId],
            optedOut: false,
            snoozedUntilMs: until,
          };
        });
        await interaction.update({
          content: "Okay, I'll remind you again on a Monday after two weeks.",
          components: [],
        });
      } else if (action === 'optout') {
        await this.store.update((state) => {
          state.minecraftWhitelist ||= { reminders: {}, managedPlayers: {}, lastWeeklyReminderDate: null };
          state.minecraftWhitelist.reminders ||= {};
          state.minecraftWhitelist.reminders[discordId] = {
            ...state.minecraftWhitelist.reminders[discordId],
            optedOut: true,
            snoozedUntilMs: 0,
          };
        });
        await interaction.update({
          content: "Okay, I won't send you Minecraft ownership reminders again.",
          components: [],
        });
      } else {
        await interaction.reply({ content: 'That reminder action is no longer available.', ephemeral: true });
      }
      return true;
    }

    if (interaction.isChatInputCommand?.() && interaction.commandName === 'minecraft') {
      const subcommand = interaction.options.getSubcommand();
      if (subcommand === 'connect') {
        const link = new ButtonBuilder()
          .setLabel('Link Xbox / Microsoft Account')
          .setStyle(ButtonStyle.Link)
          .setURL(MINECRAFT_LINK_URL);
        await interaction.reply({
          content: 'Connect your Discord-linked Xbox account so HSoCrack can verify your Minecraft Bedrock access.',
          components: [new ActionRowBuilder().addComponents(link)],
          ephemeral: true,
        });
      } else {
        await interaction.reply({ content: 'Use /minecraft connect to link your Xbox account.', ephemeral: true });
      }
      return true;
    }
    return false;
  }
}
