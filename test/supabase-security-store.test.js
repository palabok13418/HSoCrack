import test from 'node:test';
import assert from 'node:assert/strict';
import { SupabaseWebStore } from '../src/web/supabase-web-store.js';

const SEED = 'ab'.repeat(64);
const USER_ID = '123456789012345678';

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

test('Supabase security store indexes normalized identifiers with keyed hashes and consumes challenges once', async () => {
  let stored = null;
  let challengeRow = null;
  const calls = [];
  const fetchImpl = async (urlValue, options = {}) => {
    const url = String(urlValue);
    calls.push({ url, options });
    if (url.includes('/hsocrack_web_users?select=discord_id&limit=0')) return jsonResponse([]);
    if (url.includes('/hsocrack_web_users?select=username_lookup_hash,email_lookup_hash&limit=0')) return jsonResponse([]);
    if (url.includes('/hsocrack_web_auth_challenges?select=challenge_id&limit=0')) return jsonResponse([]);
    if (url.includes('/rpc/hsocrack_upsert_web_user_payload_v2')) {
      const body = JSON.parse(options.body);
      stored = {
        discord_id: body.p_discord_id,
        encrypted_payload: body.p_encrypted_payload,
        username_lookup_hash: body.p_username_lookup_hash,
        email_lookup_hash: body.p_email_lookup_hash,
        revision: Number(body.p_expected_revision || 0) + 1,
      };
      return jsonResponse(stored.revision);
    }
    if (url.includes('/hsocrack_web_users?discord_id=eq.')) {
      return jsonResponse(stored ? [{
        encrypted_payload: stored.encrypted_payload,
        revision: stored.revision,
      }] : []);
    }
    if (url.includes('/hsocrack_web_users?or=')) {
      const found = stored && (
        url.includes(stored.username_lookup_hash) ||
        url.includes(stored.email_lookup_hash)
      );
      return jsonResponse(found ? [{ discord_id: USER_ID }] : []);
    }
    if (url.includes('/hsocrack_web_auth_challenges') && options.method === 'POST') {
      challengeRow = JSON.parse(options.body)[0];
      return new Response(null, { status: 201 });
    }
    if (url.includes('/hsocrack_web_auth_challenges') && options.method === 'DELETE') {
      const valid = challengeRow &&
        url.includes(challengeRow.challenge_id) &&
        url.includes(challengeRow.purpose) &&
        Number(challengeRow.expires_at_ms) > Date.now();
      if (!valid) return jsonResponse([]);
      const result = [{
        challenge_hash: challengeRow.challenge_hash,
        discord_id: challengeRow.discord_id,
        purpose: challengeRow.purpose,
        context: challengeRow.context,
        expires_at_ms: challengeRow.expires_at_ms,
      }];
      challengeRow = null;
      return jsonResponse(result);
    }
    throw new Error('Unexpected Supabase request: ' + url);
  };

  const store = await SupabaseWebStore.create({
    url: 'https://example.supabase.co',
    secretKey: 'sb_secret_test_only',
    postQuantumSeed: SEED,
    fetchImpl,
  });
  assert.equal(store.securityFeaturesReady, true);

  await store.saveUser({
    discordId: USER_ID,
    username: 'MemberExample',
    email: 'member@example.com',
    emailVerified: true,
  });
  assert.match(stored.username_lookup_hash, /^[a-f0-9]{64}$/);
  assert.match(stored.email_lookup_hash, /^[a-f0-9]{64}$/);
  assert.notEqual(stored.username_lookup_hash, 'memberexample');
  assert.notEqual(stored.email_lookup_hash, 'member@example.com');

  const usernameMatch = await store.getUserByLoginIdentifier('  @MEMBEREXAMPLE ');
  assert.equal(usernameMatch.discordId, USER_ID);
  const emailMatch = await store.getUserByLoginIdentifier('MEMBER@example.com');
  assert.equal(emailMatch.discordId, USER_ID);

  const challengeId = 'a'.repeat(48);
  const challengeValue = 'unpredictable-web-authentication-challenge-value';
  await store.createAuthChallenge({
    challengeId,
    challenge: challengeValue,
    discordId: USER_ID,
    purpose: 'passkey_registration',
    context: { origin: 'https://palabok13418.github.io', rpId: 'palabok13418.github.io' },
    expiresAtMs: Date.now() + 5 * 60_000,
  });
  assert.match(challengeRow.challenge_hash, /^[a-f0-9]{64}$/);
  assert.notEqual(challengeRow.challenge_hash, challengeValue);

  const consumed = await store.takeAuthChallenge(challengeId, 'passkey_registration');
  assert.equal(consumed.discordId, USER_ID);
  assert.equal(consumed.context.rpId, 'palabok13418.github.io');
  assert.equal(await store.takeAuthChallenge(challengeId, 'passkey_registration'), null);
  assert.ok(calls.some((call) => call.options.method === 'DELETE'));

  const discoverableChallengeId = 'b'.repeat(48);
  await store.createAuthChallenge({
    challengeId: discoverableChallengeId,
    challenge: challengeValue + '-discoverable',
    discordId: '',
    purpose: 'passkey_authentication',
    context: { origin: 'https://palabok13418.github.io', rpId: 'palabok13418.github.io' },
    expiresAtMs: Date.now() + 5 * 60_000,
  });
  assert.equal(challengeRow.discord_id, null);
  const discoverableChallenge = await store.takeAuthChallenge(discoverableChallengeId, 'passkey_authentication');
  assert.equal(discoverableChallenge.discordId, '');

  store.destroy();
});
