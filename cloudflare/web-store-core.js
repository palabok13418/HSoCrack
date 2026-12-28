import { createHash } from 'node:crypto';
import { PostQuantumVault } from '../src/web/post-quantum-vault.js';

const SESSION_TTL_MS = 14 * 24 * 60 * 60 * 1000;
const SESSION_IDLE_TTL_MS = 12 * 60 * 60 * 1000;
const SESSION_TOUCH_INTERVAL_MS = 5 * 60 * 1000;
const MAX_WEB_SESSIONS_PER_ACCOUNT = 8;

function digest(value) {
  return createHash('sha256').update(String(value)).digest('hex');
}

function parseUserPayload(vault, encryptedPayload, discordId) {
  let user;
  try {
    user = JSON.parse(vault.open(JSON.parse(encryptedPayload)).toString('utf8'));
  } catch {
    throw new Error('CLOUDFLARE_WEB_USER_DECRYPTION_FAILED');
  }
  if (!user || typeof user !== 'object' || Array.isArray(user) || String(user.discordId) !== String(discordId)) {
    throw new Error('CLOUDFLARE_WEB_USER_PAYLOAD_INVALID');
  }
  return user;
}

/**
 * Durable Object-backed private account store. It preserves the existing
 * ML-KEM-768 hybrid-encryption envelope and never stores raw session tokens
 * or raw IP/device identifiers.
 */
export class HSoCrackWebStoreCore {
  constructor(ctx, env) {
    if (!ctx?.storage?.sql) throw new TypeError('SQLite-backed Durable Object storage is required.');
    this.ctx = ctx;
    this.sql = ctx.storage.sql;
    const initialize = async () => {
      this.sql.exec(`
        CREATE TABLE IF NOT EXISTS hs_web_users (
          discord_id TEXT PRIMARY KEY,
          encrypted_payload TEXT NOT NULL,
          revision INTEGER NOT NULL DEFAULT 1,
          updated_at_ms INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS hs_web_sessions (
          token_hash TEXT PRIMARY KEY,
          discord_id TEXT NOT NULL,
          created_at_ms INTEGER NOT NULL,
          last_seen_at_ms INTEGER NOT NULL,
          expires_at_ms INTEGER NOT NULL
        );
        CREATE INDEX IF NOT EXISTS hs_web_sessions_account_last_seen
          ON hs_web_sessions(discord_id, last_seen_at_ms, created_at_ms);
        CREATE TABLE IF NOT EXISTS hs_web_access_bans (
          ban_type TEXT NOT NULL CHECK (ban_type IN ('ip', 'device')),
          value_hash TEXT NOT NULL,
          discord_id TEXT NOT NULL DEFAULT '',
          reason TEXT NOT NULL DEFAULT 'access_not_granted',
          created_at_ms INTEGER NOT NULL,
          PRIMARY KEY (ban_type, value_hash)
        );
      `);
      this.vault = new PostQuantumVault(env?.WEB_POST_QUANTUM_ENCRYPTION_SEED);
    };
    this.ready = typeof ctx.blockConcurrencyWhile === 'function'
      ? ctx.blockConcurrencyWhile(initialize)
      : initialize();
  }

  async getUser(discordId) {
    await this.ready;
    return this.readUser(String(discordId));
  }

  readUser(discordId) {
    const row = this.sql.exec(
      'SELECT encrypted_payload FROM hs_web_users WHERE discord_id = ? LIMIT 1',
      discordId,
    ).toArray()[0];
    return row ? parseUserPayload(this.vault, row.encrypted_payload, discordId) : null;
  }

