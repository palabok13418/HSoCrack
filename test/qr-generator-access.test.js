import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createWebServer, WebStore, dashboardPage } from '../src/web/server.js';

async function withServer(run) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'hsocrack-qr-role-'));
  const store = new WebStore(path.join(directory, 'webapp.json'));
  const qrUser = {
    discordId: '123456789012345678',
    username: 'jar-qr-generator',
    globalName: 'QR Generator',
    moneyJarQrGenerator: false,
    jupiterCredentials: { value: 'existing' },
    jupiterConnectedAt: new Date().toISOString(),
    grades: [{ letter: 'A', percentage: '99%', className: 'Sample class' }],
  };
  const token = 'QrOnlySessionToken_1234567890123456789012345';
  store.saveUser(qrUser);
  store.createSession(token, qrUser.discordId);

  const server = createWebServer({
    store,
    env: {
      DISCORD_OAUTH_CLIENT_SECRET: 'test-oauth-secret',
      DISCORD_GUILD_ID: '12345678901234567',
      DISCORD_TOKEN: 'test-bot-token',
      WEB_ACCESS_ROLE_ID: '1585749786731225138',
      WEB_ALLOWED_DISCORD_USER_IDS: '987654321098765432',
      WEB_FRONTEND_ORIGINS: 'https://palabok13418.github.io',
      MONEY_JAR_QR_GENERATOR_DISCORD_USERNAME: 'jar-qr-generator',
    },
    logger: { info() {}, warn() {}, error() {} },
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const baseUrl = 'http://127.0.0.1:' + server.address().port;
  const headers = {
    Cookie: '__Host-hso_session=' + token,
    Origin: 'https://palabok13418.github.io',
    Accept: 'application/json',
  };
  try {
    await run({ baseUrl, headers, store, qrUser });
  } finally {
    await new Promise((resolve) => server.close(resolve));
    store.destroy();
    fs.rmSync(directory, { recursive: true, force: true });
  }
}

test('QR-only account can load its session but cannot use Jupiter or Grades endpoints', async () => {
  await withServer(async ({ baseUrl, headers, store, qrUser }) => {
    const sessionResponse = await fetch(baseUrl + '/api/session', { headers });
    assert.equal(sessionResponse.status, 200);
    const session = await sessionResponse.json();
    assert.equal(session.user.moneyJarQrGenerator, true);
    assert.deepEqual(session.jupiterStatus, { connected: false });
    assert.equal(store.getUser(qrUser.discordId).jupiterCredentials, null);
    assert.equal(store.getUser(qrUser.discordId).jupiterConnectedAt, null);
    assert.deepEqual(store.getUser(qrUser.discordId).grades, []);

    const markup = dashboardPage(store.getUser(qrUser.discordId), '', 'QR Generator', { connected: false });
    assert.doesNotMatch(markup, /id="account-tab-connections"/);
    assert.doesNotMatch(markup, /id="jupiter-connection-form"/);
    assert.match(markup, /id="hso-password-form"/);
    assert.match(markup, /id="hso-passkey-add"/);
    assert.match(markup, /id="hso-totp-start"/);

    const connection = await fetch(baseUrl + '/api/jupiter/connection', { headers });
    assert.equal(connection.status, 403);
    assert.equal((await connection.json()).error, 'FEATURE_NOT_AVAILABLE_FOR_QR_GENERATOR');

    const gradeCheck = await fetch(baseUrl + '/api/jupiter/check', {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: '{}',
    });
    assert.equal(gradeCheck.status, 403);
    assert.equal((await gradeCheck.json()).error, 'FEATURE_NOT_AVAILABLE_FOR_QR_GENERATOR');

    const grades = await fetch(baseUrl + '/api/dashboard/grades', { headers });
    assert.equal(grades.status, 403);
    assert.equal((await grades.json()).error, 'FEATURE_NOT_AVAILABLE_FOR_QR_GENERATOR');
  });
});
