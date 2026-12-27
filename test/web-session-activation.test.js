import test from 'node:test';
import assert from 'node:assert/strict';
import { createWebServer } from '../src/web/server.js';

const FRONTEND_ORIGIN = 'https://palabok13418.github.io';
const SESSION_TOKEN = 'A'.repeat(43);

async function withServer(run) {
  const user = {
    discordId: '12345678901234567',
    username: 'approved-member',
    globalName: 'Approved Member',
  };
  const store = {
    async isAccessBanned() { return false; },
    async getUserForSession(token) {
      return token === SESSION_TOKEN ? user : null;
    },
    async getUser(discordId) {
      return discordId === user.discordId ? user : null;
    },
    async deleteSession() {},
    async revokeSessions() {},
  };
  const server = createWebServer({
    env: {
      DISCORD_OAUTH_CLIENT_SECRET: 'test-oauth-secret',
      DISCORD_TOKEN: 'test-bot-token',
      DISCORD_GUILD_ID: '123456789012345678',
      WEB_ACCESS_ROLE_ID: '1585749786731225138',
      WEB_ALLOWED_DISCORD_USER_IDS: user.discordId,
      WEB_FRONTEND_URL: FRONTEND_ORIGIN + '/HSoCrack/',
      WEB_FRONTEND_ORIGINS: FRONTEND_ORIGIN,
    },
    store,
    logger: { info() {}, warn() {}, error() {} },
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const address = server.address();
  try {
    await run('http://127.0.0.1:' + address.port);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

test('Pages session activation sets a partitioned HttpOnly cookie for the approved frontend origin', async () => {
  await withServer(async (origin) => {
    const response = await fetch(origin + '/auth/session/activate', {
      method: 'POST',
      headers: {
        Origin: FRONTEND_ORIGIN,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({ sessionToken: SESSION_TOKEN }),
    });

    assert.equal(response.status, 204);
    const cookies = response.headers.getSetCookie?.() || [response.headers.get('set-cookie') || ''];
    assert.ok(cookies.some((value) => value.includes('__Host-hso_session=')));
    assert.ok(cookies.some((value) => /; Partitioned(?:;|$)/i.test(value)));
    assert.ok(cookies.some((value) => /; HttpOnly(?:;|$)/i.test(value)));
    assert.ok(cookies.some((value) => /; Secure(?:;|$)/i.test(value)));
    assert.ok(cookies.some((value) => /; SameSite=None(?:;|$)/i.test(value)));
  });
});

test('Pages session activation rejects unknown session tokens', async () => {
  await withServer(async (origin) => {
    const response = await fetch(origin + '/auth/session/activate', {
      method: 'POST',
      headers: {
        Origin: FRONTEND_ORIGIN,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ sessionToken: 'B'.repeat(43) }),
    });

    assert.equal(response.status, 401);
    assert.deepEqual(await response.json(), { ok: false, error: 'INVALID_SESSION' });
  });
});

test('Pages session activation rejects origins outside the configured frontend allowlist', async () => {
  await withServer(async (origin) => {
    const response = await fetch(origin + '/auth/session/activate', {
      method: 'POST',
      headers: {
        Origin: 'https://attacker.example',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ sessionToken: SESSION_TOKEN }),
    });

    assert.equal(response.status, 403);
    assert.deepEqual(await response.json(), { ok: false, error: 'SAME_ORIGIN_REQUIRED' });
  });
});

test('Pages API requests can use the in-memory bearer fallback when partitioned cookies are unavailable', async () => {
  await withServer(async (origin) => {
    const response = await fetch(origin + '/api/session', {
      headers: {
        Origin: FRONTEND_ORIGIN,
        Authorization: 'Bearer ' + SESSION_TOKEN,
      },
    });

    assert.equal(response.status, 200);
    const payload = await response.json();
    assert.equal(payload.ok, true);
    assert.equal(payload.user.username, 'approved-member');
  });
});
