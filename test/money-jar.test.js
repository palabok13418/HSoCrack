import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { tmpdir } from 'node:os';
import { WebStore, createWebServer, dashboardPage } from '../src/web/server.js';
import { createHash, randomBytes } from 'node:crypto';

const CONTRIBUTOR_A = '11111111111111111';
const CONTRIBUTOR_B = '22222222222222222';
const QR_GENERATOR = '33333333333333333';
const OUTSIDER = '44444444444444444';
const ORIGIN = 'https://palabok13418.github.io';

async function withServer(run, {
  env: envOverrides = {},
  fetchImpl = fetch,
  missingProfileIds = [],
} = {}) {
  const directory = fs.mkdtempSync(path.join(tmpdir(), 'hso-money-jar-'));
  const store = new WebStore(path.join(directory, 'web.json'));
  const env = {
    WEB_ALLOWED_DISCORD_USER_IDS: [CONTRIBUTOR_A, CONTRIBUTOR_B].join(','),
    MONEY_JAR_QR_GENERATOR_DISCORD_USERNAME: 'jarhelper',
    WEB_FRONTEND_ORIGINS: ORIGIN,
    ...envOverrides,
  };
  const users = [
    { discordId: CONTRIBUTOR_A, username: 'membera', globalName: 'Member A' },
    { discordId: CONTRIBUTOR_B, username: 'memberb', globalName: 'Member B' },
    { discordId: QR_GENERATOR, username: 'jarhelper', globalName: 'Jar Helper', moneyJarQrGenerator: true },
    { discordId: OUTSIDER, username: 'outsider', globalName: 'Outsider' },
  ];
  const sessions = new Map();
  for (const user of users) {
    if (!missingProfileIds.includes(user.discordId)) store.saveUser(user);
    const token = randomBytes(32).toString('base64url');
    store.createSession(token, user.discordId);
    sessions.set(user.discordId, token);
  }
  const server = createWebServer({ env, store, fetchImpl, logger: { info() {}, warn() {}, error() {} } });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = 'http://127.0.0.1:' + server.address().port;
  try {
    await run({ store, sessions, base });
  } finally {
    await new Promise((resolve) => server.close(resolve));
    store.destroy();
    fs.rmSync(directory, { recursive: true, force: true });
  }
}

async function call(base, token, pathname, method = 'GET', payload = undefined) {
  const response = await fetch(base + pathname, {
    method,
    headers: {
      Cookie: '__Host-hso_session=' + token,
      Origin: ORIGIN,
      ...(payload === undefined ? {} : { 'Content-Type': 'application/json' }),
    },
    ...(payload === undefined ? {} : { body: JSON.stringify(payload) }),
  });
  const body = await response.json();
  return { status: response.status, body };
}

test('Money Jar QR generator can create a short-lived request but cannot approve it', async () => {
  await withServer(async ({ store, sessions, base }) => {
    const created = await call(base, sessions.get(QR_GENERATOR), '/api/money-jar/qr', 'POST', { amount: '12.50' });
    assert.equal(created.status, 200);
    assert.equal(created.body.amountCents, 1250);
    assert.match(created.body.manualCode, /^[A-Za-z0-9_-]{40,64}$/);
    assert.match(created.body.qrSvg, /<svg/);
    const forbidden = await call(base, sessions.get(QR_GENERATOR), '/api/money-jar/approve', 'POST', { token: created.body.manualCode });
    assert.equal(forbidden.status, 403);
    assert.equal((await store.getMoneyJarSummary()).balanceCents, 0);
  });
});

