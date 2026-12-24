import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const ALGORITHM = 'aes-256-gcm';
const VERSION = 1;

function decodeKey(value) {
  const raw = String(value || '').trim();
  if (/^[a-f0-9]{64}$/i.test(raw)) return Buffer.from(raw, 'hex');
  const decoded = Buffer.from(raw, 'base64');
  if (decoded.length === 32 && decoded.toString('base64').replace(/=+$/, '') === raw.replace(/=+$/, '')) {
    return decoded;
  }
  throw new Error('WEB_CREDENTIAL_ENCRYPTION_KEY must be 32 random bytes encoded as 64 hex characters or base64.');
}

function accountAad(discordId) {
  const id = String(discordId || '');
  if (!/^\\d{15,25}$/.test(id)) throw new Error('A valid Discord account ID is required.');
  return Buffer.from('hsocrack:jupiter-credentials:v1:' + id, 'utf8');
}

export class CredentialVault {
  constructor(key) {
    this.key = Buffer.from(decodeKey(key));
  }

  encrypt(discordId, credentials) {
    const aad = accountAad(discordId);
    const username = String(credentials?.username || '').trim();
    const password = String(credentials?.password || '');
    if (!username || username.length > 128 || !password || password.length > 512) {
      throw new Error('JUPITER_CREDENTIALS_INVALID');
    }
    const iv = randomBytes(12);
    const cipher = createCipheriv(ALGORITHM, this.key, iv);
    cipher.setAAD(aad);
    const ciphertext = Buffer.concat([
      cipher.update(JSON.stringify({ username, password }), 'utf8'),
      cipher.final(),
    ]);
    return Object.freeze({
      version: VERSION,
      algorithm: ALGORITHM,
      iv: iv.toString('base64'),
      tag: cipher.getAuthTag().toString('base64'),
      ciphertext: ciphertext.toString('base64'),
      updatedAt: new Date().toISOString(),
    });
  }

  decrypt(discordId, envelope) {
    if (!envelope || envelope.version !== VERSION || envelope.algorithm !== ALGORITHM) {
      throw new Error('JUPITER_CREDENTIALS_INVALID');
    }
    try {
      const decipher = createDecipheriv(ALGORITHM, this.key, Buffer.from(envelope.iv, 'base64'));
      decipher.setAAD(accountAad(discordId));
      decipher.setAuthTag(Buffer.from(envelope.tag, 'base64'));
      const plaintext = Buffer.concat([
        decipher.update(Buffer.from(envelope.ciphertext, 'base64')),
        decipher.final(),
      ]).toString('utf8');
      const credentials = JSON.parse(plaintext);
      if (!credentials || typeof credentials.username !== 'string' || typeof credentials.password !== 'string') {
        throw new Error('Invalid credential payload.');
      }
      return credentials;
    } catch {
      throw new Error('JUPITER_CREDENTIALS_CANNOT_BE_DECRYPTED');
    }
  }

  destroy() {
    this.key.fill(0);
  }
}

/**
 * Runs an approved provider adapter inside a disposable, private workspace.
 * The adapter must launch its own isolated browser context and honour AbortSignal.
 * This module deliberately does not scrape Jupiter or implement an undocumented API.
 */
export async function withEphemeralBrowserProfile({
  run,
  root = os.tmpdir(),
  timeoutMs = 90_000,
} = {}) {
  if (typeof run !== 'function') throw new TypeError('A browser adapter callback is required.');
  if (!Number.isInteger(timeoutMs) || timeoutMs < 1_000 || timeoutMs > 5 * 60_000) {
    throw new RangeError('Browser job timeout must be between 1 second and 5 minutes.');
  }

  const profileDir = await fs.mkdtemp(path.join(root, 'hsocrack-jupiter-'));
  await fs.chmod(profileDir, 0o700);
  const controller = new AbortController();
  let timer;
  const timeout = new Promise((resolve, reject) => {
    timer = setTimeout(() => {
      const error = new Error('JUPITER_JOB_TIMEOUT');
      controller.abort(error);
      reject(error);
    }, timeoutMs);
  });

  try {
    return await Promise.race([
      Promise.resolve().then(() => run({ profileDir, signal: controller.signal })),
      timeout,
    ]);
  } finally {
    clearTimeout(timer);
    if (!controller.signal.aborted) controller.abort(new Error('JUPITER_JOB_FINISHED'));
    await fs.rm(profileDir, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
  }
}

export class JupiterAutomationService {
  constructor({ store, vault, adapter = null, timeoutMs = 90_000 } = {}) {
    this.store = store;
    this.vault = vault;
    this.adapter = adapter;
    this.timeoutMs = timeoutMs;
  }

  status(discordId) {
    const user = this.store?.getUser(String(discordId));
    return {
      connected: Boolean(user?.jupiterCredentials),
      connectedAt: user?.jupiterConnectedAt || null,
      automationEnabled: false,
      automationReason: 'APPROVED_JUPITER_INTEGRATION_REQUIRED',
    };
  }

  async check(discordId) {
    if (typeof this.adapter !== 'function') {
      return { ok: false, status: 'integration_required' };
    }
    const user = this.store?.getUser(String(discordId));
    if (!user?.jupiterCredentials || !this.vault) {
      return { ok: false, status: 'not_connected' };
    }
    const credentials = this.vault.decrypt(String(discordId), user.jupiterCredentials);
    try {
      return await withEphemeralBrowserProfile({
        timeoutMs: this.timeoutMs,
        run: ({ profileDir, signal }) => this.adapter({
          credentials,
          profileDir,
          signal,
          discordId: String(discordId),
        }),
      });
    } finally {
      credentials.password = '';
      credentials.username = '';
    }
  }
}
