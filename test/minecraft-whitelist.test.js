import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MINECRAFT_REMINDER_TEXT,
  MinecraftWhitelistService,
  localReminderParts,
} from '../src/discord/minecraft-whitelist.js';

test('weekly reminder clock uses the configured Pacific time zone', () => {
  const parts = localReminderParts(Date.parse('2026-12-28T17:00:00.000Z'));
  assert.deepEqual(parts, { weekday: 'Mon', dateKey: '2026-12-28', hour: 9, minute: 0 });
});

test('Discord link sync only treats verified current non-bot guild members as linked', async () => {
  const members = new Map([
    ['10000000000000001', { id: '10000000000000001', user: { id: '10000000000000001', bot: false } }],
    ['10000000000000002', { id: '10000000000000002', user: { id: '10000000000000002', bot: false } }],
    ['10000000000000003', { id: '10000000000000003', user: { id: '10000000000000003', bot: true } }],
  ]);
  const service = new MinecraftWhitelistService({
    client: { guilds: { fetch: async () => ({ members: { fetch: async () => members } }) } },
    config: {
      guildId: () => '20000000000000001',
      minecraftLinksUrl: 'https://hsocrack.vercel.app/minecraft/links',
      minecraftSyncToken: 'a'.repeat(40),
    },
    store: { state: { minecraftWhitelist: { reminders: {}, lastWeeklyReminderDate: null } } },
    fetchImpl: async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        ok: true,
        links: [
          { discordId: '10000000000000001', gamertag: 'Player One', verified: true },
          { discordId: '10000000000000002', gamertag: 'Not Verified', verified: false },
          { discordId: '10000000000000003', gamertag: 'Bot Account', verified: true },
          { discordId: '10000000000000004', gamertag: 'Not In Server', verified: true },
        ],
      }),
    }),
    now: () => 1_800_000_000_000,
  });

  await service.sync();
  assert.equal(service.linksSnapshot.size, 1);
  assert.equal(service.linksSnapshot.get('10000000000000001').gamertag, 'Player One');
  assert.equal(service.linksSnapshot.has('10000000000000002'), false);
  assert.equal(service.linksSnapshot.has('10000000000000003'), false);
  assert.equal(service.linksSnapshot.has('10000000000000004'), false);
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
    state: { minecraftWhitelist: { reminders: {}, lastWeeklyReminderDate: null } },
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
  assert.match(sent[0].content, /https:\/\/palabok13418\.github\.io\/HSoCrack\//);
  const row = sent[0].components[0].toJSON();
  assert.deepEqual(row.components.map((component) => component.label), [
    'Remind me in 2 weeks',
    "I don't own Minecraft",
  ]);
  assert.equal(store.state.minecraftWhitelist.lastWeeklyReminderDate, '2026-12-28');
  assert.equal(store.state.minecraftWhitelist.reminders['10000000000000002'].lastSentDate, '2026-12-28');
});
