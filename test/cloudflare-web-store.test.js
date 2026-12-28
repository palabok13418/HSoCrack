import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';

import { HSoCrackWebStoreCore } from '../cloudflare/web-store-core.js';

const SEED = 'a'.repeat(128);

function createTestStore() {
  const database = new DatabaseSync(':memory:');
  const sql = {
    exec(query, ...bindings) {
      if (!bindings.length && /^\s*(CREATE|PRAGMA)\b/i.test(query)) {
        database.exec(query);
        return { toArray: () => [], rowsWritten: 0 };
      }
      const statement = database.prepare(query);
      if (/^\s*(SELECT|WITH)\b/i.test(query)) {
        return { toArray: () => statement.all(...bindings), rowsWritten: 0 };
      }
      const result = statement.run(...bindings);
      return { toArray: () => [], rowsWritten: Number(result.changes) };
    },
  };
  const ctx = {
    storage: { sql },
    blockConcurrencyWhile: (callback) => callback(),
  };
  return {
    store: new HSoCrackWebStoreCore(ctx, { WEB_POST_QUANTUM_ENCRYPTION_SEED: SEED }),
    sql,
    close: () => database.close(),
  };
}

test('Durable Object store encrypts member payloads and stores only session-token hashes', async (t) => {
  const fixture = createTestStore();
  t.after(fixture.close);
  const { store, sql } = fixture;
  const discordId = '23456789012345678';
  const rawToken = 'hso-session-token-that-must-not-be-stored';

  await store.saveUser({ discordId, username: 'member', email: 'member@example.com' });
  const encrypted = sql.exec(
    'SELECT encrypted_payload FROM hs_web_users WHERE discord_id = ?',
    discordId,
  ).toArray()[0].encrypted_payload;
  assert.match(encrypted, /hsocrack-post-quantum-web-store-v2/);
  assert.doesNotMatch(encrypted, /member@example\.com|username/);

  await store.saveUser({ discordId, globalName: 'Member Name' });
  assert.deepEqual(await store.getUser(discordId), {
    discordId,
    username: 'member',
    email: 'member@example.com',
    globalName: 'Member Name',
  });

  await store.createSession(rawToken, discordId, Date.now());
  const session = sql.exec(
    'SELECT token_hash FROM hs_web_sessions WHERE discord_id = ?',
    discordId,
  ).toArray()[0];
  assert.equal(session.token_hash, createHash('sha256').update(rawToken).digest('hex'));
  assert.notEqual(session.token_hash, rawToken);
  assert.deepEqual(await store.getUserForSession(rawToken), await store.getUser(discordId));

  await store.deleteSession(rawToken);
  assert.equal(await store.getUserForSession(rawToken), null);
});

test('Durable Object store enforces the eight-session cap and persists hashed access bans', async (t) => {
  const fixture = createTestStore();
  t.after(fixture.close);
  const { store, sql } = fixture;
  const discordId = '23456789012345678';
  await store.saveUser({ discordId, username: 'member' });

  const now = Date.now();
  for (let index = 0; index < 9; index += 1) {
    await store.createSession('session-' + index, discordId, now + index);
  }
  const sessions = sql.exec(
    'SELECT token_hash FROM hs_web_sessions WHERE discord_id = ?',
    discordId,
  ).toArray();
  assert.equal(sessions.length, 8);
  assert.equal(await store.getUserForSession('session-0', now + 20), null);
  assert.ok(await store.getUserForSession('session-8', now + 20));

  assert.equal(await store.addAccessBan({
    ipHash: 'hashed-ip-value',
    deviceHash: 'hashed-device-value',
    discordId,
    reason: 'access_role_missing',
  }, now), true);
  assert.equal(await store.isAccessBanned({ ipHash: 'hashed-ip-value' }), true);
  assert.equal(await store.isAccessBanned({ deviceHash: 'hashed-device-value' }), true);
  assert.deepEqual(await store.getAccessBanCounts(), { ips: 1, devices: 1 });
  assert.deepEqual(await store.removeAccessBans({
    ipHash: 'hashed-ip-value',
    deviceHash: 'hashed-device-value',
  }), { ips: 1, devices: 1 });
  assert.equal(await store.isAccessBanned({
    ipHash: 'hashed-ip-value',
    deviceHash: 'hashed-device-value',
  }), false);
  assert.deepEqual(await store.getAccessBanCounts(), { ips: 0, devices: 0 });

  const otherDiscordId = '34567890123456789';
  const ownerIpHash = '1'.repeat(64);
  const ownerDeviceHash = '2'.repeat(64);
  const currentIpHash = '3'.repeat(64);
  const currentDeviceHash = '4'.repeat(64);
  const unrelatedIpHash = '5'.repeat(64);
  const unrelatedDeviceHash = '6'.repeat(64);
  await store.addAccessBan({ ipHash: ownerIpHash, discordId });
  await store.addAccessBan({ deviceHash: ownerDeviceHash, discordId });
  await store.addAccessBan({ ipHash: currentIpHash, deviceHash: currentDeviceHash, discordId: otherDiscordId });
  await store.addAccessBan({ ipHash: unrelatedIpHash, deviceHash: unrelatedDeviceHash, discordId: otherDiscordId });
  assert.deepEqual(await store.removeOwnerAccessBans({
    discordId,
    ipHash: currentIpHash,
    deviceHash: currentDeviceHash,
  }), { ips: 2, devices: 2 });
  assert.equal(await store.isAccessBanned({ ipHash: ownerIpHash, deviceHash: ownerDeviceHash }), false);
  assert.equal(await store.isAccessBanned({ ipHash: currentIpHash, deviceHash: currentDeviceHash }), false);
  assert.equal(await store.isAccessBanned({ ipHash: unrelatedIpHash, deviceHash: unrelatedDeviceHash }), true);
  assert.deepEqual(await store.getAccessBanCounts(), { ips: 1, devices: 1 });
  assert.deepEqual(await store.removeOwnerAccessBans({ discordId: 'invalid' }), { ips: 0, devices: 0 });

  assert.equal(await store.revokeSessions(discordId), 8);
  assert.equal(await store.getUserForSession('session-8', now + 30), null);
  await store.removeExpiredSessions(now + 30);
});
