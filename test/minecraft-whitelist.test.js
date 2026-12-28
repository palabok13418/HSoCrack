import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MINECRAFT_REMINDER_TEXT,
  MinecraftWhitelistService,
  localReminderParts,
  floodgateUuidFromXuid,
  normalizeMinecraftGamertag,
  quoteMinecraftCommandArgument,
} from '../src/discord/minecraft-whitelist.js';
import { encodeMinecraftRconPacket } from '../src/services/minecraft-rcon.js';

test('gamertags are normalized, bounded, and safely quoted for Floodgate commands', () => {
  assert.equal(normalizeMinecraftGamertag('  Player One  '), 'Player One');
  assert.equal(normalizeMinecraftGamertag(''), '');
  assert.equal(normalizeMinecraftGamertag('invalid\nname'), '');
  assert.equal(quoteMinecraftCommandArgument('Player One'), '"Player One"');
  assert.equal(floodgateUuidFromXuid('2535432196048835'), '00000000-0000-0000-0009-01f64f65c7c3');
  assert.equal(floodgateUuidFromXuid('not-an-xuid'), '');
  assert.throws(() => quoteMinecraftCommandArgument('   '));
});

test('weekly reminder clock uses the configured Pacific time zone', () => {
  const parts = localReminderParts(Date.parse('2026-12-28T17:00:00.000Z'));
  assert.deepEqual(parts, { weekday: 'Mon', dateKey: '2026-12-28', hour: 9, minute: 0 });
});

test('RCON packets use the Minecraft little-endian packet framing', () => {
  const packet = encodeMinecraftRconPacket(42, 3, 'secret');
  assert.equal(packet.readInt32LE(0), packet.length - 4);
  assert.equal(packet.readInt32LE(4), 42);
  assert.equal(packet.readInt32LE(8), 3);
  assert.equal(packet.subarray(12, packet.length - 2).toString('utf8'), 'secret');
  assert.deepEqual([...packet.subarray(-2)], [0, 0]);
});

test('whitelist sync adds only verified Xbox links belonging to current Discord members', async () => {
  const commands = [];
  const currentMembers = new Map([
    ['10000000000000001', { id: '10000000000000001', user: { id: '10000000000000001', bot: false } }],
  ]);
  const store = {
    state: { minecraftWhitelist: { reminders: {}, managedPlayers: {}, lastWeeklyReminderDate: null } },
    async update(mutator) { mutator(this.state); },
  };
  const service = new MinecraftWhitelistService({
    client: { guilds: { fetch: async () => ({ members: { fetch: async () => currentMembers } }) } },
    config: {
      guildId: () => '20000000000000001',
      minecraftLinksUrl: 'https://hsocrack.vercel.app/minecraft/links',
      minecraftSyncToken: 'a'.repeat(40),
      minecraftRconHost: 'rcon.example.test',
      minecraftRconPort: 25575,
      minecraftRconPassword: 'private-password',
    },
    store,
    fetchImpl: async (url) => String(url).startsWith('https://api.geysermc.org/')
      ? { ok: true, status: 200, text: async () => '{"xuid":2535432196048835}' }
      : ({
      ok: true,
      status: 200,
      json: async () => ({
        ok: true,
        links: [
          { discordId: '10000000000000001', gamertag: 'Player One', verified: true },
          { discordId: '10000000000000002', gamertag: 'Not In Server', verified: true },
          { discordId: '10000000000000001', gamertag: 'Unverified', verified: false },
        ],
      }),
    }),
    rcon: {
      configured: true,
      async command(command) { commands.push(command); return 'Command completed.'; },
    },
    now: () => 1_800_000_000_000,
  });

  await service.sync();
  assert.deepEqual(commands, ['fwhitelist add 00000000-0000-0000-0009-01f64f65c7c3', 'whitelist on']);
  assert.equal(store.state.minecraftWhitelist.managedPlayers['player one'].managed, true);
  assert.deepEqual(store.state.minecraftWhitelist.managedPlayers['player one'].discordIds, ['10000000000000001']);
});