test('Money Jar uses Bot-authenticated Discord member avatars when a website profile is missing', async () => {
  const guildId = '55555555555555555';
  const avatarHashes = new Map([
    [CONTRIBUTOR_A, 'abcdef0123456789abcdef01'],
    [CONTRIBUTOR_B, 'fedcba9876543210fedcba98'],
  ]);
  const fetched = [];
  const fetchImpl = async (url, options = {}) => {
    const path = String(url);
    fetched.push({ url: path, authorization: options.headers?.Authorization || '' });
    const id = path.match(/\/members\/(\d+)$/)?.[1];
    const hash = avatarHashes.get(id);
    if (!hash) return new Response('{}', { status: 404 });
    const user = id === CONTRIBUTOR_A
      ? { id, username: 'membera', global_name: 'Riley', avatar: null }
      : { id, username: 'memberb', global_name: 'Santino', avatar: null };
    return new Response(JSON.stringify({
      user,
      nick: id === CONTRIBUTOR_A ? 'Riley' : 'Santino',
      avatar: hash,
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };

  await withServer(async ({ sessions, base }) => {
    const response = await call(base, sessions.get(QR_GENERATOR), '/api/money-jar');
    assert.equal(response.status, 200);
    const members = response.body.summary.members;
    assert.deepEqual(members.map((member) => member.firstName), ['Riley', 'Santino']);
    assert.match(members[0].avatarUrl,
      new RegExp('/guilds/' + guildId + '/users/' + CONTRIBUTOR_A + '/avatars/' + avatarHashes.get(CONTRIBUTOR_A) + '.png'));
    assert.match(members[1].avatarUrl,
      new RegExp('/guilds/' + guildId + '/users/' + CONTRIBUTOR_B + '/avatars/' + avatarHashes.get(CONTRIBUTOR_B) + '.png'));
    assert.equal(fetched.length, 2);
    assert.ok(fetched.every((entry) => entry.authorization === 'Bot test-money-jar-token'));
    assert.ok(!JSON.stringify(response.body).includes('test-money-jar-token'));
  }, {
    env: {
      DISCORD_GUILD_ID: guildId,
      DISCORD_TOKEN: 'test-money-jar-token',
    },
    fetchImpl,
    missingProfileIds: [CONTRIBUTOR_A],
  });
});

test('only a permanent allowlisted contributor can approve a QR request once', async () => {
  await withServer(async ({ store, sessions, base }) => {
    const created = await call(base, sessions.get(QR_GENERATOR), '/api/money-jar/qr', 'POST', { amount: '7.25' });
    assert.equal(created.status, 200);
    const preview = await call(base, sessions.get(CONTRIBUTOR_A), '/api/money-jar/preview', 'POST', { token: created.body.manualCode });
    assert.equal(preview.status, 200);
    assert.equal(preview.body.preview.amountCents, 725);
    const confirmed = await call(base, sessions.get(CONTRIBUTOR_A), '/api/money-jar/approve', 'POST', { token: created.body.manualCode });
    assert.equal(confirmed.status, 200);
    assert.equal(confirmed.body.summary.balanceCents, 725);
    const replay = await call(base, sessions.get(CONTRIBUTOR_B), '/api/money-jar/approve', 'POST', { token: created.body.manualCode });
    assert.equal(replay.status, 404);
    assert.equal((await store.getMoneyJarSummary()).entryCount, 1);
  });
});

test('an ordinary site member cannot view Money Jar data or generate a QR request', async () => {
  await withServer(async ({ sessions, base }) => {
    const read = await call(base, sessions.get(OUTSIDER), '/api/money-jar');
    assert.equal(read.status, 403);
    const create = await call(base, sessions.get(CONTRIBUTOR_A), '/api/money-jar/qr', 'POST', { amount: '0' });
    assert.equal(create.status, 403);
  });
});

test('Money Jar QR tokens are stored as hashes rather than plaintext', async () => {
  await withServer(async ({ store, sessions, base }) => {
    const created = await call(base, sessions.get(QR_GENERATOR), '/api/money-jar/qr', 'POST', { amount: '3.00' });
    assert.equal(created.status, 200);
    const hash = createHash('sha256').update(created.body.manualCode).digest('hex');
    const serialized = fs.readFileSync(store.filePath, 'utf8');
    assert.ok(serialized.includes(hash));
    assert.ok(!serialized.includes(created.body.manualCode));
  });
});

test('Dashboard markup follows the RSZK title, centered total, and connected three-digit amount field', () => {
  const markup = dashboardPage({
    discordId: CONTRIBUTOR_A, globalName: 'Member A', username: 'membera',
    email: '', emailVerified: false,
  });
  assert.match(markup, /data-jar-name-initial="R"/);
  assert.match(markup, /data-jar-name-initial="S"/);
  assert.match(markup, /data-jar-name-initial="Z"/);
  assert.match(markup, /data-jar-name-initial="K"/);
  assert.match(markup, /'s Savings/);
  assert.match(markup, /money-jar-total-value/);
  assert.match(markup, /money-jar-members/);
  assert.match(markup, /money-jar-illustration/);
  assert.match(markup, /class="money-jar-metal-lid"/);
  assert.match(markup, /aria-label="A smoked-glass savings jar filling with gold coins"/);
  assert.match(markup, /class="money-jar-vessel"/);
  assert.match(markup, /class="money-jar-vessel"/);
  assert.doesNotMatch(markup, /class="money-jar-cash-note"/);
  assert.match(markup, /class="money-jar-cap-slot"/);
  assert.match(markup, /class="money-jar-coin-stack"/);
  assert.match(markup, /class="money-jar-liquid-wave"/);
  assert.match(markup, /class="money-jar-glass-glint"/);
  assert.match(markup, /id="money-jar-water-gradient"/);
  assert.match(markup, /money-jar.css\?v=money-jar-smoked-glass-coin-bank-redesign-20261230-r3/);
  assert.equal((markup.match(/data-money-jar-digit/g) || []).length, 3);
  assert.match(markup, /money-jar-currency/);
  assert.match(markup, /money-jar-contribute-button/);
  assert.match(markup, /translateX\(-2%\)/);
  assert.match(markup, /\.money-jar-amount-shell\{[^}]*width:min\(100%,280px\)/);
  assert.match(markup, /column-gap:\s*1%/);
  assert.match(markup, /money-jar-digit:focus\s*\{[^}]*border:\s*1px solid[^}]*box-shadow:\s*none/);
  assert.match(markup, /body\.dashboard-page\[data-hso-theme\] \.money-jar-amount \.money-jar-digit:focus-visible\s*\{/);
  assert.match(markup, /outline:\s*0 !important/);
  assert.match(markup, /money-jar-member\s*\{[^}]*border:\s*0 !important[^}]*background:\s*transparent !important/);
  assert.match(markup, /grid-template-columns:\s*minmax\(0, 1fr\) minmax\(270px, 410px\) minmax\(0, 1fr\)/);
  assert.match(markup, /\.money-jar-contribute-button\{[^}]*justify-self:center/);
  assert.match(markup, /grid-template-columns:minmax\(0,.68fr\)/);
  assert.match(markup, /money-jar-overlay/);
  assert.doesNotMatch(markup, /Every contribution, accounted for|Contribution flow|Current jar balance|money-jar-sphere/);
  const script = fs.readFileSync(path.join(process.cwd(), 'assets', 'web', 'money-jar.js'), 'utf8');
  assert.match(script, /setJarFill/);
  assert.match(script, /renderJarNames/);
  assert.match(script, /data-money-jar-digit/);
  assert.ok(script.includes('324-height'));
  assert.ok(script.includes('jarAnimationTimer'));
  assert.ok(script.includes('clearTimeout(jarAnimationTimer)'));
  assert.ok(script.includes("prefers-reduced-motion: reduce"));
  const moneyJarStyles = fs.readFileSync(path.join(process.cwd(), 'assets', 'web', 'money-jar.css'), 'utf8');
  assert.match(moneyJarStyles, /@keyframes money-jar-idle/);
  assert.match(moneyJarStyles, /smoked-glass coin-bank redesign/);
  assert.match(moneyJarStyles, /money-jar-coins-hop/);
  assert.match(moneyJarStyles, /@keyframes money-jar-impact/);
  assert.match(moneyJarStyles, /@media \(prefers-reduced-motion: reduce\)/);
  assert.match(moneyJarStyles, /@media \(max-width: 760px\)/);
  assert.match(script, /function readAmount\(\).*join\(''\)/);
  assert.match(script, /Enter an amount/);
  assert.doesNotMatch(script, /Enter an amount from 1 to 999\./);
  assert.match(script, /loadDecoder/);
});


test('Money Jar QR generator is blocked from Jupiter Ed and grade features', async () => {
  await withServer(async ({ sessions, base }) => {
    const connection = await call(base, sessions.get(QR_GENERATOR), '/api/jupiter/connection');
    assert.equal(connection.status, 403);
    assert.equal(connection.body.error, 'FEATURE_NOT_AVAILABLE_FOR_QR_GENERATOR');
    const grades = await call(base, sessions.get(QR_GENERATOR), '/api/dashboard/grades');
    assert.equal(grades.status, 403);
  });
});

test('QR-only dashboard does not render Jupiter Ed account linking controls', () => {
  const markup = dashboardPage({
    discordId: QR_GENERATOR, globalName: 'Jar Helper', username: 'jarhelper',
    email: '', emailVerified: false, moneyJarQrGenerator: true,
  });
  const renderedUi = markup.replace(/<script\b[\s\S]*?<\/script>/gi, '');
  assert.doesNotMatch(renderedUi, /id="account-tab-connections"|id="account-panel-connections"|id="jupiter-connection-form"/);
});


test('Money Jar redesign stylesheet is available from the dashboard asset route', async () => {
  await withServer(async ({ base }) => {
    const response = await fetch(base + '/assets/web/money-jar.css');
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type') || '', /text\/css/);
    const css = await response.text();
    assert.match(css, /money-jar-liquid-surface/);
    assert.match(css, /money-jar-coins-hop/);
    assert.match(css, /money-jar-member-avatar/);
    assert.match(css, /column-gap:\s*1%/);
    assert.match(css, /money-jar-digit:focus\s*\{[^}]*border:\s*1px solid[^}]*box-shadow:\s*none/);
    assert.match(css, /money-jar-member\s*\{[^}]*border:\s*0 !important[^}]*background:\s*transparent !important/);
  });
});