  async saveUser(user) {
    await this.ready;
    const id = String(user?.discordId || '');
    if (!/^\d{15,25}$/.test(id)) throw new Error('A valid Discord account ID is required.');

    for (let attempt = 0; attempt < 8; attempt += 1) {
      const row = this.sql.exec(
        'SELECT encrypted_payload, revision FROM hs_web_users WHERE discord_id = ? LIMIT 1',
        id,
      ).toArray()[0];
      const existing = row ? parseUserPayload(this.vault, row.encrypted_payload, id) : null;
      const merged = { ...existing, ...user, discordId: id };
      const encryptedPayload = JSON.stringify(this.vault.seal(Buffer.from(JSON.stringify(merged), 'utf8')));
      const now = Date.now();

      const result = row
        ? this.sql.exec(
          `UPDATE hs_web_users
           SET encrypted_payload = ?, revision = revision + 1, updated_at_ms = ?
           WHERE discord_id = ? AND revision = ?`,
          encryptedPayload, now, id, Number(row.revision),
        )
        : this.sql.exec(
          `INSERT OR IGNORE INTO hs_web_users (discord_id, encrypted_payload, revision, updated_at_ms)
           VALUES (?, ?, 1, ?)`,
          id, encryptedPayload, now,
        );

      if (result.rowsWritten > 0) return merged;
    }
    throw new Error('CLOUDFLARE_WEB_USER_UPDATE_CONFLICT');
  }

  async createSession(rawToken, discordId, now = Date.now()) {
    await this.ready;
    const id = String(discordId);
    const tokenHash = digest(rawToken);
    this.sql.exec(
      'DELETE FROM hs_web_sessions WHERE expires_at_ms <= ? OR last_seen_at_ms < ?',
      now, now - SESSION_IDLE_TTL_MS,
    );
    const existing = this.sql.exec(
      `SELECT token_hash FROM hs_web_sessions
       WHERE discord_id = ? ORDER BY last_seen_at_ms ASC, created_at_ms ASC`,
      id,
    ).toArray();
    while (existing.length >= MAX_WEB_SESSIONS_PER_ACCOUNT) {
      const oldest = existing.shift();
      this.sql.exec('DELETE FROM hs_web_sessions WHERE token_hash = ?', oldest.token_hash);
    }
    this.sql.exec(
      `INSERT OR REPLACE INTO hs_web_sessions
       (token_hash, discord_id, created_at_ms, last_seen_at_ms, expires_at_ms)
       VALUES (?, ?, ?, ?, ?)`,
      tokenHash, id, now, now, now + SESSION_TTL_MS,
    );
  }

  async getUserForSession(rawToken, now = Date.now()) {
    await this.ready;
    if (!rawToken) return null;
    const tokenHash = digest(rawToken);
    const session = this.sql.exec(
      `SELECT discord_id, created_at_ms, last_seen_at_ms, expires_at_ms
       FROM hs_web_sessions WHERE token_hash = ? LIMIT 1`,
      tokenHash,
    ).toArray()[0];
    if (!session) return null;
    const lastSeenAt = Number(session.last_seen_at_ms ?? session.created_at_ms ?? 0);
    if (Number(session.expires_at_ms) <= now || now - lastSeenAt > SESSION_IDLE_TTL_MS) {
      this.sql.exec('DELETE FROM hs_web_sessions WHERE token_hash = ?', tokenHash);
      return null;
    }
    if (now - lastSeenAt >= SESSION_TOUCH_INTERVAL_MS) {
      this.sql.exec(
        'UPDATE hs_web_sessions SET last_seen_at_ms = ? WHERE token_hash = ? AND last_seen_at_ms = ?',
        now, tokenHash, Number(session.last_seen_at_ms),
      );
    }
    return this.readUser(String(session.discord_id));
  }

  async deleteSession(rawToken) {
    await this.ready;
    if (!rawToken) return;
    this.sql.exec('DELETE FROM hs_web_sessions WHERE token_hash = ?', digest(rawToken));
  }

  async revokeSessions(discordId) {
    await this.ready;
    const id = String(discordId);
    const count = this.sql.exec(
      'SELECT COUNT(*) AS count FROM hs_web_sessions WHERE discord_id = ?',
      id,
    ).toArray()[0];
    this.sql.exec('DELETE FROM hs_web_sessions WHERE discord_id = ?', id);
    return Number(count?.count || 0);
  }

  async isAccessBanned({ ipHash = '', deviceHash = '' } = {}) {
    await this.ready;
    if (!ipHash && !deviceHash) return false;
    const row = ipHash && deviceHash
      ? this.sql.exec(
        `SELECT 1 AS found FROM hs_web_access_bans
         WHERE value_hash = ? OR value_hash = ? LIMIT 1`,
        ipHash, deviceHash,
      ).toArray()[0]
      : this.sql.exec(
        'SELECT 1 AS found FROM hs_web_access_bans WHERE value_hash = ? LIMIT 1',
        ipHash || deviceHash,
      ).toArray()[0];
    return Boolean(row);
  }

