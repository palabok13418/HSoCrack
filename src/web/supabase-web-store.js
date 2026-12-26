import { createHash } from 'node:crypto';
import { PostQuantumVault } from './post-quantum-vault.js';

const SESSION_TTL_MS = 14 * 24 * 60 * 60 * 1000;
const SESSION_IDLE_TTL_MS = 12 * 60 * 60 * 1000;
const SESSION_TOUCH_INTERVAL_MS = 5 * 60 * 1000;

function digest(value) {
  return createHash('sha256').update(String(value)).digest('hex');
}

function encodeQuery(value) {
  return encodeURIComponent(String(value));
}

/**
 * Durable, server-only Supabase adapter for HSoCrack web accounts.
 * User payloads remain ML-KEM-768 hybrid-encrypted before leaving Node.js.
 * Raw session tokens and raw IP/device identifiers are never persisted.
 */
export class SupabaseWebStore {
  static async create({
    url = process.env.SUPABASE_URL,
    secretKey = process.env.SUPABASE_SECRET_KEY,
    serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY,
    postQuantumSeed = process.env.WEB_POST_QUANTUM_ENCRYPTION_SEED,
    fetchImpl = fetch,
  } = {}) {
    const serverKey = String(secretKey || serviceRoleKey || '').trim();
    if (!url || !serverKey || !postQuantumSeed) {
      throw new Error('SUPABASE_URL, SUPABASE_SECRET_KEY (or legacy SUPABASE_SERVICE_ROLE_KEY), and WEB_POST_QUANTUM_ENCRYPTION_SEED are required.');
    }
    if (serverKey.startsWith('sb_publishable_')) {
      throw new Error('A Supabase server secret key or legacy service_role key is required; publishable keys cannot access the private web store.');
    }
    let parsed;
    try { parsed = new URL(url); } catch { throw new Error('SUPABASE_URL must be a valid HTTPS URL.'); }
    if (parsed.protocol !== 'https:' || parsed.username || parsed.password || parsed.search || parsed.hash) {
      throw new Error('SUPABASE_URL must be a clean HTTPS project URL.');
    }
    const store = new SupabaseWebStore({
      baseUrl: parsed.origin,
      serviceRoleKey: serverKey,
      postQuantumSeed: String(postQuantumSeed),
      fetchImpl,
    });
    try {
      await store.request('/hsocrack_web_users?select=discord_id&limit=0');
      return store;
    } catch (error) {
      store.destroy();
      throw error;
    }
  }

  constructor({ baseUrl, serviceRoleKey, postQuantumSeed, fetchImpl }) {
    this.baseUrl = baseUrl.replace(/\/$/, '');
    this.serviceRoleKey = serviceRoleKey;
    this.fetchImpl = fetchImpl;
    this.postQuantumVault = new PostQuantumVault(postQuantumSeed);
  }

