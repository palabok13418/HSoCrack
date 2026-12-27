import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createPasswordCredential,
  verifyPasswordCredential,
  generateTotpSecret,
  generateTotpCode,
  verifyTotpCode,
  makeRecoveryCodes,
  consumeRecoveryCode,
  securitySummary,
} from '../src/web/security-auth.js';

test('password credential verifies correctly and does not contain the raw password', async () => {
  const password = 'A-longer-test-password-2026!';
  const credential = await createPasswordCredential(password);
  assert.equal(credential.algorithm, 'scrypt');
  assert.notEqual(credential.hash, password);
  assert.notEqual(credential.salt, password);
  assert.equal(await verifyPasswordCredential(password, credential), true);
  assert.equal(await verifyPasswordCredential('wrong test password', credential), false);
  assert.equal(await verifyPasswordCredential(password, { ...credential, algorithm: 'unknown' }), false);
});

test('password policy rejects passwords shorter than twelve characters', () => {
  assert.throws(() => createPasswordCredential('short'), /PASSWORD_POLICY/);
});

test('TOTP codes expire and cannot be replayed in the same time step', () => {
  const secret = generateTotpSecret();
  const fixedTime = 1_800_000_000_000;
  const code = generateTotpCode(secret, fixedTime);
  assert.match(code, /^\d{6}$/);
  const acceptedStep = verifyTotpCode(secret, code, -1, fixedTime);
  assert.equal(acceptedStep, Math.floor(fixedTime / 30_000));
  assert.equal(verifyTotpCode(secret, code, acceptedStep, fixedTime), null);
  assert.equal(verifyTotpCode(secret, '00000', -1, fixedTime), null);
});

test('recovery codes are stored as hashes and can be consumed once', () => {
  const recovery = makeRecoveryCodes(10);
  assert.equal(recovery.codes.length, 10);
  assert.equal(recovery.hashes.length, 10);
  assert.ok(recovery.hashes.every((value) => /^[a-f0-9]{64}$/.test(value)));
  const remaining = consumeRecoveryCode(recovery.hashes, recovery.codes[0]);
  assert.equal(remaining.length, 9);
  assert.equal(consumeRecoveryCode(remaining, recovery.codes[0]), null);
});

test('security summary never returns password, authenticator, recovery, or passkey key material', () => {
  const summary = securitySummary({
    passwordCredential: { algorithm: 'scrypt', hash: 'secret-hash', createdAt: 123 },
    totp: { enabled: true, secret: 'secret-totp' },
    recoveryCodeHashes: ['secret-recovery'],
    passkeys: [{
      id: 'credential-id', name: 'Laptop', publicKey: 'secret-public-key',
      counter: 5, deviceType: 'multiDevice', backedUp: true, transports: ['internal'], createdAt: 456,
    }],
  });
  assert.equal(summary.passwordEnabled, true);
  assert.equal(summary.authenticatorEnabled, true);
  assert.equal(summary.passkeys.length, 1);
  assert.equal(summary.recoveryCodesRemaining, 1);
  const serialized = JSON.stringify(summary);
  for (const secret of ['secret-hash', 'secret-totp', 'secret-recovery', 'secret-public-key']) {
    assert.equal(serialized.includes(secret), false);
  }
});
