import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createWebServer, WebStore } from '../src/web/server.js';
import {
  CredentialVault,
  JupiterAutomationService,
  withEphemeralBrowserProfile,
} from '../src/web/credential-vault.js';

const KEY = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
const USER_A = '23456789012345678';
const USER_B = '34567890123456789';

test('Jupiter credentials are authenticated-encrypted and account-bound', () => {
  const vault = new CredentialVault(KEY);
  const envelope = vault.encrypt(USER_A, {
    username: 'student@example.test',
    password: 'private-jupiter-password',
  });
  assert.equal(envelope.algorithm, 'aes-256-gcm');
  assert.equal(JSON.stringify(envelope).includes('private-jupiter-password'), false);
  assert.deepEqual(vault.decrypt(USER_A, envelope), {
    username: 'student@example.test',
    password: 'private-jupiter-password',
    school: '',
    city: '',
    state: '',
  });
  assert.throws(() => vault.decrypt(USER_B, envelope), /CANNOT_BE_DECRYPTED/);
  const tampered = { ...envelope, ciphertext: Buffer.from('tampered').toString('base64') };
  assert.throws(() => vault.decrypt(USER_A, tampered), /CANNOT_BE_DECRYPTED/);
  vault.destroy();
});

test('credential vault rejects missing or incorrectly sized encryption keys', () => {
  assert.throws(() => new CredentialVault(''), /32 random bytes/);
  assert.throws(() => new CredentialVault('too-short'), /32 random bytes/);
});

test('disposable browser workspace is private and removed after success', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'hsocrack-jupiter-test-'));
  let observedPath = '';
  try {
    const result = await withEphemeralBrowserProfile({
      root,
      run: async ({ profileDir }) => {
        observedPath = profileDir;
        assert.equal(fs.statSync(profileDir).mode & 0o777, 0o700);
        fs.writeFileSync(path.join(profileDir, 'session.json'), 'temporary');
        return 'ok';
      },
    });
    assert.equal(result, 'ok');
    assert.equal(fs.existsSync(observedPath), false);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('disposable browser workspace is removed when an adapter fails', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'hsocrack-jupiter-failure-'));
  let observedPath = '';
  try {
    await assert.rejects(withEphemeralBrowserProfile({
      root,
      run: async ({ profileDir }) => {
        observedPath = profileDir;
        throw new Error('adapter failed');
      },
    }), /adapter failed/);
    assert.equal(fs.existsSync(observedPath), false);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('disposable browser workspace is removed when its adapter exceeds the hard timeout', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'hsocrack-jupiter-timeout-'));
  let observedPath = '';
  try {
    await assert.rejects(withEphemeralBrowserProfile({
      root,
      timeoutMs: 1_000,
      run: async ({ profileDir }) => {
        observedPath = profileDir;
        return new Promise(() => {});
      },
    }), /JUPITER_JOB_TIMEOUT/);
    assert.equal(fs.existsSync(observedPath), false);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('Jupiter automation requires encrypted school details before a check', async () => {
  const vault = new CredentialVault(KEY);
  const saved = {
    discordId: USER_A,
    jupiterCredentials: vault.encrypt(USER_A, { username: 'student', password: 'secret' }),
    jupiterConnectedAt: '2026-12-23T12:00:00.000Z',
  };
  const store = { getUser: (id) => id === USER_A ? saved : null };
  const service = new JupiterAutomationService({ store, vault });
  assert.deepEqual(await service.status(USER_A), {
    connected: true,
    connectedAt: saved.jupiterConnectedAt,
    credentialsReady: false,
    automationEnabled: false,
    automationReason: 'JUPITER_SCHOOL_DETAILS_REQUIRED',
    lastCheckedAt: null,
    lastCheckStatus: null,
  });
  assert.deepEqual(await service.check(USER_A), { ok: false, status: 'needs_school_details' });
  vault.destroy();
});

test('Jupiter credential API encrypts per member, rejects cross-origin writes, and deletes on disconnect', async (context) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'hsocrack-jupiter-api-'));
  const store = new WebStore(path.join(directory, 'webapp.json'));
  const tokenA = 'jupiter-member-a-session';
  const tokenB = 'jupiter-member-b-session';
  store.saveUser({ discordId: USER_A, username: 'member-a' });
  store.saveUser({ discordId: USER_B, username: 'member-b' });
  store.createSession(tokenA, USER_A);
  store.createSession(tokenB, USER_B);
  const server = createWebServer({
    env: { WEB_CREDENTIAL_ENCRYPTION_KEY: KEY },
    store,
    logger: { info() {}, warn() {} },
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const baseUrl = 'http://127.0.0.1:' + server.address().port;
  context.after(() => {
    server.close();
    fs.rmSync(directory, { recursive: true, force: true });
  });

  const headersA = {
    Cookie: '__Host-hso_session=' + tokenA,
    Origin: baseUrl,
    'content-type': 'application/json',
  };
  const headersB = { Cookie: '__Host-hso_session=' + tokenB };
  const unauthorized = await fetch(baseUrl + '/api/jupiter/connection');
  assert.equal(unauthorized.status, 401);

  const initial = await fetch(baseUrl + '/api/jupiter/connection', { headers: headersA });
  assert.equal(initial.status, 200);
  assert.equal((await initial.json()).connected, false);

  const crossOrigin = await fetch(baseUrl + '/api/jupiter/connection', {
    method: 'PUT',
    headers: { ...headersA, Origin: 'https://attacker.example' },
    body: JSON.stringify({ username: 'student', password: 'private-password' }),
  });
  assert.equal(crossOrigin.status, 403);

  const saved = await fetch(baseUrl + '/api/jupiter/connection', {
    method: 'PUT',
    headers: headersA,
    body: JSON.stringify({ username: 'student@example.test', password: 'private-password' }),
  });
  assert.equal(saved.status, 200);
  assert.equal((await saved.json()).connected, true);
  assert.equal(fs.statSync(directory).mode & 0o777, 0o700);
  assert.equal(fs.statSync(path.join(directory, 'webapp.json')).mode & 0o777, 0o600);
  const persisted = JSON.stringify(store.getUser(USER_A));
  assert.equal(persisted.includes('private-password'), false);
  assert.equal(persisted.includes('student@example.test'), false);

  const memberA = await fetch(baseUrl + '/api/jupiter/connection', { headers: headersA });
  const memberAStatus = await memberA.json();
  assert.equal(memberAStatus.connected, true);
  assert.equal(memberAStatus.credentialsReady, false);
  assert.equal(memberAStatus.automationEnabled, false);
  const checkNeedsSchool = await fetch(baseUrl + '/api/jupiter/check', {
    method: 'POST',
    headers: { Cookie: '__Host-hso_session=' + tokenA, Origin: baseUrl },
  });
  assert.equal(checkNeedsSchool.status, 409);
  assert.equal((await checkNeedsSchool.json()).error, 'needs_school_details');
  assert.equal(JSON.stringify(memberAStatus).includes('password'), false);
  assert.equal(JSON.stringify(memberAStatus).includes('student@example.test'), false);

  const memberB = await fetch(baseUrl + '/api/jupiter/connection', { headers: headersB });
  assert.equal((await memberB.json()).connected, false);

  const deleted = await fetch(baseUrl + '/api/jupiter/connection', {
    method: 'DELETE',
    headers: { Cookie: '__Host-hso_session=' + tokenA, Origin: baseUrl },
  });
  assert.equal(deleted.status, 200);
  assert.equal((await deleted.json()).deleted, true);
  assert.equal(store.getUser(USER_A).jupiterCredentials, null);
});