test('does not enable the global whitelist when no member has a verified Xbox link', async () => {
  const commands = [];
  const store = {
    state: { minecraftWhitelist: { reminders: {}, managedPlayers: {}, lastWeeklyReminderDate: null } },
    async update(mutator) { mutator(this.state); },
  };
  const service = new MinecraftWhitelistService({
    client: { guilds: { fetch: async () => ({ members: { fetch: async () => new Map() } }) } },
    config: {
      guildId: () => '20000000000000001',
      minecraftLinksUrl: 'https://hsocrack.vercel.app/minecraft/links',
      minecraftSyncToken: 'a'.repeat(40),
      minecraftRconHost: 'rcon.example.test',
      minecraftRconPort: 25575,
      minecraftRconPassword: 'private-password',
    },
    store,
    fetchImpl: async () => ({ ok: true, status: 200, json: async () => ({ ok: true, links: [] }) }),
    rcon: { configured: true, async command(command) { commands.push(command); return 'Command completed.'; } },
  });
  await service.sync();
  assert.deepEqual(commands, []);
});

test('does not take ownership of a pre-existing manual Floodgate entry', async () => {
  const commands = [];
  const store = {
    state: { minecraftWhitelist: { reminders: {}, managedPlayers: {}, lastWeeklyReminderDate: null } },
    async update(mutator) { mutator(this.state); },
  };
  const service = new MinecraftWhitelistService({
    client: { guilds: { fetch: async () => ({ members: { fetch: async () => new Map([
      ['10000000000000001', { id: '10000000000000001', user: { id: '10000000000000001', bot: false } }],
    ]) } }) } },
    config: {
      guildId: () => '20000000000000001',
      minecraftLinksUrl: 'https://hsocrack.vercel.app/minecraft/links',
      minecraftSyncToken: 'a'.repeat(40),
      minecraftRconHost: 'rcon.example.test',
      minecraftRconPort: 25575,
      minecraftRconPassword: 'private-password',
    },
    store,
    fetchImpl: async (url) => String(url).startsWith('https://api.geysermc.org/')
      ? { ok: true, status: 200, text: async () => '{"xuid":2535432196048835}' }
      : { ok: true, status: 200, json: async () => ({
        ok: true,
        links: [{ discordId: '10000000000000001', gamertag: 'Player One', verified: true }],
      }) },
    rcon: {
      configured: true,
      async command(command) {
        commands.push(command);
        return command.startsWith('fwhitelist add') ? 'Player is already whitelisted.' : 'Command completed.';
      },
    },
  });
  await service.sync();
  assert.deepEqual(commands, [
    'fwhitelist add 00000000-0000-0000-0009-01f64f65c7c3',
    'whitelist on',
  ]);
  assert.equal(store.state.minecraftWhitelist.managedPlayers['player one'].managed, false);
  assert.equal(store.state.minecraftWhitelist.managedPlayers['player one'].addedAtMs, null);
});


test('weekly reminder is private, has the exact text and only the two requested actions', async () => {
  const sent = [];
  const now = Date.parse('2026-12-28T17:00:00.000Z');
  const members = new Map([
    ['10000000000000001', {
      id: '10000000000000001', user: { id: '10000000000000001', bot: false },
      async send(payload) { sent.push(payload); },
    }],
    ['10000000000000002', {
      id: '10000000000000002', user: { id: '10000000000000002', bot: false },
      async send(payload) { sent.push(payload); },
    }],
    ['10000000000000003', {
      id: '10000000000000003', user: { id: '10000000000000003', bot: true },
      async send(payload) { sent.push(payload); },
    }],
  ]);
  const store = {
    state: { minecraftWhitelist: { reminders: {}, managedPlayers: {}, lastWeeklyReminderDate: null } },
    async update(mutator) { mutator(this.state); },
  };
  const service = new MinecraftWhitelistService({
    client: { guilds: { fetch: async () => ({ members: { fetch: async () => members } }) } },
    config: { guildId: () => '20000000000000001', minecraftReminderTimeZone: 'America/Los_Angeles', minecraftReminderHour: 9 },
    store, now: () => now,
  });
  service.lastSyncAt = now;
  service.linksSnapshot.set('10000000000000001', { gamertag: 'Already Linked' });

  await service.checkWeeklyReminders();
  assert.equal(sent.length, 1);
  assert.equal(sent[0].content, MINECRAFT_REMINDER_TEXT);
  const row = sent[0].components[0].toJSON();
  assert.deepEqual(row.components.map((component) => component.label), [
    'Remind me in 2 weeks',
    "I don't own Minecraft",
  ]);
  assert.equal(store.state.minecraftWhitelist.lastWeeklyReminderDate, '2026-12-28');
  assert.equal(store.state.minecraftWhitelist.reminders['10000000000000002'].lastSentDate, '2026-12-28');
});
