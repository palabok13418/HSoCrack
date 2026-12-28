import test from 'node:test';
import assert from 'node:assert/strict';
import { PostQuantumVault } from '../src/web/post-quantum-vault.js';
import { SupabaseWebStore } from '../src/web/supabase-web-store.js';

const SEED = 'ab'.repeat(64);
const USER_ID = '123456789012345678';
const responses = (payload, status = 200) => new Response(JSON.stringify(payload), {
  status,
  headers: { 'Content-Type': 'application/json' },
});

test('SupabaseWebStore encrypts user payloads and stores only token digests', async () => {
  let storedUser = null;
  const calls = [];
  const fetchImpl = async (url, options = {}) => {
    calls.push({ url: String(url), options });
    if (String(url).includes('/hsocrack_web_users?select=discord_id&limit=0')) return responses([]);
    if (String(url).includes('/hsocrack_web_users?discord_id=eq.')) {
      return responses(storedUser ? [{ encrypted_payload: storedUser.encrypted_payload }] : []);
    }
    if (String(url).includes('/rpc/hsocrack_upsert_web_user_payload')) {
      const body = JSON.parse(options.body);
      storedUser = { discord_id: body.p_discord_id, encrypted_payload: body.p_encrypted_payload, revision: 1 };
      return responses(1);
    }
    if (String(url).includes('/rpc/hsocrack_create_web_session')) return new Response(null, { status: 204 });
    throw new Error('Unexpected test request: ' + url);
  };

  const store = await SupabaseWebStore.create({
    url: 'https://example.supabase.co',
    serviceRoleKey: 'server-only-test-key',
    postQuantumSeed: SEED,
    fetchImpl,
  });
  const user = { discordId: USER_ID, username: 'member', email: 'member@example.com' };
  await store.saveUser(user);
  assert.equal(storedUser.discord_id, USER_ID);
  assert.notDeepEqual(storedUser.encrypted_payload, user);
  const vault = new PostQuantumVault(SEED);
  assert.deepEqual(
    JSON.parse(vault.open(storedUser.encrypted_payload).toString('utf8')),
    user,
  );
  assert.deepEqual(await store.getUser(USER_ID), user);

  const rawToken = 'raw-session-token-that-must-never-be-persisted';
  await store.createSession(rawToken, USER_ID, 1000);
  const rpc = calls.find((call) => call.url.includes('/rpc/hsocrack_create_web_session'));
  assert.ok(rpc);
  const rpcBody = JSON.parse(rpc.options.body);
  assert.notEqual(rpcBody.p_token_hash, rawToken);
  assert.match(rpcBody.p_token_hash, /^[a-f0-9]{64}$/);
  assert.equal(JSON.stringify(calls).includes(rawToken), false);

  vault.destroy();
  store.destroy();
});

test('SupabaseWebStore removes only selected browser and network access bans', async () => {
  const calls = [];
  const store = await SupabaseWebStore.create({
    url: 'https://example.supabase.co',
    serviceRoleKey: 'server-only-test-key',
    postQuantumSeed: SEED,
    fetchImpl: async (url, options = {}) => {
      calls.push({ url: String(url), method: options.method || 'GET' });
      if (String(url).includes('/hsocrack_web_access_bans?or=')) {
        if (options.method === 'DELETE') return new Response(null, { status: 204 });
        return responses([{ ban_type: 'ip', value_hash: 'a'.repeat(64) }, {
          ban_type: 'device', value_hash: 'b'.repeat(64),
        }]);
      }
      return responses([]);
    },
  });

  assert.deepEqual(await store.removeAccessBans({
    ipHash: 'a'.repeat(64),
    deviceHash: 'b'.repeat(64),
  }), { ips: 1, devices: 1 });
  const deletion = calls.find((call) => call.method === 'DELETE');
  assert.ok(deletion);
  assert.match(deletion.url, /value_hash\.eq\./);
  assert.equal(calls.filter((call) => call.method === 'DELETE').length, 1);
  store.destroy();
});

