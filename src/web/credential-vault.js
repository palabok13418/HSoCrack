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
  if (!/^\d{15,25}$/.test(id)) throw new Error('A valid Discord account ID is required.');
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
    const school = String(credentials?.school || '').trim();
    const city = String(credentials?.city || '').trim();
    const state = String(credentials?.state || '').trim().toLowerCase();
    if (!username || username.length > 128 || !password || password.length > 512 ||
        school.length > 128 || city.length > 80 || state.length > 20) {
      throw new Error('JUPITER_CREDENTIALS_INVALID');
    }
    const iv = randomBytes(12);
    const cipher = createCipheriv(ALGORITHM, this.key, iv);
    cipher.setAAD(aad);
    const ciphertext = Buffer.concat([
      cipher.update(JSON.stringify({ username, password, school, city, state }), 'utf8'),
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
      return {
        username: credentials.username,
        password: credentials.password,
        school: typeof credentials.school === 'string' ? credentials.school : '',
        city: typeof credentials.city === 'string' ? credentials.city : '',
        state: typeof credentials.state === 'string' ? credentials.state : '',
      };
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
  let timeoutHandle;
  let cleanupHandle;
  let operation;
  const timeout = new Promise((resolve, reject) => {
    timeoutHandle = setTimeout(() => {
      const error = new Error('JUPITER_JOB_TIMEOUT');
      controller.abort(error);
      reject(error);
    }, timeoutMs);
  });

  try {
    operation = Promise.resolve().then(() => run({ profileDir, signal: controller.signal }));
    return await Promise.race([operation, timeout]);
  } finally {
    clearTimeout(timeoutHandle);
    if (!controller.signal.aborted) controller.abort(new Error('JUPITER_JOB_FINISHED'));
    if (operation) {
      await Promise.race([
        operation.then(() => undefined, () => undefined),
        new Promise((resolve) => { cleanupHandle = setTimeout(resolve, 3_000); }),
      ]);
    }
    clearTimeout(cleanupHandle);
    await fs.rm(profileDir, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
  }
}

export class JupiterAutomationService {
  constructor({ store, vault, adapter = null, timeoutMs = 90_000 } = {}) {
    this.store = store;
    this.vault = vault;
    this.adapter = adapter;
    this.timeoutMs = timeoutMs;
    this.activeCheck = false;
  }

  async status(discordId) {
    const user = await this.store?.getUser(String(discordId));
    let credentialsReady = false;
    if (user?.jupiterCredentials && this.vault) {
      try {
        const credentials = this.vault.decrypt(String(discordId), user.jupiterCredentials);
        credentialsReady = Boolean(credentials.school && credentials.city && credentials.state);
        credentials.password = '';
        credentials.username = '';
        credentials.school = '';
        credentials.city = '';
        credentials.state = '';
      } catch {}
    }
    return {
      connected: Boolean(user?.jupiterCredentials),
      connectedAt: user?.jupiterConnectedAt || null,
      credentialsReady,
      automationEnabled: Boolean(this.adapter && credentialsReady),
      automationReason: !user?.jupiterCredentials
        ? 'JUPITER_NOT_CONNECTED'
        : !credentialsReady
          ? 'JUPITER_SCHOOL_DETAILS_REQUIRED'
          : !this.adapter
            ? 'PRIVATE_BROWSER_UNAVAILABLE'
            : 'READY',
      lastCheckedAt: user?.jupiterLastCheckedAt || null,
      lastCheckStatus: user?.jupiterLastCheckStatus || null,
    };
  }

  async check(discordId) {
    const id = String(discordId);
    if (this.activeCheck) return { ok: false, status: 'busy' };
    const user = await this.store?.getUser(id);
    if (!user?.jupiterCredentials || !this.vault) return { ok: false, status: 'not_connected' };

    let credentials;
    try {
      credentials = this.vault.decrypt(id, user.jupiterCredentials);
    } catch {
      return { ok: false, status: 'credentials_unavailable' };
    }
    if (!credentials.school || !credentials.city || !credentials.state) {
      credentials.password = '';
      credentials.username = '';
      return { ok: false, status: 'needs_school_details' };
    }
    if (typeof this.adapter !== 'function') {
      credentials.password = '';
      credentials.username = '';
      credentials.school = '';
      credentials.city = '';
      credentials.state = '';
      return { ok: false, status: 'browser_unavailable' };
    }

    this.activeCheck = true;
    const checkedAt = new Date().toISOString();
    try {
      const result = await withEphemeralBrowserProfile({
        timeoutMs: this.timeoutMs,
        run: ({ profileDir, signal }) => this.adapter({
          credentials,
          profileDir,
          signal,
          discordId: id,
        }),
      });
      if (!result || result.status !== 'success' || !Array.isArray(result.grades)) {
        const status = String(result?.status || 'no_grades_found');
        await this.store.saveUser({ discordId: id, jupiterLastCheckedAt: checkedAt, jupiterLastCheckStatus: status });
        return { ok: false, status };
      }

      const letterPattern = /^(A\+?|A-|B\+?|B-|C\+?|C-|D\+?|D-|F|P|I|W)$/;
      let letterGradesEstimated = false;
      const grades = result.grades.slice(0, 4).map((entry) => {
        const className = String(entry?.className || '').trim().replace(/\s+/g, ' ').slice(0, 80);
        const rawPercentage = String(entry?.percentage ?? '').replace(/%/g, '').trim();
        const percentageNumber = Number(rawPercentage);
        const explicitLetter = String(entry?.letter || '').trim().toUpperCase();
        if (!className || !Number.isFinite(percentageNumber) || percentageNumber < 0 || percentageNumber > 100) {
          return null;
        }
        const letter = letterPattern.test(explicitLetter)
          ? explicitLetter
          : percentageNumber >= 90 ? 'A'
            : percentageNumber >= 80 ? 'B'
              : percentageNumber >= 70 ? 'C'
                : percentageNumber >= 60 ? 'D' : 'F';
        if (!letterPattern.test(explicitLetter)) letterGradesEstimated = true;
        return { letter, percentage: percentageNumber + '%', className };
      }).filter(Boolean);

      if (grades.length !== 4) {
        await this.store.saveUser({ discordId: id, jupiterLastCheckedAt: checkedAt, jupiterLastCheckStatus: 'insufficient_courses' });
        return { ok: false, status: 'insufficient_courses', found: grades.length };
      }

      await this.store.saveUser({
        discordId: id,
        grades,
        gradesUpdatedAt: checkedAt,
        jupiterLastCheckedAt: checkedAt,
        jupiterLastCheckStatus: 'success',
      });
      return { ok: true, status: 'success', checkedAt, grades, letterGradesEstimated };
    } catch (error) {
      const status = error?.message === 'JUPITER_JOB_TIMEOUT' ? 'timeout'
        : error?.message === 'JUPITER_BROWSER_RUNTIME_UNAVAILABLE' ? 'browser_unavailable' : 'browser_error';
      await this.store.saveUser({ discordId: id, jupiterLastCheckedAt: checkedAt, jupiterLastCheckStatus: status });
      return { ok: false, status };
    } finally {
      if (credentials) {
        credentials.password = '';
        credentials.username = '';
        credentials.school = '';
        credentials.city = '';
        credentials.state = '';
        credentials.school = '';
        credentials.city = '';
        credentials.state = '';
      }
      this.activeCheck = false;
    }
  }
}
