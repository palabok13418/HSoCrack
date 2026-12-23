import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { createWebServer, WebStore } from '../src/web/server.js';

async function listen(server) {
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  return 'http://127.0.0.1:' + server.address().port;
}

test('shows the Heatwave dashboard only after a valid signed-in session', async (context) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'hsocrack-dashboard-'));
  const store = new WebStore(path.join(directory, 'webapp.json'));
  const user = {
    discordId: '78901234567890123',
    username: 'dashboard-member',
    globalName: 'Dashboard Member',
    avatarUrl: '',
  };
  const sessionToken = 'dashboard-test-session-token';
  store.saveUser(user);
  store.createSession(sessionToken, user.discordId);

  const server = createWebServer({ env: {}, store });
  const baseUrl = await listen(server);
  context.after(() => {
    server.close();
    fs.rmSync(directory, { recursive: true, force: true });
  });

  const signedOut = await fetch(baseUrl + '/');
  const signedOutMarkup = await signedOut.text();
  assert.match(signedOutMarkup, /class="button discord-button"/);
  assert.doesNotMatch(signedOutMarkup, /heatwave-canvas|Dashboard Member/);

  const signedIn = await fetch(baseUrl + '/', {
    headers: { Cookie: '__Host-hso_session=' + sessionToken },
  });
  assert.equal(signedIn.status, 200);
  const dashboard = await signedIn.text();
  assert.match(dashboard, /id="heatwave-canvas"/);
  assert.match(dashboard, /Dashboard/);
  assert.match(dashboard, /Dashboard Member/);
  assert.match(dashboard, /@dashboard-member/);
  assert.match(dashboard, /SERVER MEMBERSHIP/);
  assert.match(dashboard, /src="\/assets\/web\/heatwave\.js"/);
  assert.doesNotMatch(dashboard, /d8680b1c1576ecc8\.svg|Log In with Discord/);
  assert.match(signedIn.headers.get('content-security-policy'), /script-src 'self'/);
});

test('serves the Heatwave browser module to the signed-in dashboard', async (context) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'hsocrack-heatwave-asset-'));
  const store = new WebStore(path.join(directory, 'webapp.json'));
  const server = createWebServer({ env: {}, store });
  const baseUrl = await listen(server);
  context.after(() => {
    server.close();
    fs.rmSync(directory, { recursive: true, force: true });
  });

  const response = await fetch(baseUrl + '/assets/web/heatwave.js');
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type'), /^text\/javascript/);
  const script = await response.text();
  assert.match(script, /America\/Los_Angeles/);
  assert.match(script, /#243440/);
  assert.match(script, /#F2B866/);

  const head = await fetch(baseUrl + '/assets/web/heatwave.js', { method: 'HEAD' });
  assert.equal(head.status, 200);
  assert.equal(head.headers.get('content-length'), response.headers.get('content-length'));
});
