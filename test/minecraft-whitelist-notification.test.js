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
    assert.equal(Object.hasOwn(payload, 'minecraftWhitelistNoticeKey'), false);
    const shownAt = store.getUser(user.discordId)?.minecraftWhitelistNoticeShownAtMs;
    assert.ok(Number.isSafeInteger(shownAt));

    // A later OAuth profile update must retain the persistent, one-time marker.
    store.saveUser({ ...user, lastLoginAt: Date.now() });
    assert.equal(store.getUser(user.discordId)?.minecraftWhitelistNoticeShownAtMs, shownAt);
    const secondSignIn = await fetch('http://127.0.0.1:' + server.address().port + '/api/session', {
      headers: { Cookie: '__Host-hso_session=' + token, Accept: 'application/json' },
    });
    assert.equal(secondSignIn.status, 200);
    assert.equal((await secondSignIn.json()).minecraftWhitelistNotification, false);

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


test('Minecraft whitelist notice is bottom-right and inherits the active design-language tokens', () => {
  const bootstrap = fs.readFileSync(new URL('../assets/web/pages-bootstrap.js', import.meta.url), 'utf8');
  const styles = bootstrap.slice(
    bootstrap.indexOf("function showMinecraftWhitelistNotification"),
    bootstrap.indexOf("void loadSession()"),
  );
  assert.match(styles, /position:fixed;top:auto;right:[^;]+;bottom:/);
  assert.match(styles, /var\(--hso-theme-elevated/);
  assert.match(styles, /var\(--hso-theme-border/);
  assert.match(styles, /var\(--hso-theme-accent/);
  assert.match(styles, /var\(--hso-theme-radius/);
  assert.match(styles, /var\(--hso-theme-shadow/);
  assert.doesNotMatch(styles, /sessionStorage/);
});
