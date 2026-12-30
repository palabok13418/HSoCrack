import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createPasswordCredential } from '../src/web/security-auth.js';
import { createWebServer, WebStore } from '../src/web/server.js';

const ROLE_ID = '1585749786731225138';
const ROLELESS_ID = '123456789012345678';
const ROLE_MEMBER_ID = '223456789012345678';

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

test('password sign-in rechecks the configured Discord role for non-original members', async () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'hsocrack-password-access-'));
  const store = new WebStore(path.join(directory, 'webapp.json'));
  const password = 'HSoCrack password login test 2026!';
  const passwordCredential = await createPasswordCredential(password);
  store.saveUser({
    discordId: ROLELESS_ID,
    username: 'roleless-member',
    passwordCredential,
  });
  store.saveUser({
    discordId: ROLE_MEMBER_ID,
    username: 'role-approved-member',
    passwordCredential,
    minecraftXboxConnection: { id: 'xbox-test', name: 'VerifiedTestGamertag', type: 'xbox', verified: true, revoked: false },
    minecraftOAuthTokens: { accessToken: 'test-access-token', expiresAtMs: Date.now() + 3600000, lastConnectionsCheckAtMs: Date.now(), needsAuthorization: false },
  });

  const server = createWebServer({
    store,
    env: {
      DISCORD_OAUTH_CLIENT_SECRET: 'test-oauth-secret',
      DISCORD_GUILD_ID: '12345678901234567',
      DISCORD_TOKEN: 'test-bot-token',
      WEB_ACCESS_ROLE_ID: ROLE_ID,
      WEB_ALLOWED_DISCORD_USER_IDS: '987654321098765432',
      WEB_FRONTEND_ORIGINS: 'https://palabok13418.github.io',
      WEB_FRONTEND_URL: 'https://palabok13418.github.io/HSoCrack/',
    },
    fetchImpl: async (url) => {
      const id = String(url).split('/').pop();
      return jsonResponse({
        user: { id },
        roles: id === ROLE_MEMBER_ID ? [ROLE_ID] : [],
        pending: false,
      });
    },
    logger: { info() {}, warn() {}, error() {} },
  });

  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });

  const baseUrl = 'http://127.0.0.1:' + server.address().port;
  const headers = {
    Origin: 'https://palabok13418.github.io',
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };
  try {
    const allowed = await fetch(baseUrl + '/auth/password', {
      method: 'POST',
      headers,
      body: JSON.stringify({ identifier: 'role-approved-member', password }),
    });
    assert.equal(allowed.status, 200);
    const session = await allowed.json();
    assert.equal(session.ok, true);
    assert.ok(session.sessionToken);
    assert.match(session.redirect, /dashboard\.html$/);

    const denied = await fetch(baseUrl + '/auth/password', {
      method: 'POST',
      headers,
      body: JSON.stringify({ identifier: 'roleless-member', password }),
    });
    assert.equal(denied.status, 403);
    assert.equal((await denied.json()).error, 'ACCESS_BLOCKED');
    assert.equal(store.getAccessBanCounts().ips, 1);

    const blockedRetry = await fetch(baseUrl + '/auth/password', {
      method: 'POST',
      headers,
      body: JSON.stringify({ identifier: 'role-approved-member', password }),
    });
    assert.equal(blockedRetry.status, 403);
    assert.equal((await blockedRetry.json()).error, 'ACCESS_BLOCKED');
  } finally {
    await new Promise((resolve) => server.close(resolve));
    store.destroy();
    fs.rmSync(directory, { recursive: true, force: true });
  }
});


