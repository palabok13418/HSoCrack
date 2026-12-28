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
      try {
        await store.request('/hsocrack_money_jar_challenges?select=challenge_id&limit=0');
        await store.request('/hsocrack_money_jar_entries?select=entry_id&limit=0');
        store.moneyJarFeaturesReady = true;
      } catch {
        store.moneyJarFeaturesReady = false;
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


  async createMoneyJarChallenge(challenge) {
    const id = String(challenge?.challengeId || '');
    const tokenHash = String(challenge?.tokenHash || '');
    const discordId = String(challenge?.generatorDiscordId || '');
    const amountCents = Number(challenge?.amountCents);
    const createdAtMs = Number(challenge?.createdAtMs);
    const expiresAtMs = Number(challenge?.expiresAtMs);
    if (!/^[a-f0-9]{48}$/.test(id) || !/^[a-f0-9]{64}$/.test(tokenHash) ||
        !/^\d{15,25}$/.test(discordId) ||
        !Number.isSafeInteger(amountCents) || amountCents < 1 ||
        !Number.isSafeInteger(createdAtMs) || !Number.isSafeInteger(expiresAtMs) ||
        expiresAtMs <= createdAtMs || expiresAtMs > createdAtMs + 5 * 60_000) {
      throw new Error('INVALID_MONEY_JAR_CHALLENGE');
    }
    await this.request('/hsocrack_money_jar_challenges?generator_discord_id=eq.' + encodeQuery(discordId), {
      method: 'DELETE',
    });
    await this.request('/hsocrack_money_jar_challenges', {
      method: 'POST',
      body: [{
        challenge_id: id,
        token_hash: tokenHash,
        generator_discord_id: discordId,
        generator_username: String(challenge.generatorUsername || '').slice(0, 64),
        generator_display_name: String(challenge.generatorDisplayName || '').slice(0, 96),
        amount_cents: amountCents,
        created_at_ms: createdAtMs,
        expires_at_ms: expiresAtMs,
      }],
      prefer: 'return=minimal',
    });
  }

  async previewMoneyJarChallenge(tokenHash, now = Date.now()) {
    if (!/^[a-f0-9]{64}$/.test(String(tokenHash || ''))) return null;
    const rows = await this.request('/hsocrack_money_jar_challenges?token_hash=eq.' + tokenHash +
      '&expires_at_ms=gt.' + now +
      '&select=amount_cents,generator_username,generator_display_name,expires_at_ms&limit=1');
    const row = rows?.[0];
    return row ? {
      amountCents: Number(row.amount_cents),
      generatorUsername: row.generator_username,
      generatorDisplayName: row.generator_display_name,
      expiresAtMs: Number(row.expires_at_ms),
    } : null;
  }

  async approveMoneyJarChallenge({ tokenHash, approverDiscordId, approverUsername, approverDisplayName, now = Date.now() }) {
    const result = await this.request('/rpc/hsocrack_approve_money_jar_challenge', {
      method: 'POST',
      body: {
        p_token_hash: String(tokenHash || ''),
        p_approver_discord_id: String(approverDiscordId || ''),
        p_approver_username: String(approverUsername || '').slice(0, 64),
        p_approver_display_name: String(approverDisplayName || '').slice(0, 96),
        p_now_ms: now,
      },
    });
    const row = Array.isArray(result) ? result[0] : result;
    if (!row || typeof row !== 'object') throw new Error('MONEY_JAR_CHALLENGE_INVALID_OR_EXPIRED');
    return {
      entryId: row.entry_id,
      amountCents: Number(row.amount_cents),
      generatorUsername: row.generator_username,
      generatorDisplayName: row.generator_display_name,
      verifiedByUsername: row.verified_by_username,
      verifiedByDisplayName: row.verified_by_display_name,
      createdAtMs: Number(row.created_at_ms),
    };
  }

  async getMoneyJarSummary() {
    const result = await this.request('/rpc/hsocrack_get_money_jar_summary', {
      method: 'POST',
      body: {},
    });
    const row = Array.isArray(result) ? result[0] : result;
    if (!row || typeof row !== 'object') throw new Error('MONEY_JAR_SUMMARY_UNAVAILABLE');
    return {
      balanceCents: Number(row.balance_cents || 0),
      entryCount: Number(row.entry_count || 0),
      entries: (Array.isArray(row.entries) ? row.entries : []).map((entry) => ({
        entryId: entry.entry_id,
        amountCents: Number(entry.amount_cents),
        generatorUsername: entry.generator_username,
        generatorDisplayName: entry.generator_display_name,
        verifiedByDiscordId: entry.verified_by_discord_id,
        verifiedByUsername: entry.verified_by_username,
        verifiedByDisplayName: entry.verified_by_display_name,
        createdAtMs: Number(entry.created_at_ms),
      })),
      memberTotals: (Array.isArray(row.member_totals) ? row.member_totals : []).map((entry) => ({
        discordId: String(entry.discord_id),
        amountCents: Number(entry.amount_cents || 0),
      })),
    };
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
      error.details = raw.slice(0, 1200);
      throw error;
    }
    if (!raw) return null;
    try { return JSON.parse(raw); } catch { throw new Error('Supabase web store returned invalid JSON.'); }
  }

  async listUsers() {
    const users = [];
    const pageSize = 1000;
    for (let offset = 0; ; offset += pageSize) {
      const rows = await this.request('/hsocrack_web_users?select=discord_id,encrypted_payload&order=discord_id.asc&limit=' +
        pageSize + '&offset=' + offset);
      if (!Array.isArray(rows)) throw new Error('SUPABASE_WEB_USER_LIST_INVALID');
      for (const row of rows) {
        const id = String(row?.discord_id || '');
        if (!/^\d{15,25}$/.test(id)) continue;
        let user;
        try {
          user = JSON.parse(this.postQuantumVault.open(row.encrypted_payload).toString('utf8'));
        } catch {
          throw new Error('SUPABASE_WEB_USER_DECRYPTION_FAILED');
        }
        if (!user || typeof user !== 'object' || Array.isArray(user) || String(user.discordId) !== id) {
          throw new Error('SUPABASE_WEB_USER_PAYLOAD_INVALID');
        }
        users.push(user);
      }
      if (rows.length < pageSize) break;
    }
    return users;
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

  async getUserByUsername(username) {
    const normalized = String(username || '').trim().toLowerCase().replace(/^@/, '');
    if (!normalized || normalized.length > 64) return null;
    const usernameHash = this.loginHash('username', normalized);
    const rows = await this.request('/hsocrack_web_users?username_lookup_hash=eq.' +
      usernameHash + '&select=discord_id,encrypted_payload&limit=2');
    if (!Array.isArray(rows) || rows.length !== 1) return null;
    const id = String(rows[0].discord_id || '');
    let user;
    try {
      user = JSON.parse(this.postQuantumVault.open(rows[0].encrypted_payload).toString('utf8'));
    } catch {
      throw new Error('SUPABASE_WEB_USER_DECRYPTION_FAILED');
    }
    return user && typeof user === 'object' && String(user.discordId) === id ? user : null;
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

  async removeAccessBans({ ipHash = '', deviceHash = '' } = {}) {
    const hashes = [ipHash, deviceHash].filter(Boolean);
    if (!hashes.length) return { ips: 0, devices: 0 };
    const filters = hashes.map((value) => 'value_hash.eq.' + value);
    const filter = '?or=(' + filters.join(',') + ')';
    const rows = await this.request('/hsocrack_web_access_bans' + filter + '&select=ban_type,value_hash');
    if (rows?.length) {
      await this.request('/hsocrack_web_access_bans' + filter, { method: 'DELETE' });
    }
    return {
      ips: rows.filter((row) => row.ban_type === 'ip').length,
      devices: rows.filter((row) => row.ban_type === 'device').length,
    };
  }

  async removeOwnerAccessBans({ discordId = '', ipHash = '', deviceHash = '' } = {}) {
    const ownerId = String(discordId || '').trim();
    if (!/^[0-9]{15,25}$/.test(ownerId)) return { ips: 0, devices: 0 };

    // Clear every ban tagged to this verified Discord owner, plus the current
    // network/browser hashes even when an old record has no owner metadata.
    const filters = ['discord_id.eq.' + encodeQuery(ownerId)];
    const currentIpHash = /^[a-f0-9]{64}$/.test(String(ipHash || '')) ? String(ipHash) : '';
    const currentDeviceHash = /^[a-f0-9]{64}$/.test(String(deviceHash || '')) ? String(deviceHash) : '';
    if (currentIpHash) filters.push('and(ban_type.eq.ip,value_hash.eq.' + currentIpHash + ')');
    if (currentDeviceHash) filters.push('and(ban_type.eq.device,value_hash.eq.' + currentDeviceHash + ')');

    const filter = '?or=(' + filters.join(',') + ')';
    const rows = await this.request('/hsocrack_web_access_bans' + filter + '&select=ban_type,value_hash');
    if (rows?.length) {
      await this.request('/hsocrack_web_access_bans' + filter, { method: 'DELETE' });
    }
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
