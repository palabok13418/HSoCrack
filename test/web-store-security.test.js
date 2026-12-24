import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { WebStore } from '../src/web/server.js';

const KEY = 'c'.repeat(64);
const MEMBER_ID = '78901234567890123';

test('encrypts the complete web account store and opens it only with the correct key', (context) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'hsocrack-encrypted-store-'));
  const filePath = path.join(directory, 'webapp.json');
  context.after(() => fs.rmSync(directory, { recursive: true, force: true }));

  const store = new WebStore(filePath, { encryptionKey: KEY });
  store.saveUser({
    discordId: MEMBER_ID,
    username: 'member-private-name',
    grades: [{ letter: 'A', percentage: '98%', className: 'Private Class Name' }],
  });
  const raw = fs.readFileSync(filePath, 'utf8');
  assert.match(raw, /hsocrack-encrypted-web-store-v1/);
  assert.doesNotMatch(raw, /member-private-name|Private Class Name|98%/);

  const reopened = new WebStore(filePath, { encryptionKey: KEY });
  assert.equal(reopened.getUser(MEMBER_ID).username, 'member-private-name');
  assert.equal(reopened.getUser(MEMBER_ID).grades[0].className, 'Private Class Name');
  assert.throws(() => new WebStore(filePath), /Could not read the private web account store/);
  assert.throws(() => new WebStore(filePath, { encryptionKey: 'd'.repeat(64) }), /Could not read the private web account store/);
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
  const migrated = new WebStore(filePath, { encryptionKey: KEY });
  const raw = fs.readFileSync(filePath, 'utf8');
  assert.match(raw, /hsocrack-encrypted-web-store-v1/);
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