  async addAccessBan({ ipHash = '', deviceHash = '', discordId = '', reason = 'access_not_granted' } = {}, now = Date.now()) {
    await this.ready;
    const records = [];
    if (ipHash) records.push(['ip', ipHash]);
    if (deviceHash) records.push(['device', deviceHash]);
    if (!records.length) return false;
    for (const [type, valueHash] of records) {
      this.sql.exec(
        `INSERT INTO hs_web_access_bans (ban_type, value_hash, discord_id, reason, created_at_ms)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT (ban_type, value_hash) DO UPDATE SET
           discord_id = excluded.discord_id,
           reason = excluded.reason,
           created_at_ms = excluded.created_at_ms`,
        type, valueHash, String(discordId || '').slice(0, 25),
        String(reason || 'access_not_granted').slice(0, 64), now,
      );
    }
    return true;
  }

  async getAccessBanCounts() {
    await this.ready;
    const rows = this.sql.exec(
      'SELECT ban_type, COUNT(*) AS count FROM hs_web_access_bans GROUP BY ban_type',
    ).toArray();
    return {
      ips: Number(rows.find((row) => row.ban_type === 'ip')?.count || 0),
      devices: Number(rows.find((row) => row.ban_type === 'device')?.count || 0),
    };
  }

  async removeAccessBans({ ipHash = '', deviceHash = '' } = {}) {
    await this.ready;
    const hashes = [ipHash, deviceHash].filter(Boolean);
    if (!hashes.length) return { ips: 0, devices: 0 };
    const rows = hashes.length === 2
      ? this.sql.exec(
        'SELECT ban_type FROM hs_web_access_bans WHERE value_hash = ? OR value_hash = ?',
        hashes[0], hashes[1],
      ).toArray()
      : this.sql.exec(
        'SELECT ban_type FROM hs_web_access_bans WHERE value_hash = ?',
        hashes[0],
      ).toArray();
    if (hashes.length === 2) {
      this.sql.exec('DELETE FROM hs_web_access_bans WHERE value_hash = ? OR value_hash = ?', hashes[0], hashes[1]);
    } else {
      this.sql.exec('DELETE FROM hs_web_access_bans WHERE value_hash = ?', hashes[0]);
    }
    return {
      ips: rows.filter((row) => row.ban_type === 'ip').length,
      devices: rows.filter((row) => row.ban_type === 'device').length,
    };
  }

  async removeOwnerAccessBans({ discordId = '', ipHash = '', deviceHash = '' } = {}) {
    await this.ready;
    const ownerId = String(discordId || '').trim();
    if (!/^[0-9]{15,25}$/.test(ownerId)) return { ips: 0, devices: 0 };

    const clauses = ['discord_id = ?'];
    const bindings = [ownerId];
    const currentIpHash = /^[a-f0-9]{64}$/.test(String(ipHash || '')) ? String(ipHash) : '';
    const currentDeviceHash = /^[a-f0-9]{64}$/.test(String(deviceHash || '')) ? String(deviceHash) : '';
    if (currentIpHash) {
      clauses.push('(ban_type = ? AND value_hash = ?)');
      bindings.push('ip', currentIpHash);
    }
    if (currentDeviceHash) {
      clauses.push('(ban_type = ? AND value_hash = ?)');
      bindings.push('device', currentDeviceHash);
    }

    const where = clauses.join(' OR ');
    const rows = this.sql.exec(
      'SELECT ban_type FROM hs_web_access_bans WHERE ' + where,
      ...bindings,
    ).toArray();
    if (rows.length) {
      this.sql.exec('DELETE FROM hs_web_access_bans WHERE ' + where, ...bindings);
    }
    return {
      ips: rows.filter((row) => row.ban_type === 'ip').length,
      devices: rows.filter((row) => row.ban_type === 'device').length,
    };
  }

  async removeExpiredSessions(now = Date.now()) {
    await this.ready;
    this.sql.exec(
      'DELETE FROM hs_web_sessions WHERE expires_at_ms <= ? OR last_seen_at_ms < ?',
      now, now - SESSION_IDLE_TTL_MS,
    );
  }
}