  async request(path, { method = 'GET', body, prefer = '' } = {}) {
    const headers = {
      apikey: this.serviceRoleKey,
      Accept: 'application/json',
    };
    // Modern sb_secret_ keys are API keys, not JWTs. Legacy service_role
    // keys remain JWTs and still require the standard Bearer authorization.
    if (!this.serviceRoleKey.startsWith('sb_secret_')) {
      headers.Authorization = 'Bearer ' + this.serviceRoleKey;
    }
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (prefer) headers.Prefer = prefer;
    const response = await this.fetchImpl(this.baseUrl + '/rest/v1' + path, {
      method, headers, ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const raw = await response.text();
    if (!response.ok) {
      const error = new Error('Supabase web store request failed (' + response.status + ').');
      error.status = response.status;
      error.code = 'SUPABASE_WEB_STORE_REQUEST_FAILED';
      throw error;
    }
    if (!raw) return null;
    try { return JSON.parse(raw); } catch { throw new Error('Supabase web store returned invalid JSON.'); }
  }

  async getUser(discordId) {
    const id = String(discordId);
    const rows = await this.request('/hsocrack_web_users?discord_id=eq.' + encodeQuery(id) + '&select=encrypted_payload,revision&limit=1');
    if (!rows?.length) return null;
    let user;
    try {
      user = JSON.parse(this.postQuantumVault.open(rows[0].encrypted_payload).toString('utf8'));
    } catch {
      throw new Error('SUPABASE_WEB_USER_DECRYPTION_FAILED');
    }
    if (!user || typeof user !== 'object' || Array.isArray(user) || String(user.discordId) !== id) {
      throw new Error('SUPABASE_WEB_USER_PAYLOAD_INVALID');
    }
    return user;
  }

  async saveUser(user) {
    const id = String(user?.discordId || '');
    if (!/^\d{15,25}$/.test(id)) throw new Error('A valid Discord account ID is required.');
    for (let attempt = 0; attempt < 8; attempt += 1) {
      const rows = await this.request('/hsocrack_web_users?discord_id=eq.' + encodeQuery(id) +
        '&select=encrypted_payload,revision&limit=1');
      let existing = null;
      let expectedRevision = 0;
      if (rows?.length) {
        expectedRevision = Number(rows[0].revision);
        try {
          existing = JSON.parse(this.postQuantumVault.open(rows[0].encrypted_payload).toString('utf8'));
        } catch {
          throw new Error('SUPABASE_WEB_USER_DECRYPTION_FAILED');
        }
      }
      const merged = { ...existing, ...user, discordId: id };
      const encrypted_payload = this.postQuantumVault.seal(Buffer.from(JSON.stringify(merged), 'utf8'));
      const result = await this.request('/rpc/hsocrack_upsert_web_user_payload', {
        method: 'POST',
        body: { p_discord_id: id, p_encrypted_payload: encrypted_payload, p_expected_revision: expectedRevision },
      });
      if (Number.isSafeInteger(Number(result)) && Number(result) > 0) return merged;
    }
    throw new Error('SUPABASE_WEB_USER_UPDATE_CONFLICT');
  }

  async createSession(rawToken, discordId, now = Date.now()) {
    const id = String(discordId);
    await this.request('/rpc/hsocrack_create_web_session', {
      method: 'POST',
      body: {
        p_token_hash: digest(rawToken),
        p_discord_id: id,
        p_now_ms: now,
        p_expires_at_ms: now + SESSION_TTL_MS,
      },
    });
  }

  async getUserForSession(rawToken, now = Date.now()) {
    if (!rawToken) return null;
    const tokenHash = digest(rawToken);
    const rows = await this.request('/hsocrack_web_sessions?token_hash=eq.' + tokenHash +
      '&select=discord_id,created_at_ms,last_seen_at_ms,expires_at_ms&limit=1');
    const session = rows?.[0];
    if (!session) return null;
    const lastSeenAt = Number(session.last_seen_at_ms ?? session.created_at_ms ?? 0);
    if (Number(session.expires_at_ms) <= now || now - lastSeenAt > SESSION_IDLE_TTL_MS) {
      await this.request('/hsocrack_web_sessions?token_hash=eq.' + tokenHash, { method: 'DELETE' });
      return null;
    }
    if (now - lastSeenAt >= SESSION_TOUCH_INTERVAL_MS) {
      await this.request('/hsocrack_web_sessions?token_hash=eq.' + tokenHash +
        '&last_seen_at_ms=eq.' + encodeQuery(String(session.last_seen_at_ms)), {
        method: 'PATCH',
        body: { last_seen_at_ms: now },
      });
    }
    return this.getUser(session.discord_id);
  }

  async deleteSession(rawToken) {
    if (!rawToken) return;
    await this.request('/hsocrack_web_sessions?token_hash=eq.' + digest(rawToken), { method: 'DELETE' });
  }

  async revokeSessions(discordId) {
    const rows = await this.request('/hsocrack_web_sessions?discord_id=eq.' + encodeQuery(discordId) + '&select=token_hash');
    if (rows?.length) await this.request('/hsocrack_web_sessions?discord_id=eq.' + encodeQuery(discordId), { method: 'DELETE' });
    return rows?.length || 0;
  }

  async isAccessBanned({ ipHash = '', deviceHash = '' } = {}) {
    const filters = [];
    if (ipHash) filters.push('value_hash.eq.' + ipHash);
    if (deviceHash) filters.push('value_hash.eq.' + deviceHash);
    if (!filters.length) return false;
    const rows = await this.request('/hsocrack_web_access_bans?or=(' + filters.join(',') + ')&select=value_hash&limit=1');
    return Boolean(rows?.length);
  }

  async addAccessBan({ ipHash = '', deviceHash = '', discordId = '', reason = 'access_not_granted' } = {}, now = Date.now()) {
    const rows = [];
    if (ipHash) rows.push({ ban_type: 'ip', value_hash: ipHash, discord_id: String(discordId || '').slice(0, 25), reason: String(reason || 'access_not_granted').slice(0, 64), created_at_ms: now });
    if (deviceHash) rows.push({ ban_type: 'device', value_hash: deviceHash, discord_id: String(discordId || '').slice(0, 25), reason: String(reason || 'access_not_granted').slice(0, 64), created_at_ms: now });
    if (!rows.length) return false;
    await this.request('/hsocrack_web_access_bans?on_conflict=ban_type,value_hash', {
      method: 'POST', body: rows, prefer: 'resolution=merge-duplicates,return=minimal',
    });
    return true;
  }

  async getAccessBanCounts() {
    const rows = await this.request('/hsocrack_web_access_bans?select=ban_type');
    return {
      ips: rows.filter((row) => row.ban_type === 'ip').length,
      devices: rows.filter((row) => row.ban_type === 'device').length,
    };
  }

  async removeExpiredSessions(now = Date.now()) {
    await this.request('/hsocrack_web_sessions?or=(expires_at_ms.lte.' + now +
      ',last_seen_at_ms.lt.' + (now - SESSION_IDLE_TTL_MS) + ')', { method: 'DELETE' });
  }

  destroy() {
    this.postQuantumVault?.destroy();
    this.serviceRoleKey = '';
  }
}
