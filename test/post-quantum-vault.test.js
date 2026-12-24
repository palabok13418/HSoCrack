import test from 'node:test';
import assert from 'node:assert/strict';
import { PostQuantumVault } from '../src/web/post-quantum-vault.js';

const SEED_A = 'a'.repeat(128);
const SEED_B = 'b'.repeat(128);

test('uses ML-KEM-768 to protect AES-256-GCM authenticated payloads', () => {
  const vault = new PostQuantumVault(SEED_A);
  const plaintext = Buffer.from('HSoCrack private account database payload', 'utf8');
  const envelope = vault.seal(plaintext);
  assert.equal(envelope.format, 'hsocrack-post-quantum-web-store-v2');
  assert.equal(envelope.algorithm, 'ML-KEM-768+HKDF-SHA512+AES-256-GCM');
  assert.equal(Buffer.from(envelope.kemCiphertext, 'base64').length, 1088);
  assert.deepEqual(vault.open(envelope), plaintext);
  assert.ok(['node-native-openssl-ml-kem-768', 'noble-js-compatibility'].includes(vault.backend));
  vault.destroy();
});

test('rejects ciphertext modified after encryption', () => {
  const vault = new PostQuantumVault(SEED_A);
  const envelope = vault.seal(Buffer.from('private member records'));
  const ciphertext = Buffer.from(envelope.ciphertext, 'base64');
  ciphertext[0] ^= 1;
  envelope.ciphertext = ciphertext.toString('base64');
  assert.throws(() => vault.open(envelope), /POST_QUANTUM_WEB_STORE_CANNOT_BE_DECRYPTED/);
  vault.destroy();
});

test('rejects a different private seed and malformed KEM ciphertext', () => {
  const writer = new PostQuantumVault(SEED_A);
  const reader = new PostQuantumVault(SEED_B);
  const envelope = writer.seal(Buffer.from('private member records'));
  assert.throws(() => reader.open(envelope), /POST_QUANTUM_WEB_STORE_CANNOT_BE_DECRYPTED/);
  const malformed = { ...envelope, kemCiphertext: Buffer.from([1, 2, 3]).toString('base64') };
  assert.throws(() => writer.open(malformed), /POST_QUANTUM_WEB_STORE_CANNOT_BE_DECRYPTED/);
  writer.destroy();
  reader.destroy();
});
