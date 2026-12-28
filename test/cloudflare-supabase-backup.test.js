import test from 'node:test';
import assert from 'node:assert/strict';

import { createCloudflareSupabaseWebStore } from '../cloudflare/web-server.js';

const SEED = 'ab'.repeat(64);

test('Cloudflare backup probes and uses the same feature-complete Supabase web store', async () => {
  const requests = [];
  const store = await createCloudflareSupabaseWebStore({
    SUPABASE_URL: 'https://example.supabase.co',
    SUPABASE_SERVICE_ROLE_KEY: 'server-only-cloudflare-test-key',
    WEB_POST_QUANTUM_ENCRYPTION_SEED: SEED,
  }, async (url, options = {}) => {
    requests.push({ url: String(url), headers: options.headers || {} });
    return new Response('[]', {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  });

  assert.equal(store.securityFeaturesReady, true);
  assert.equal(store.moneyJarFeaturesReady, true);
  assert.equal(typeof store.createAuthChallenge, 'function');
  assert.equal(typeof store.createMoneyJarChallenge, 'function');
  assert.ok(requests.some((request) => request.url.includes('/hsocrack_web_users?select=discord_id')));
  assert.ok(requests.some((request) => request.url.includes('/hsocrack_web_auth_challenges')));
  assert.ok(requests.some((request) => request.url.includes('/hsocrack_money_jar_challenges')));
  assert.ok(requests.some((request) => request.url.includes('/hsocrack_money_jar_entries')));
  assert.ok(requests.every((request) => request.headers.apikey === 'server-only-cloudflare-test-key'));
  assert.equal(JSON.stringify(requests).includes(SEED), false);

  store.destroy();
});
