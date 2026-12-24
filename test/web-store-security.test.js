import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { WebStore } from '../src/web/server.js';

const KEY = 'c'.repeat(64);
const PQ_SEED = 'e'.repeat(128);
const MEMBER_ID = '78901234567890123';

test('encrypts the complete web account store and opens it only with the correct key', (context) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'hsocrack-encrypted-store-'));
  const filePath = path.join(directory, 'webapp.json');
  context.after(() => fs.rmSync(directory, { recursive: true, force: true }));

  const store = new WebStore(filePath, { encryptionKey: KEY, postQuantumSeed: PQ_SEED });
  store.saveUser({
    discordId: MEMBER_ID,
    username: 'member-private-name',
    grades: [{ letter: 'A', percentage: '98%', className: 'Private Class Name' }],
  });
  const raw = fs.readFileSync(filePath, 'utf8');
  assert.match(raw, /hsocrack-post-quantum-web-store-v2/);
  assert.ok(raw.includes('"algorithm":"ML-KEM-768+HKDF-SHA512+AES-256-GCM"'));
  assert.doesNotMatch(raw, /member-private-name|Private Class Name|98%/);

  const reopened = new WebStore(filePath, { encryptionKey: KEY, postQuantumSeed: PQ_SEED });
  assert.equal(reopened.getUser(MEMBER_ID).username, 'member-private-name');
  assert.equal(reopened.getUser(MEMBER_ID).grades[0].className, 'Private Class Name');
  assert.throws(() => new WebStore(filePath), /Could not read the private web account store/);
  assert.throws(() => new WebStore(filePath, { encryptionKey: KEY, postQuantumSeed: 'f'.repeat(128) }), /Could not read the private web account store/);
  store.destroy();
  reopened.destroy();
});

test('automatically migrates an existing plaintext web account store when an encryption key is configured', (context) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'hsocrack-store-migration-'));
  const filePath = path.join(directory, 'webapp.json');
  context.after(() => fs.rmSync(directory, { recursive: true, force: true }));

  fs.writeFileSync(filePath, JSON.stringify({
    version: 1,
    users: {
      [MEMBER_ID]: {
        discordId: MEMBER_ID,
        username: 'existing-member',
        grades: [{ letter: 'B', percentage: '87%', className: 'Existing Class' }],
      },
    },
    sessions: {},
  }));
  const migrated = new WebStore(filePath, { encryptionKey: KEY, postQuantumSeed: PQ_SEED });
  const raw = fs.readFileSync(filePath, 'utf8');
  assert.match(raw, /hsocrack-post-quantum-web-store-v2/);
  assert.doesNotMatch(raw, /existing-member|Existing Class/);
  assert.equal(migrated.getUser(MEMBER_ID).grades[0].className, 'Existing Class');
  migrated.destroy();
});

test('expires idle sessions while preserving active sessions until their absolute expiry', () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'hsocrack-session-expiry-'));
  const filePath = path.join(directory, 'webapp.json');
  try {
    const store = new WebStore(filePath);
    store.saveUser({ discordId: MEMBER_ID, username: 'member' });
    const now = 1_800_000_000_000;
    store.createSession('active-token', MEMBER_ID, now);
    assert.equal(store.getUserForSession('active-token', now + 11 * 60 * 60 * 1000).username, 'member');
    assert.equal(store.getUserForSession('active-token', now + 24 * 60 * 60 * 1000), null);
    store.createSession('idle-token', MEMBER_ID, now);
    assert.equal(store.getUserForSession('idle-token', now + 13 * 60 * 60 * 1000), null);
    store.createSession('absolute-token', MEMBER_ID, now);
    assert.equal(store.getUserForSession('absolute-token', now + 15 * 24 * 60 * 60 * 1000), null);
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});


test('upgrades an existing AES-encrypted store to ML-KEM-768 when the PQ seed is added', (context) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'hsocrack-pq-migration-'));
  const filePath = path.join(directory, 'webapp.json');
  context.after(() => fs.rmSync(directory, { recursive: true, force: true }));

  const legacy = new WebStore(filePath, { encryptionKey: KEY });
  legacy.saveUser({
    discordId: MEMBER_ID,
    username: 'legacy-aes-member',
    grades: [{ letter: 'A', percentage: '99%', className: 'Legacy Protected Class' }],
  });
  assert.match(fs.readFileSync(filePath, 'utf8'), /hsocrack-encrypted-web-store-v1/);
  legacy.destroy();

  const upgraded = new WebStore(filePath, { encryptionKey: KEY, postQuantumSeed: PQ_SEED });
  const raw = fs.readFileSync(filePath, 'utf8');
  assert.match(raw, /hsocrack-post-quantum-web-store-v2/);
  assert.doesNotMatch(raw, /legacy-aes-member|Legacy Protected Class/);
  assert.equal(upgraded.getUser(MEMBER_ID).grades[0].className, 'Legacy Protected Class');
  upgraded.destroy();
});

test('post-quantum database ciphertext detects tampering and wrong KEM keys', (context) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'hsocrack-pq-tamper-'));
  const filePath = path.join(directory, 'webapp.json');
  context.after(() => fs.rmSync(directory, { recursive: true, force: true }));

  const store = new WebStore(filePath, { postQuantumSeed: PQ_SEED });
  store.saveUser({ discordId: MEMBER_ID, username: 'pq-member' });
  store.destroy();

  const envelope = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  const altered = Buffer.from(envelope.kemCiphertext, 'base64');
  altered[0] ^= 1;
  envelope.kemCiphertext = altered.toString('base64');
  fs.writeFileSync(filePath, JSON.stringify(envelope));
  assert.throws(
    () => new WebStore(filePath, { postQuantumSeed: PQ_SEED }),
    /Could not read the private web account store/,
  );
});


test('limits each Discord account to eight active web sessions and revokes them together', (context) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'hsocrack-session-cap-'));
  const filePath = path.join(directory, 'webapp.json');
  context.after(() => fs.rmSync(directory, { recursive: true, force: true }));

  const store = new WebStore(filePath);
  store.saveUser({ discordId: MEMBER_ID, username: 'member' });
  const now = Date.now();
  const tokens = [];
  for (let index = 0; index < 9; index += 1) {
    const token = 'bounded-session-' + index;
    tokens.push(token);
    store.createSession(token, MEMBER_ID, now + index);
  }

  assert.equal(store.getUserForSession(tokens[0]), null, 'the least-recent session is evicted first');
  for (const token of tokens.slice(1)) {
    assert.equal(store.getUserForSession(token)?.discordId, MEMBER_ID);
  }

  const otherId = '89012345678901234';
  store.saveUser({ discordId: otherId, username: 'other-member' });
  store.createSession('other-account-token', otherId, now);
  assert.equal(store.revokeSessions(MEMBER_ID), 8);
  for (const token of tokens) assert.equal(store.getUserForSession(token), null);
  assert.equal(store.getUserForSession('other-account-token')?.discordId, otherId);
  store.destroy();
});
