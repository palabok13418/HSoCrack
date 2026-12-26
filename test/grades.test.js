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

test('grades are private to the signed-in member and persist four editable classes', async (context) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'hsocrack-grades-'));
  const store = new WebStore(path.join(directory, 'webapp.json'));
  const user = {
    discordId: '78901234567890123',
    username: 'grades-member',
    globalName: 'Grades Member',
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
  const empty = await fetch(baseUrl + '/api/dashboard/grades', { headers });
  assert.equal(empty.status, 200);
  assert.deepEqual((await empty.json()).grades, []);

  const grades = [
    { letter: 'A', percentage: '95', className: 'English 10' },
    { letter: 'B+', percentage: '88%', className: 'Biology' },
    { letter: 'A-', percentage: '91.5', className: 'Algebra II' },
    { letter: 'B', percentage: '85', className: 'World History' },
  ];
  const saved = await fetch(baseUrl + '/api/dashboard/grades', {
    method: 'PUT',
    headers: { ...headers, 'content-type': 'application/json' },
    body: JSON.stringify({ grades }),
  });
  assert.equal(saved.status, 200);
  const savedData = await saved.json();
  assert.equal(savedData.grades.length, 4);
  assert.equal(savedData.grades[0].percentage, '95%');
  assert.equal(savedData.grades[1].percentage, '88%');
  assert.equal(savedData.grades[2].percentage, '91.5%');
  assert.equal(savedData.grades[3].className, 'World History');

  const reloaded = await fetch(baseUrl + '/api/dashboard/grades', { headers });
  assert.deepEqual((await reloaded.json()).grades, savedData.grades);
  assert.deepEqual(store.getUser(user.discordId).grades, savedData.grades);
});

test('grade API rejects incomplete and malformed grade sets', async (context) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'hsocrack-grades-invalid-'));
  const store = new WebStore(path.join(directory, 'webapp.json'));
  const user = { discordId: '78901234567890124', username: 'grades-member' };
  const token = 'grades-invalid-session-token';
  store.saveUser(user);
  store.createSession(token, user.discordId);
  const server = createWebServer({ env: {}, store, logger: { info() {}, warn() {} } });
  const baseUrl = await listen(server);
  context.after(() => {
    server.close();
    fs.rmSync(directory, { recursive: true, force: true });
  });
  const headers = { Cookie: '__Host-hso_session=' + token, Origin: baseUrl, 'content-type': 'application/json' };
  const incomplete = await fetch(baseUrl + '/api/dashboard/grades', {
    method: 'PUT', headers, body: JSON.stringify({ grades: [{ letter: 'A', percentage: '95', className: 'English' }] }),
  });
  assert.equal(incomplete.status, 400);
  assert.equal((await incomplete.json()).error, 'FOUR_CLASSES_REQUIRED');

  const invalid = await fetch(baseUrl + '/api/dashboard/grades', {
    method: 'PUT',
    headers,
    body: JSON.stringify({ grades: Array.from({ length: 4 }, (_, index) => ({
      letter: 'A', percentage: '999%', className: 'Class ' + index,
    })) }),
  });
  assert.equal(invalid.status, 400);
  assert.equal((await invalid.json()).error, 'INVALID_GRADE_ENTRY');
});

test('serves the local screenshot-grade editor and OCR browser module', async (context) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'hsocrack-grades-assets-'));
  const store = new WebStore(path.join(directory, 'webapp.json'));
  const token = 'grades-assets-session-token';
  store.saveUser({ discordId: '78901234567890125', username: 'grades-member' });
  store.createSession(token, '78901234567890125');
  const server = createWebServer({ env: {}, store, logger: { info() {}, warn() {} } });
  const baseUrl = await listen(server);
  context.after(() => {
    server.close();
    fs.rmSync(directory, { recursive: true, force: true });
  });

  const page = await fetch(baseUrl + '/', { headers: { Cookie: '__Host-hso_session=' + token } });
  const markup = await page.text();
  assert.match(markup, /id="grades-screenshots" type="file"[^>]*multiple/);
  assert.match(markup, /tesseract\.js@5/);
  assert.match(markup, /id="grades-save"/);
  assert.match(markup, /id="jupiter-connection-form"/);
  assert.match(markup, /Jupiter Ed/);
  assert.match(markup, /id="manage-account-overlay" hidden/);
    assert.match(markup, /src="\\/assets\\/web\\/jupiter-icon"/);
  assert.doesNotMatch(markup, /https:\/\/login\\.jupitered\\.com\\/media\\/icon_jupiter_32\\.png/);
  assert.match(markup, /id="account-panel-connections"/);
  assert.match(markup, /id="jupiter-check"/);
  assert.match(markup, /id="jupiter-school"/);
  assert.match(markup, /id="jupiter-city"/);
  assert.match(markup, /id="jupiter-state"/);
  assert.match(markup, /Verification challenges are never bypassed/);
  assert.match(page.headers.get('content-security-policy'), /https:\/\/cdn\.jsdelivr\.net/);

  const scriptResponse = await fetch(baseUrl + '/assets/web/grades.js');
  assert.equal(scriptResponse.status, 200);
  const script = await scriptResponse.text();
  assert.match(script, /createWorker\('eng'\)/);
  assert.match(script, /parseOcrText/);
  assert.match(script, /Upload another screenshot/);
  assert.match(script, /method: 'PUT'/);

  const jupiterResponse = await fetch(baseUrl + '/assets/web/jupiter.js');
  assert.equal(jupiterResponse.status, 200);
  const jupiterScript = await jupiterResponse.text();
  assert.match(jupiterScript, /method: 'DELETE'/);
  assert.match(jupiterScript, /api\/jupiter\/check/);
  assert.match(jupiterScript, /hso:grades-updated/);
  assert.match(jupiterScript, /hso:jupiter-connection/);
  assert.match(jupiterScript, /passwordInput.value = ''/);
  assert.match(jupiterScript, /credentials: 'same-origin'/);
  assert.match(jupiterScript, /Your HSoCrack sign-in has expired or is no longer valid/);
});
