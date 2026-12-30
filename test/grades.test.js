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

const SAMPLE_GRADES = [
  { letter: 'A', percentage: '95%', className: 'English 10' },
  { letter: 'B+', percentage: '88%', className: 'Biology' },
  { letter: 'A-', percentage: '91.5%', className: 'Algebra II' },
  { letter: 'B', percentage: '85%', className: 'World History' },
];

test('grades are private to the signed-in member and exposed as read-only dashboard data', async (context) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'hsocrack-grades-'));
  const store = new WebStore(path.join(directory, 'webapp.json'));
  const user = {
    discordId: '78901234567890123',
    username: 'grades-member',
    globalName: 'Grades Member',
    grades: SAMPLE_GRADES,
    gradesUpdatedAt: '2026-12-30T12:00:00.000Z',
  };
  const token = 'grades-test-session-token';
  store.saveUser(user);
  store.createSession(token, user.discordId);

  const server = createWebServer({ env: {}, store, logger: { info() {}, warn() {} } });
  const baseUrl = await listen(server);
  context.after(() => {
    server.close();
    fs.rmSync(directory, { recursive: true, force: true });
  });

  const unauthorized = await fetch(baseUrl + '/api/dashboard/grades');
  assert.equal(unauthorized.status, 401);

  const headers = { Cookie: '__Host-hso_session=' + token, Origin: baseUrl };
  const response = await fetch(baseUrl + '/api/dashboard/grades', { headers });
  assert.equal(response.status, 200);
  const data = await response.json();
  assert.deepEqual(data.grades, SAMPLE_GRADES);
  assert.equal(data.updatedAt, user.gradesUpdatedAt);
});

test('dashboard grade API rejects manual grade writes', async (context) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'hsocrack-grades-readonly-'));
  const store = new WebStore(path.join(directory, 'webapp.json'));
  const user = { discordId: '78901234567890124', username: 'grades-member', grades: SAMPLE_GRADES };
  const token = 'grades-readonly-session-token';
  store.saveUser(user);
  store.createSession(token, user.discordId);
  const server = createWebServer({ env: {}, store, logger: { info() {}, warn() {} } });
  const baseUrl = await listen(server);
  context.after(() => {
    server.close();
    fs.rmSync(directory, { recursive: true, force: true });
  });
  const response = await fetch(baseUrl + '/api/dashboard/grades', {
    method: 'PUT',
    headers: {
      Cookie: '__Host-hso_session=' + token,
      Origin: baseUrl,
      'content-type': 'application/json',
    },
    body: JSON.stringify({ grades: SAMPLE_GRADES }),
  });
  assert.equal(response.status, 405);
  assert.equal(response.headers.get('allow'), 'GET, HEAD');
  assert.deepEqual(store.getUser(user.discordId).grades, SAMPLE_GRADES);
});

test('dashboard shows the automatic Jupiter grade card without screenshot or manual-entry controls', async (context) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'hsocrack-grades-assets-'));
  const store = new WebStore(path.join(directory, 'webapp.json'));
  const token = 'grades-assets-session-token';
  store.saveUser({ discordId: '78901234567890125', username: 'grades-member', jupiterCredentials: { encrypted: true } });
  store.createSession(token, '78901234567890125');
  const server = createWebServer({ env: {}, store, logger: { info() {}, warn() {} } });
  const baseUrl = await listen(server);
  context.after(() => {
    server.close();
    fs.rmSync(directory, { recursive: true, force: true });
  });

  const page = await fetch(baseUrl + '/', { headers: { Cookie: '__Host-hso_session=' + token } });
  const markup = await page.text();
  assert.match(markup, /id="dashboard-grades"[^>]*>/);
  assert.match(markup, /<h2 class="dashboard-card-title" id="dashboard-grades-title">Grades<\\/h2>/);
  assert.match(markup, /id="grades-results" class="grades-list"/);
  assert.doesNotMatch(markup, /Academics|No grades saved|grades-screenshots|grades-manual|grades-editor|grades-save|tesseract\\.js|screenshot import/i);
  assert.match(markup, /id="jupiter-connection-form"/);
  assert.match(markup, /id="manage-account-overlay" hidden/);
  assert.ok(markup.includes('src="/assets/web/jupiter-icon"'));
  assert.equal(markup.includes('https://login.jupitered.com/media/icon_jupiter_32.png'), false);
  assert.match(markup, /id="account-panel-connections"/);
  assert.match(markup, /id="jupiter-check"/);
  assert.match(markup, /id="jupiter-school"/);
  assert.match(markup, /id="jupiter-city"/);
  assert.match(markup, /id="jupiter-state"/);
  assert.match(markup, /Verification challenges are never bypassed/);
  assert.doesNotMatch(markup, /src="https:\\/\\/cdn\\.jsdelivr\\.net\\/npm\\/tesseract\\.js/);

  const scriptResponse = await fetch(baseUrl + '/assets/web/grades.js');
  assert.equal(scriptResponse.status, 200);
  const script = await scriptResponse.text();
  assert.match(script, /hso:grades-updated/);
  assert.match(script, /api\\/dashboard\\/grades/);
  assert.doesNotMatch(script, /Tesseract|createWorker|readScreenshots|parseOcrText|grades-manual|method: 'PUT'/);

  const jupiterResponse = await fetch(baseUrl + '/assets/web/jupiter.js');
  assert.equal(jupiterResponse.status, 200);
  const jupiterScript = await jupiterResponse.text();
  assert.match(jupiterScript, /method: 'DELETE'/);
  assert.match(jupiterScript, /api\\/jupiter\\/check/);
  assert.match(jupiterScript, /hso:grades-updated/);
  assert.match(jupiterScript, /hso:jupiter-connection/);
  assert.match(jupiterScript, /passwordInput.value = ''/);
  assert.match(jupiterScript, /credentials: 'same-origin'/);
  assert.match(jupiterScript, /Your HSoCrack sign-in has expired or is no longer valid/);
});
