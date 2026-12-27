import { createHash, createHmac } from 'node:crypto';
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
      try {
        await store.request('/hsocrack_web_users?select=username_lookup_hash,email_lookup_hash&limit=0');
        await store.request('/hsocrack_web_auth_challenges?select=challenge_id&limit=0');
        store.securityFeaturesReady = true;
      } catch {
        // Keep Discord OAuth and the existing account store available while
        // requiring the security-factor migration before new sign-in methods.
        store.securityFeaturesReady = false;
      }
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
    this.loginLookupKey = createHmac('sha256', String(postQuantumSeed))
      .update('hsocrack:web-login-index:v1\0', 'utf8').digest();
    this.securityFeaturesReady = false;
  }

  loginHash(kind, value) {
    const normalized = String(value || '').trim().toLowerCase().replace(/^@/, '');
    if (!normalized || normalized.length > 254) return '';
    return createHmac('sha256', this.loginLookupKey)
      .update(kind + '\0' + normalized, 'utf8').digest('hex');
  }

  async getUserByLoginIdentifier(identifier) {
    const normalized = String(identifier || '').trim().toLowerCase().replace(/^@/, '');
    if (!normalized || normalized.length > 254) return null;
    const usernameHash = this.loginHash('username', normalized);
    const emailHash = this.loginHash('email', normalized);
    try {
      const rows = await this.request('/hsocrack_web_users?or=(username_lookup_hash.eq.' +
        usernameHash + ',email_lookup_hash.eq.' + emailHash + ')&select=discord_id&limit=2');
      if (!Array.isArray(rows) || rows.length !== 1) return null;
      return this.getUser(rows[0].discord_id);
    } catch (error) {
      if (error?.status === 400 || error?.status === 404) return null;
      throw error;
    }
  }

  async updateUser(discordId, updater) {
    const id = String(discordId || '');
    if (!/^\d{15,25}$/.test(id) || typeof updater !== 'function') {
      throw new Error('A valid account and update function are required.');
    }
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
      const patch = await updater({ ...(existing || {}), discordId: id });
      if (!patch || typeof patch !== 'object' || Array.isArray(patch)) {
        throw new Error('A user update must return an account patch.');
      }
      const merged = { ...(existing || {}), ...patch, discordId: id };
      const usernameHash = merged.username ? this.loginHash('username', merged.username) : null;
      const emailHash = merged.emailVerified && merged.email ? this.loginHash('email', merged.email) : null;
      const encrypted_payload = this.postQuantumVault.seal(Buffer.from(JSON.stringify(merged), 'utf8'));
      let result;
      try {
        result = await this.request('/rpc/hsocrack_upsert_web_user_payload_v2', {
          method: 'POST',
          body: {
            p_discord_id: id,
            p_encrypted_payload: encrypted_payload,
            p_username_lookup_hash: usernameHash,
            p_email_lookup_hash: emailHash,
            p_expected_revision: expectedRevision,
          },
        });
      } catch (error) {
        if (error?.status !== 404) throw error;
        result = await this.request('/rpc/hsocrack_upsert_web_user_payload', {
          method: 'POST',
          body: { p_discord_id: id, p_encrypted_payload: encrypted_payload, p_expected_revision: expectedRevision },
        });
      }
      if (Number.isSafeInteger(Number(result)) && Number(result) > 0) return merged;
    }
    throw new Error('SUPABASE_WEB_USER_UPDATE_CONFLICT');
  }

  async createAuthChallenge({ challengeId, challenge, discordId, purpose, context = {}, expiresAtMs }) {
    const id = String(challengeId || '');
    const accountId = String(discordId || '');
    const challengeValue = String(challenge || '');
    if (!/^[a-f0-9]{48}$/.test(id) || !/^\d{15,25}$/.test(accountId) ||
        !/^[a-z_]{3,40}$/.test(String(purpose || '')) ||
        challengeValue.length < 16 || challengeValue.length > 512 ||
        !Number.isSafeInteger(Number(expiresAtMs)) || Number(expiresAtMs) <= Date.now() ||
        Number(expiresAtMs) > Date.now() + 10 * 60_000) {
      throw new Error('INVALID_AUTH_CHALLENGE');
    }
    await this.request('/hsocrack_web_auth_challenges', {
      method: 'POST',
      body: [{
        challenge_id: id,
        challenge_hash: digest(challengeValue),
        discord_id: accountId,
        purpose: String(purpose),
        context,
        created_at_ms: Date.now(),
        expires_at_ms: Number(expiresAtMs),
      }],
      prefer: 'return=minimal',
    });
  }

  async takeAuthChallenge(challengeId, purpose, now = Date.now()) {
    const id = String(challengeId || '');
    if (!/^[a-f0-9]{48}$/.test(id)) return null;
    const rows = await this.request('/hsocrack_web_auth_challenges?challenge_id=eq.' + id +
      '&purpose=eq.' + encodeQuery(purpose) + '&expires_at_ms=gt.' + now +
      '&select=challenge_hash,discord_id,purpose,context,expires_at_ms', {
      method: 'DELETE',
      prefer: 'return=representation',
    });
    const row = rows?.[0];
    return row ? {
      challengeHash: row.challenge_hash,
      discordId: String(row.discord_id),
      purpose: row.purpose,
      context: row.context || {},
      expiresAtMs: Number(row.expires_at_ms),
    } : null;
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
    return this.updateUser(id, (existing) => ({ ...user, discordId: id }));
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
    this.loginLookupKey?.fill(0);
    this.serviceRoleKey = '';
  }
}
