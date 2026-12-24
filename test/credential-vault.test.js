import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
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

test('Jupiter automation remains disabled until an approved adapter is supplied', async () => {
  const vault = new CredentialVault(KEY);
  const saved = {
    discordId: USER_A,
    jupiterCredentials: vault.encrypt(USER_A, { username: 'student', password: 'secret' }),
    jupiterConnectedAt: '2026-12-23T12:00:00.000Z',
  };
  const store = { getUser: (id) => id === USER_A ? saved : null };
  const service = new JupiterAutomationService({ store, vault });
  assert.deepEqual(service.status(USER_A), {
    connected: true,
    connectedAt: saved.jupiterConnectedAt,
    automationEnabled: false,
    automationReason: 'APPROVED_JUPITER_INTEGRATION_REQUIRED',
  });
  assert.deepEqual(await service.check(USER_A), { ok: false, status: 'integration_required' });
  vault.destroy();
});