test('password sign-in reports invalid identifiers separately from invalid passwords', async () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'hsocrack-password-field-errors-'));
  const store = new WebStore(path.join(directory, 'webapp.json'));
  const validPassword = 'HSoCrack password field test 2026!';
  store.saveUser({
    discordId: ROLE_MEMBER_ID,
    username: 'known-password-member',
    passwordCredential: await createPasswordCredential(validPassword),
  });
  const server = createWebServer({
    store,
    env: {
      DISCORD_OAUTH_CLIENT_SECRET: 'test-oauth-secret',
      DISCORD_GUILD_ID: '12345678901234567',
      DISCORD_TOKEN: 'test-bot-token',
      WEB_FRONTEND_ORIGINS: 'https://palabok13418.github.io',
    },
    logger: { info() {}, warn() {}, error() {} },
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const baseUrl = 'http://127.0.0.1:' + server.address().port;
  const headers = {
    Origin: 'https://palabok13418.github.io',
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };
  try {
    const badIdentifier = await fetch(baseUrl + '/auth/password', {
      method: 'POST',
      headers,
      body: JSON.stringify({ identifier: 'not-a-member', password: validPassword }),
    });
    assert.equal(badIdentifier.status, 401);
    assert.equal((await badIdentifier.json()).error, 'INVALID_IDENTIFIER');

    const badPassword = await fetch(baseUrl + '/auth/password', {
      method: 'POST',
      headers,
      body: JSON.stringify({ identifier: 'known-password-member', password: 'wrong password' }),
    });
    assert.equal(badPassword.status, 401);
    assert.equal((await badPassword.json()).error, 'INVALID_PASSWORD');
  } finally {
    await new Promise((resolve) => server.close(resolve));
    store.destroy();
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test('an original approved account outside the Discord server is IP-banned', async () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'hsocrack-missing-guild-member-'));
  const store = new WebStore(path.join(directory, 'webapp.json'));
  const password = 'HSoCrack original member test 2026!';
  const passwordCredential = await createPasswordCredential(password);
  store.saveUser({
    discordId: '987654321098765432',
    username: 'palabok13418',
    globalName: 'Original Approved Member',
    passwordCredential,
  });

  const server = createWebServer({
    store,
    env: {
      DISCORD_OAUTH_CLIENT_SECRET: 'test-oauth-secret',
      DISCORD_GUILD_ID: '12345678901234567',
      DISCORD_TOKEN: 'test-bot-token',
      WEB_ACCESS_ROLE_ID: ROLE_ID,
      WEB_ALLOWED_DISCORD_USER_IDS: '987654321098765432',
      WEB_FRONTEND_ORIGINS: 'https://palabok13418.github.io',
      WEB_FRONTEND_URL: 'https://palabok13418.github.io/HSoCrack/',
    },
    fetchImpl: async () => jsonResponse({ message: 'Unknown Member' }, 404),
    logger: { info() {}, warn() {}, error() {} },
  });

  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });

  const baseUrl = 'http://127.0.0.1:' + server.address().port;
  try {
    const denied = await fetch(baseUrl + '/auth/password', {
      method: 'POST',
      headers: {
        Origin: 'https://palabok13418.github.io',
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({ identifier: 'palabok13418', password }),
    });
    assert.equal(denied.status, 403);
    assert.equal((await denied.json()).error, 'ACCESS_BLOCKED');
    assert.equal(store.getAccessBanCounts().ips, 1);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    store.destroy();
    fs.rmSync(directory, { recursive: true, force: true });
  }
});


test('passkey sign-in label animates from left to right', () => {
  const script = fs.readFileSync(new URL('../assets/web/security.js', import.meta.url), 'utf8');
  assert.match(script, /prepareButtonLetters\(document\.getElementById\('hso-passkey-login-label'\)\);/);
  assert.doesNotMatch(script, /prepareButtonLetters\(document\.getElementById\('hso-passkey-login-label'\),\s*true\)/);
});


test('passkey sign-in supports discoverable credentials without a username or email', () => {
  const client = fs.readFileSync(new URL('../assets/web/security.js', import.meta.url), 'utf8');
  const server = fs.readFileSync(new URL('../src/web/server.js', import.meta.url), 'utf8');
  const supabaseStore = fs.readFileSync(new URL('../src/web/supabase-web-store.js', import.meta.url), 'utf8');

  assert.doesNotMatch(client, /Enter your Discord username or Email first/);
  assert.match(client, /identifier: loginIdentifier\?\.value\.trim\(\) \|\| ''/);
  assert.match(server, /residentKey: 'required'/);
  assert.match(server, /authenticationOptions\.allowCredentials = passkeys\.map/);
  assert.match(server, /responseBody\.response\?\.userHandle/);
  assert.match(server, /canonicalUserHandle === userHandle/);
  assert.match(server, /discordId: user\?\.discordId \|\| ''/);
  assert.match(supabaseStore, /discord_id: accountId \|\| null/);
});