test('SupabaseWebStore removes all verified-owner bans plus the current network and browser bans only', async () => {
  const calls = [];
  const ownerId = USER_ID;
  const otherId = '234567890123456789';
  const hashes = {
    ownerIp: '1'.repeat(64),
    ownerDevice: '2'.repeat(64),
    currentIp: '3'.repeat(64),
    currentDevice: '4'.repeat(64),
    unrelatedIp: '5'.repeat(64),
    unrelatedDevice: '6'.repeat(64),
  };
  const savedRows = [
    { ban_type: 'ip', value_hash: hashes.ownerIp, discord_id: ownerId },
    { ban_type: 'device', value_hash: hashes.ownerDevice, discord_id: ownerId },
    { ban_type: 'ip', value_hash: hashes.currentIp, discord_id: otherId },
    { ban_type: 'device', value_hash: hashes.currentDevice, discord_id: otherId },
    { ban_type: 'ip', value_hash: hashes.unrelatedIp, discord_id: otherId },
    { ban_type: 'device', value_hash: hashes.unrelatedDevice, discord_id: otherId },
  ];
  const store = await SupabaseWebStore.create({
    url: 'https://example.supabase.co',
    serviceRoleKey: 'server-only-test-key',
    postQuantumSeed: SEED,
    fetchImpl: async (url, options = {}) => {
      const method = options.method || 'GET';
      calls.push({ url: String(url), method });
      if (String(url).includes('/hsocrack_web_access_bans?or=')) {
        if (method === 'DELETE') return new Response(null, { status: 204 });
        return responses(savedRows.filter((row) =>
          row.discord_id === ownerId ||
          (row.ban_type === 'ip' && row.value_hash === hashes.currentIp) ||
          (row.ban_type === 'device' && row.value_hash === hashes.currentDevice)
        ));
      }
      return responses([]);
    },
  });

  assert.deepEqual(await store.removeOwnerAccessBans({
    discordId: ownerId,
    ipHash: hashes.currentIp,
    deviceHash: hashes.currentDevice,
  }), { ips: 2, devices: 2 });

  const lookup = calls.find((call) => call.method === 'GET' && call.url.includes('/hsocrack_web_access_bans?or='));
  const deletion = calls.find((call) => call.method === 'DELETE' && call.url.includes('/hsocrack_web_access_bans?or='));
  assert.ok(lookup);
  assert.ok(deletion);
  assert.match(lookup.url, new RegExp('discord_id\\.eq\\.' + ownerId));
  assert.ok(lookup.url.includes('and(ban_type.eq.ip,value_hash.eq.' + hashes.currentIp + ')'));
  assert.ok(lookup.url.includes('and(ban_type.eq.device,value_hash.eq.' + hashes.currentDevice + ')'));
  assert.equal(lookup.url.includes(hashes.unrelatedIp), false);
  assert.equal(lookup.url.includes(hashes.unrelatedDevice), false);

  const callCount = calls.length;
  assert.deepEqual(await store.removeOwnerAccessBans({ discordId: 'not-a-discord-id' }), { ips: 0, devices: 0 });
  assert.equal(calls.length, callCount);
  store.destroy();
});

test('SupabaseWebStore rejects missing server-only credentials', async () => {
  await assert.rejects(
    SupabaseWebStore.create({ url: 'https://example.supabase.co', postQuantumSeed: SEED }),
    /SUPABASE_URL, SUPABASE_SECRET_KEY/,
  );
});


test('SupabaseWebStore sends modern secret API keys without a JWT Bearer header', async () => {
  let observedHeaders = null;
  const store = await SupabaseWebStore.create({
    url: 'https://example.supabase.co',
    secretKey: 'sb_secret_server_only_test_key',
    postQuantumSeed: SEED,
    fetchImpl: async (_url, options = {}) => {
      observedHeaders = options.headers;
      return responses([]);
    },
  });
  assert.equal(observedHeaders.apikey, 'sb_secret_server_only_test_key');
  assert.equal('Authorization' in observedHeaders, false);
  store.destroy();
});

test('SupabaseWebStore rejects a publishable key for server-side account storage', async () => {
  await assert.rejects(
    SupabaseWebStore.create({
      url: 'https://example.supabase.co',
      secretKey: 'sb_publishable_not_a_server_key',
      postQuantumSeed: SEED,
      fetchImpl: async () => responses([]),
    }),
    /publishable keys cannot access the private web store/,
  );
});
