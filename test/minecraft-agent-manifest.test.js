import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildMinecraftAgentManifest,
  floodgateUuidFromXuid,
  normalizeMinecraftGamertag,
} from '../src/services/minecraft-agent-manifest.js';

test('normalizes bounded gamertags and converts XUIDs without numeric precision loss', () => {
  assert.equal(normalizeMinecraftGamertag('  Player One  '), 'Player One');
  assert.equal(normalizeMinecraftGamertag(''), '');
  assert.equal(normalizeMinecraftGamertag('invalid\nname'), '');
  assert.equal(normalizeMinecraftGamertag('a'.repeat(17)), '');
  assert.equal(floodgateUuidFromXuid('2535432196048835'), '00000000-0000-0000-0009-01f64f65c7c3');
  assert.equal(floodgateUuidFromXuid('not-an-xuid'), '');
  assert.equal(floodgateUuidFromXuid('0'), '');
});

test('manifest includes only current members with verified Xbox links', async () => {
  const memberChecks = [];
  const xuidLookups = [];
  const users = [
    { discordId: '10000000000000001', minecraftOAuthTokens: { accessToken: 'token-a' } },
    { discordId: '10000000000000002', minecraftOAuthTokens: { accessToken: 'token-b' } },
    { discordId: '10000000000000003', minecraftOAuthTokens: { accessToken: 'token-c' } },
    { discordId: '10000000000000004', minecraftOAuthTokens: { accessToken: '' } },
  ];
  const manifest = await buildMinecraftAgentManifest({
    users,
    getGuildMember: async (discordId) => {
      memberChecks.push(discordId);
      if (discordId.endsWith('2')) return { ok: true, member: null };
      if (discordId.endsWith('3')) return { ok: true, member: { pending: true, user: { bot: false } } };
      return { ok: true, member: { pending: false, user: { bot: false } } };
    },
    refreshXboxConnection: async (user) => user.discordId.endsWith('1')
      ? { verified: true, revoked: false, name: 'Player One' }
      : { verified: false, revoked: false, name: 'Not Verified' },
    fetchImpl: async (url) => {
      xuidLookups.push(String(url));
      return { ok: true, status: 200, text: async () => '{"xuid":2535432196048835}' };
    },
    now: () => 1_800_000_000_000,
  });

  assert.deepEqual(memberChecks, ['10000000000000001', '10000000000000002', '10000000000000003']);
  assert.equal(xuidLookups.length, 1);
  assert.deepEqual(manifest, {
    ok: true,
    version: 1,
    generatedAtMs: 1_800_000_000_000,
    players: [{
      uuid: '00000000-0000-0000-0009-01f64f65c7c3',
      gamertag: 'Player One',
    }],
  });
});

test('uses the verified Discord Xbox connection ID as XUID without calling Geyser Global API', async () => {
  const expectedXuid = '2535432196048835';
  const manifest = await buildMinecraftAgentManifest({
    users: [{
      discordId: '10000000000000001',
      minecraftOAuthTokens: { accessToken: 'token-a' },
    }],
    getGuildMember: async () => ({
      ok: true,
      member: { pending: false, user: { bot: false } },
    }),
    refreshXboxConnection: async () => ({
      id: expectedXuid,
      name: 'Player One',
      verified: true,
      revoked: false,
    }),
    fetchImpl: async () => {
      throw new Error('A numeric Xbox connection ID must not need Geyser lookup.');
    },
    now: () => 1_800_000_000_000,
  });

  assert.deepEqual(manifest.players, [{
    uuid: floodgateUuidFromXuid(expectedXuid),
    gamertag: 'Player One',
  }]);
});

test('a transient Discord membership failure fails the entire manifest closed', async () => {
  await assert.rejects(() => buildMinecraftAgentManifest({
    users: [{ discordId: '10000000000000001', minecraftOAuthTokens: { accessToken: 'token-a' } }],
    getGuildMember: async () => ({ ok: false, status: 503 }),
    refreshXboxConnection: async () => ({ verified: true, name: 'Player One' }),
    fetchImpl: async () => { throw new Error('Geyser lookup must not run.'); },
  }), /membership verification is temporarily unavailable/);
});

test('a transient Geyser API failure rejects the manifest instead of returning a partial list', async () => {
  await assert.rejects(() => buildMinecraftAgentManifest({
    users: [{ discordId: '10000000000000001', minecraftOAuthTokens: { accessToken: 'token-a' } }],
    getGuildMember: async () => ({ ok: true, member: { user: { bot: false } } }),
    refreshXboxConnection: async () => ({ verified: true, name: 'Player One' }),
    fetchImpl: async () => ({ ok: false, status: 503, text: async () => 'unavailable' }),
  }), /Geyser Global API returned HTTP 503/);
});
