import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createWebServer, WebStore } from '../src/web/server.js';

test('session exposes a Minecraft whitelist notice only for a verified active Xbox link', async () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'hsocrack-whitelist-notice-'));
  const store = new WebStore(path.join(directory, 'webapp.json'));
  const token = 'MinecraftNoticeSessionToken_123456789012345678';
  const user = {
    discordId: '123456789012345678',
    username: 'original-member',
    globalName: 'Original Member',
    moneyJarQrGenerator: true,
    lastLoginAt: 1770000000000,
    minecraftXboxConnection: {
      id: 'xbox-connection-id',
      name: 'VerifiedGamertag',
      type: 'xbox',
      verified: true,
      revoked: false,
    },
    minecraftOAuthTokens: {
      accessToken: 'connection-access-token',
      refreshToken: 'connection-refresh-token',
      expiresAtMs: Date.now() + 60 * 60 * 1000,
      needsAuthorization: false,
    },
  };
  store.saveUser(user);
  store.createSession(token, user.discordId);

  const server = createWebServer({
    store,
    env: {},
    logger: { info() {}, warn() {}, error() {} },
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });

  try {
    const response = await fetch('http://127.0.0.1:' + server.address().port + '/api/session', {
      headers: { Cookie: '__Host-hso_session=' + token, Accept: 'application/json' },
    });
    assert.equal(response.status, 200);
    const payload = await response.json();
    assert.equal(payload.minecraftWhitelistNotification, true);
    assert.equal(payload.minecraftWhitelistNoticeKey, String(user.lastLoginAt));

    store.saveUser({
      ...user,
      minecraftXboxConnection: { ...user.minecraftXboxConnection, verified: false },
    });
    const unverified = await fetch('http://127.0.0.1:' + server.address().port + '/api/session', {
      headers: { Cookie: '__Host-hso_session=' + token, Accept: 'application/json' },
    });
    assert.equal(unverified.status, 200);
    assert.equal((await unverified.json()).minecraftWhitelistNotification, false);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    store.destroy();
    fs.rmSync(directory, { recursive: true, force: true });
  }
});
