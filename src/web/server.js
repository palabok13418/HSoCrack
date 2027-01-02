import { createServer } from 'node:http';
import { isIP } from 'node:net';
import { createCipheriv, createDecipheriv, createHash, createHmac, createSign, randomBytes, timingSafeEqual } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { LyricMixerService, formatLiveLyricLines } from '../services/lyric-mixer.js';
import { ActivityArtworkService, fetchSafeActivityResource, safeActivityMediaUrl } from '../services/activity-artwork.js';
import { readActivityPlayback } from '../services/activity-player-state.js';
import { CredentialVault, JupiterAutomationService } from './credential-vault.js';
import { createJupiterBrowserAdapter } from './jupiter-browser.js';
import { PostQuantumVault } from './post-quantum-vault.js';
import { buildMinecraftAgentManifest } from '../services/minecraft-agent-manifest.js';
import {
  createPasswordCredential,
  verifyPasswordCredential,
  generateTotpSecret,
  verifyTotpCode,
  makeRecoveryCodes,
  consumeRecoveryCode,
  securitySummary,
} from './security-auth.js';
import {
  generateRegistrationOptions,
  verifyRegistrationResponse,
  generateAuthenticationOptions,
  verifyAuthenticationResponse,
} from '@simplewebauthn/server';
import { HSO_THEME_REDESIGN_STYLES } from './theme-styles.js';
import {
  buildDashboardGreeting,
  describeStocktonWeather,
} from './dashboard-greetings.js';
import { applePrivatePlayback, searchAppleMusic } from './apple-private-playback.js';
import { fetchAppleMusicLibrary } from './apple-library.js';
import { resolveYtmAudio, searchYtmMusic, validateYtmCookieHeader } from './youtube-music-session.js';
import { AddonChain } from '../services/addon-client.js';

const SESSION_COOKIE = '__Host-hso_session';
const DEVICE_COOKIE = '__Host-hso_device';
const DEVICE_COOKIE_MAX_AGE = 10 * 365 * 24 * 60 * 60;
const DEFAULT_WEB_ACCESS_ROLE_ID = '1585749786731225138';
const STATE_COOKIE = '__Host-hso_oauth_state';
const VERIFIER_COOKIE = '__Host-hso_oauth_verifier';
const SESSION_TTL_MS = 14 * 24 * 60 * 60 * 1000;
const SESSION_IDLE_TTL_MS = 12 * 60 * 60 * 1000;
const SESSION_TOUCH_INTERVAL_MS = 5 * 60 * 1000;
const MAX_WEB_SESSIONS_PER_ACCOUNT = 8;
const ACTIVITY_MEDIA_TOKEN_TTL_MS = 2 * 60 * 1000;
const ACTIVITY_POLL_WINDOW_MS = 10_000;
const ACTIVITY_POLL_LIMIT = 15;
const MAX_REQUEST_TARGET_BYTES = 8 * 1024;
const WEB_STORE_FORMAT = 'hsocrack-encrypted-web-store-v1';
const WEB_STORE_PQ_FORMAT = 'hsocrack-post-quantum-web-store-v2';
const WEB_STORE_AAD = Buffer.from('hsocrack:web-store:v1', 'utf8');
const AUTH_WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILED_LOGINS = 8;
const DEFAULT_DISCORD_REDIRECT_URI = 'https://hsocrack.vercel.app';
const DEFAULT_CLOUDFLARE_PUBLIC_ORIGIN = 'https://hsocrack.palabokmagtiis.workers.dev';
const DEFAULT_DEPLEXO_PUBLIC_ORIGIN = 'https://hsocrack.de.deplexo.com';
const JUPITER_ICON_SOURCE = 'https://login.jupitered.com/media/icon_jupiter_32.png';
const JUPITER_ICON_MAX_BYTES = 64 * 1024;
const JUPITER_ICON_FALLBACK = Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#4778d8"/><stop offset="1" stop-color="#263e91"/></linearGradient></defs><rect width="32" height="32" rx="8" fill="url(#g)"/><circle cx="16" cy="16" r="10.5" fill="none" stroke="#fff" stroke-opacity=".32" stroke-width="1"/><path d="M11 10h10v2.4h-3.8v10.1c0 2.1-1.3 3.5-3.5 3.5-1.3 0-2.4-.4-3.2-1.2l1.5-1.8c.4.4.9.7 1.5.7.8 0 1.3-.5 1.3-1.4V12.4H11z" fill="#fff"/></svg>',
  'utf8',
);

function digest(value) {
  return createHash('sha256').update(String(value)).digest('hex');
}

function equalSecret(left, right) {
  const a = Buffer.from(String(left || ''));
  const b = Buffer.from(String(right || ''));
  return a.length === b.length && timingSafeEqual(a, b);
}

function parseCookies(header = '') {
  const output = Object.create(null);
  for (const part of String(header).split(';')) {
    const index = part.indexOf('=');
    if (index <= 0) continue;
    const name = part.slice(0, index).trim();
    const value = part.slice(index + 1).trim();
    try { output[name] = decodeURIComponent(value); } catch { /* Ignore malformed cookies. */ }
  }
  return output;
}

function cookie(name, value, maxAge) {
  return name + '=' + encodeURIComponent(value) +
    '; Path=/; Max-Age=' + maxAge + '; HttpOnly; Secure; SameSite=None';
}

function partitionedCookie(name, value, maxAge) {
  return cookie(name, value, maxAge) + '; Partitioned';
}

function clearCookie(name) {
  return cookie(name, '', 0);
}

function validDeviceToken(value) {
  return /^[A-Za-z0-9_-]{40,64}$/.test(String(value || ''));
}

function trustedCloudflareProxy(request, expectedSecret) {
  const supplied = String(request.headers['x-hsocrack-proxy-secret'] || '');
  return Boolean(expectedSecret && supplied && equalSecret(supplied, expectedSecret));
}

function trustedCloudflarePublicOrigin(request, expectedSecret) {
  if (!trustedCloudflareProxy(request, expectedSecret)) return '';
  try {
    const parsed = new URL(String(request.headers['x-hsocrack-public-origin'] || ''));
    if (parsed.protocol !== 'https:' || parsed.origin !== DEFAULT_CLOUDFLARE_PUBLIC_ORIGIN ||
        parsed.username || parsed.password || parsed.pathname !== '/' ||
        parsed.search || parsed.hash) return '';
    // Discord requires the redirect_uri used in the token exchange to exactly
    // match the URI used to start authorization. The configured callback is the
    // Workers.dev root including its trailing slash.
    return parsed.origin;
  } catch {
    return '';
  }
}

function deplexoPublicOriginForRequest(request) {
  try {
    const suppliedHost = new URL('https://' + String(request.headers.host || '').trim());
    if (suppliedHost.hostname.toLowerCase() === 'hsocrack.de.deplexo.com' &&
        (!suppliedHost.port || suppliedHost.port === '443') &&
        !suppliedHost.username && !suppliedHost.password) {
      return DEFAULT_DEPLEXO_PUBLIC_ORIGIN;
    }
  } catch {
    // Nonstandard or missing Host headers use the explicitly configured fallback.
  }
  return '';
}

function discordOAuthRedirectUri(request, config) {
  // Pin each public deployment hostname to its registered Discord callback.
  // This prevents a stale provider environment variable from leaking across hosts.
  return trustedCloudflarePublicOrigin(request, config.cloudflareProxySecret) ||
    deplexoPublicOriginForRequest(request) ||
    config.redirectUri;
}

function getRequestClientIp(request, trustProxy = false, cloudflareProxySecret = '') {
  const normalizeIp = (value) => {
    let address = String(value || '').trim().replace(/^["']|["']$/g, '');
    if (address.startsWith('[') && address.includes(']')) address = address.slice(1, address.indexOf(']'));
    address = address.split('%', 1)[0];
    if (address.toLowerCase().startsWith('::ffff:')) address = address.slice(7);
    return isIP(address) ? address.toLowerCase() : '';
  };
  if (trustedCloudflareProxy(request, cloudflareProxySecret)) {
    const edgeIp = normalizeIp(request.headers['x-hsocrack-client-ip']);
    if (edgeIp) return edgeIp;
  }
  if (trustProxy) {
    const forwarded = request.headers['x-forwarded-for'];
    const entries = (Array.isArray(forwarded) ? forwarded.join(',') : String(forwarded || ''))
      .split(',').map(normalizeIp).filter(Boolean);
    if (entries.length) return entries[entries.length - 1];
  }
  return normalizeIp(request.socket?.remoteAddress) || 'unknown';
}

function accessBanKeys(request, trustProxy = false, cloudflareProxySecret = '') {
  const ip = getRequestClientIp(request, trustProxy, cloudflareProxySecret);
  const cookies = parseCookies(request.headers.cookie);
  const deviceToken = cookies[DEVICE_COOKIE] || '';
  return {
    ipHash: ip === 'unknown' ? '' : digest('hsocrack:ip-ban:v1:' + ip),
    deviceHash: validDeviceToken(deviceToken)
      ? digest('hsocrack:device-ban:v1:' + deviceToken)
      : '',
  };
}

function sameOriginRequest(request, allowedOrigins = new Set()) {
  const fetchSite = String(request.headers['sec-fetch-site'] || '').trim().toLowerCase();
  const originHeader = String(request.headers.origin || '').trim();
  if (!originHeader) return fetchSite === 'same-origin';

  try {
    const suppliedOrigin = new URL(originHeader);
    // X-Forwarded-Host is not a browser security boundary. Compare against
    // Host, which the trusted reverse proxy must preserve for the public site.
    const requestHost = String(request.headers.host || '').trim().toLowerCase();
    const forwardedProtocol = String(request.headers['x-forwarded-proto'] || '')
      .split(',', 1)[0].trim().toLowerCase();
    const requestProtocol = forwardedProtocol === 'http' || forwardedProtocol === 'https'
      ? forwardedProtocol
      : request.socket?.encrypted ? 'https' : 'http';
    if (!requestHost || !['http', 'https'].includes(requestProtocol)) return false;
    return suppliedOrigin.origin === requestProtocol + '://' + requestHost || allowedOrigins.has(suppliedOrigin.origin);
  } catch {
    return false;
  }
}

function sameOriginLogoutRequest(request, allowedOrigins) {
  return sameOriginRequest(request, allowedOrigins);
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character]);
}

function normalizeUsername(value) {
  return String(value || '').trim().toLowerCase();
}

function allowedUsernames(env) {
  return new Set(String(env.WEB_ALLOWED_DISCORD_USERNAMES || '')
    .split(',')
    .map(normalizeUsername)
    .filter(Boolean));
}

function approvedGreetingNames(env) {
  const raw = String(env.WEB_APPROVED_GREETING_NAMES || '').trim();
  if (!raw) return new Map();

  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error('WEB_APPROVED_GREETING_NAMES must be a valid JSON object mapping Discord usernames to approved names.');
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('WEB_APPROVED_GREETING_NAMES must be a JSON object mapping Discord usernames to approved names.');
  }

  const names = new Map();
  for (const [username, value] of Object.entries(parsed)) {
    const key = normalizeUsername(username);
    const name = String(value ?? '').trim();
    if (!key || !name || name.length > 48) {
      throw new Error('Each WEB_APPROVED_GREETING_NAMES entry must have a Discord username and a non-empty name of at most 48 characters.');
    }
    names.set(key, name);
  }
  return names;
}

function allowedDiscordUserIds(env) {
  const values = String(env.WEB_ALLOWED_DISCORD_USER_IDS || '')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean);
  if (values.some((value) => !/^\d{15,25}$/.test(value))) {
    throw new Error('WEB_ALLOWED_DISCORD_USER_IDS must contain only valid Discord snowflake IDs.');
  }
  return new Set(values);
}

function authConfiguration(env) {
  const clientId = '1582977609359294616';
  const clientSecret = String(env.DISCORD_OAUTH_CLIENT_SECRET || '').trim();
  const redirectUri = String(env.WEB_DISCORD_REDIRECT_URI || DEFAULT_DISCORD_REDIRECT_URI).trim();
  let parsedRedirect;
  try {
    parsedRedirect = new URL(redirectUri);
  } catch {
    throw new Error('WEB_DISCORD_REDIRECT_URI must be a valid HTTPS URL.');
  }
  if (parsedRedirect.protocol !== 'https:' || !parsedRedirect.hostname ||
      parsedRedirect.username || parsedRedirect.password ||
      parsedRedirect.search || parsedRedirect.hash ||
      !['/', '/auth/discord/callback'].includes(parsedRedirect.pathname)) {
    throw new Error('WEB_DISCORD_REDIRECT_URI must use HTTPS and a supported callback path.');
  }
  const guildId = String(env.DISCORD_GUILD_ID || '').trim();
  const botToken = String(env.DISCORD_TOKEN || '').trim();
  const accessRoleId = String(env.WEB_ACCESS_ROLE_ID || DEFAULT_WEB_ACCESS_ROLE_ID).trim();
  if (!/^\d{15,25}$/.test(accessRoleId)) throw new Error('WEB_ACCESS_ROLE_ID must be a valid Discord role ID.');
  const trustProxy = ['1', 'true', 'yes'].includes(String(env.WEB_TRUST_PROXY || '').trim().toLowerCase());
  const cloudflareProxySecret = String(env.WEB_CLOUDFLARE_PROXY_SECRET || '').trim();
  const usernames = allowedUsernames(env);
  const userIds = allowedDiscordUserIds(env);
  const greetingNames = approvedGreetingNames(env);
  const moneyJarQrGeneratorUsername = normalizeUsername(env.MONEY_JAR_QR_GENERATOR_DISCORD_USERNAME);
  const ownerDiscordUsername = normalizeUsername(env.WEB_OWNER_DISCORD_USERNAME);
  const frontendOrigins = new Set(String(env.WEB_FRONTEND_ORIGINS || '')
    .split(',').map((value) => value.trim()).filter(Boolean).map((value) => {
      const parsed = new URL(value);
      if (parsed.protocol !== 'https:' || parsed.origin !== value || parsed.username || parsed.password) {
        throw new Error('WEB_FRONTEND_ORIGINS must contain HTTPS origins only, without paths or credentials.');
      }
      return parsed.origin;
    }));
  const frontendUrl = String(env.WEB_FRONTEND_URL || '').trim();
  if (frontendUrl) {
    let parsedFrontend;
    try { parsedFrontend = new URL(frontendUrl); } catch {
      throw new Error('WEB_FRONTEND_URL must be a valid HTTPS URL.');
    }
    if (parsedFrontend.protocol !== 'https:' || parsedFrontend.username || parsedFrontend.password ||
        parsedFrontend.search || parsedFrontend.hash) {
      throw new Error('WEB_FRONTEND_URL must be an HTTPS URL without credentials, query, or fragment.');
    }
    frontendOrigins.add(parsedFrontend.origin);
  }
  return {
    clientId, clientSecret, redirectUri, guildId, botToken, accessRoleId, trustProxy,
    cloudflareProxySecret, usernames, userIds, greetingNames, moneyJarQrGeneratorUsername,
    ownerDiscordUsername, frontendOrigins, frontendUrl,
    ready: Boolean(clientId && clientSecret && redirectUri && guildId && botToken && accessRoleId),
  };
}

function deriveWebStoreKey(masterKey) {
  return createHash('sha256')
    .update('hsocrack:web-store-encryption:v1\0', 'utf8')
    .update(String(masterKey), 'utf8')
    .digest();
}

export class WebStore {
  constructor(filePath = './data/webapp.json', {
    encryptionKey = '',
    postQuantumSeed = '',
  } = {}) {
    this.filePath = path.resolve(filePath);
    this.encryptionKey = encryptionKey ? deriveWebStoreKey(encryptionKey) : null;
    this.postQuantumVault = postQuantumSeed ? new PostQuantumVault(postQuantumSeed) : null;
    this.state = { version: 1, users: {}, sessions: {}, securityBans: { ips: {}, devices: {} }, moneyJar: { challenges: {}, entries: [] } };
    this.authChallenges = new Map();
    this.securityFeaturesReady = true;
    fs.mkdirSync(path.dirname(this.filePath), { recursive: true, mode: 0o700 });
    try { fs.chmodSync(path.dirname(this.filePath), 0o700); } catch { /* Host filesystem may not support POSIX modes. */ }
    let migrateStore = false;
    try {
      const stored = JSON.parse(fs.readFileSync(this.filePath, 'utf8'));
      let parsed = stored;
      if (stored?.format === WEB_STORE_PQ_FORMAT) {
        if (!this.postQuantumVault) {
          throw new Error('WEB_POST_QUANTUM_ENCRYPTION_SEED is required to open the post-quantum encrypted web account store.');
        }
        parsed = JSON.parse(this.postQuantumVault.open(stored).toString('utf8'));
      } else if (stored?.format === WEB_STORE_FORMAT) {
        if (!this.encryptionKey) {
          throw new Error('WEB_CREDENTIAL_ENCRYPTION_KEY is required to open the legacy AES-encrypted web account store.');
        }
        const iv = Buffer.from(String(stored.iv || ''), 'base64');
        const tag = Buffer.from(String(stored.tag || ''), 'base64');
        const ciphertext = Buffer.from(String(stored.ciphertext || ''), 'base64');
        if (iv.length !== 12 || tag.length !== 16 || !ciphertext.length) {
          throw new Error('The legacy encrypted web account store has an invalid envelope.');
        }
        const decipher = createDecipheriv('aes-256-gcm', this.encryptionKey, iv);
        decipher.setAAD(WEB_STORE_AAD);
        decipher.setAuthTag(tag);
        parsed = JSON.parse(Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8'));
        migrateStore = Boolean(this.postQuantumVault);
      } else {
        migrateStore = Boolean(this.postQuantumVault || this.encryptionKey);
      }

      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed) || parsed.version !== 1 ||
          !parsed.users || typeof parsed.users !== 'object' || Array.isArray(parsed.users) ||
          !parsed.sessions || typeof parsed.sessions !== 'object' || Array.isArray(parsed.sessions)) {
        throw new Error('Unsupported web account database format.');
      }
      const storedBans = parsed.securityBans || {};
      if (typeof storedBans !== 'object' || Array.isArray(storedBans) ||
          (storedBans.ips !== undefined && (!storedBans.ips || typeof storedBans.ips !== 'object' || Array.isArray(storedBans.ips))) ||
          (storedBans.devices !== undefined && (!storedBans.devices || typeof storedBans.devices !== 'object' || Array.isArray(storedBans.devices)))) {
        throw new Error('The web account database contains an invalid security-ban registry.');
      }
      this.state = { ...parsed, securityBans: { ips: storedBans.ips || {}, devices: storedBans.devices || {} }, moneyJar: { challenges: parsed.moneyJar?.challenges || {}, entries: Array.isArray(parsed.moneyJar?.entries) ? parsed.moneyJar.entries : [] } };
      try { fs.chmodSync(this.filePath, 0o600); } catch { /* Host filesystem may not support POSIX modes. */ }
    } catch (error) {
      if (error.code !== 'ENOENT') {
        this.destroy();
        throw new Error('Could not read the private web account store: ' + error.message, { cause: error });
      }
    }
    if (migrateStore) this.save();
    this.removeExpiredSessions();
  }

  save() {
    const plaintext = Buffer.from(JSON.stringify(this.state, null, 2), 'utf8');
    let serialized = plaintext.toString('utf8');

    if (this.postQuantumVault) {
      serialized = JSON.stringify(this.postQuantumVault.seal(plaintext));
    } else if (this.encryptionKey) {
      const iv = randomBytes(12);
      const cipher = createCipheriv('aes-256-gcm', this.encryptionKey, iv);
      cipher.setAAD(WEB_STORE_AAD);
      const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
      serialized = JSON.stringify({
        format: WEB_STORE_FORMAT,
        iv: iv.toString('base64'),
        tag: cipher.getAuthTag().toString('base64'),
        ciphertext: ciphertext.toString('base64'),
      });
    }

    const temporary = this.filePath + '.' + process.pid + '.' + randomBytes(6).toString('hex') + '.tmp';
    const descriptor = fs.openSync(temporary, 'wx', 0o600);
    try {
      fs.writeFileSync(descriptor, serialized, 'utf8');
      fs.fsyncSync(descriptor);
    } finally {
      fs.closeSync(descriptor);
    }
    try {
      fs.renameSync(temporary, this.filePath);
      fs.chmodSync(this.filePath, 0o600);
    } catch (error) {
      try { fs.unlinkSync(temporary); } catch {}
      throw error;
    }
  }

  destroy() {
    this.encryptionKey?.fill(0);
    this.postQuantumVault?.destroy();
  }

  removeExpiredSessions(now = Date.now()) {
    let changed = false;
    for (const [key, session] of Object.entries(this.state.sessions)) {
      const lastSeenAt = Number(session?.lastSeenAt ?? session?.createdAt ?? 0);
      if (!session || Number(session.expiresAt) <= now || now - lastSeenAt > SESSION_IDLE_TTL_MS) {
        delete this.state.sessions[key];
        changed = true;
      }
    }
    if (changed) this.save();
  }

  getUser(discordId) {
    return this.state.users[String(discordId)] || null;
  }

  listUsers() {
    return Object.values(this.state.users || {});
  }


  getUserByUsername(username) {
    const normalized = String(username || '').trim().toLowerCase().replace(/^@/, '');
    if (!normalized) return null;
    const matches = Object.values(this.state.users).filter((user) => String(user.username || '').toLowerCase() === normalized);
    return matches.length === 1 ? matches[0] : null;
  }

  saveUser(user) {
    this.state.users[user.discordId] = {
      ...this.state.users[user.discordId],
      ...user,
    };
    this.save();
    return this.state.users[user.discordId];
  }

  async updateUser(discordId, updater) {
    const id = String(discordId || '');
    const existing = this.getUser(id) || { discordId: id };
    const patch = await updater({ ...existing });
    if (!patch || typeof patch !== 'object' || Array.isArray(patch)) throw new Error('A user update must return an account patch.');
    return this.saveUser({ ...patch, discordId: id });
  }

  getUserByLoginIdentifier(identifier) {
    const value = String(identifier || '').trim().toLowerCase().replace(/^@/, '');
    if (!value || value.length > 254) return null;
    const matches = Object.values(this.state.users).filter((user) =>
      String(user.username || '').toLowerCase() === value ||
      (user.emailVerified && String(user.email || '').toLowerCase() === value)
    );
    return matches.length === 1 ? matches[0] : null;
  }

  async createAuthChallenge({ challengeId, challenge, discordId, purpose, context = {}, expiresAtMs }) {
    const id = String(challengeId || '');
    const accountId = String(discordId || '');
    const value = String(challenge || '');
    const allowUnboundPasskeyAuthentication = String(purpose || '') === 'passkey_authentication' && !accountId;
    if (!/^[a-f0-9]{48}$/.test(id) ||
        (!/^\d{15,25}$/.test(accountId) && !allowUnboundPasskeyAuthentication) ||
        !/^[a-z_]{3,40}$/.test(String(purpose || '')) || value.length < 16 ||
        !Number.isSafeInteger(Number(expiresAtMs)) || Number(expiresAtMs) <= Date.now() ||
        Number(expiresAtMs) > Date.now() + 10 * 60_000) throw new Error('INVALID_AUTH_CHALLENGE');
    this.authChallenges.set(id, {
      challengeHash: digest(value), discordId: accountId, purpose: String(purpose),
      context, expiresAtMs: Number(expiresAtMs),
    });
    for (const [key, item] of this.authChallenges) if (item.expiresAtMs <= Date.now()) this.authChallenges.delete(key);
  }

  async takeAuthChallenge(challengeId, purpose, now = Date.now()) {
    const id = String(challengeId || '');
    const item = this.authChallenges.get(id);
    if (!item || item.purpose !== purpose || item.expiresAtMs <= now) {
      this.authChallenges.delete(id);
      return null;
    }
    this.authChallenges.delete(id);
    return { ...item };
  }

  async createMoneyJarChallenge(challenge) {
    const item = {
      challengeId: String(challenge?.challengeId || ''),
      tokenHash: String(challenge?.tokenHash || ''),
      generatorDiscordId: String(challenge?.generatorDiscordId || ''),
      generatorUsername: String(challenge?.generatorUsername || ''),
      generatorDisplayName: String(challenge?.generatorDisplayName || ''),
      amountCents: Number(challenge?.amountCents),
      createdAtMs: Number(challenge?.createdAtMs),
      expiresAtMs: Number(challenge?.expiresAtMs),
    };
    if (!/^[a-f0-9]{48}$/.test(item.challengeId) ||
        !/^[a-f0-9]{64}$/.test(item.tokenHash) ||
        !/^\d{15,25}$/.test(item.generatorDiscordId) ||
        !item.generatorUsername || item.generatorUsername.length > 64 ||
        !item.generatorDisplayName || item.generatorDisplayName.length > 96 ||
        !Number.isSafeInteger(item.amountCents) || item.amountCents < 1 ||
        !Number.isSafeInteger(item.createdAtMs) ||
        !Number.isSafeInteger(item.expiresAtMs) ||
        item.expiresAtMs <= item.createdAtMs ||
        item.expiresAtMs > item.createdAtMs + 5 * 60_000) {
      throw new Error('INVALID_MONEY_JAR_CHALLENGE');
    }
    const jar = this.state.moneyJar;
    for (const [id, saved] of Object.entries(jar.challenges)) {
      if (saved.generatorDiscordId === item.generatorDiscordId || saved.expiresAtMs <= Date.now()) {
        delete jar.challenges[id];
      }
    }
    jar.challenges[item.challengeId] = item;
    this.save();
  }

  async previewMoneyJarChallenge(tokenHash, now = Date.now()) {
    if (!/^[a-f0-9]{64}$/.test(String(tokenHash || ''))) return null;
    const challenge = Object.values(this.state.moneyJar.challenges)
      .find((item) => item.tokenHash === tokenHash && item.expiresAtMs > now);
    if (!challenge) return null;
    return {
      amountCents: challenge.amountCents,
      generatorUsername: challenge.generatorUsername,
      generatorDisplayName: challenge.generatorDisplayName,
      expiresAtMs: challenge.expiresAtMs,
    };
  }

  async approveMoneyJarChallenge({ tokenHash, approverDiscordId, approverUsername, approverDisplayName, now = Date.now() }) {
    const match = Object.entries(this.state.moneyJar.challenges)
      .find(([, item]) => item.tokenHash === tokenHash && item.expiresAtMs > now);
    if (!match) throw new Error('MONEY_JAR_CHALLENGE_INVALID_OR_EXPIRED');
    const [challengeId, challenge] = match;
    if (challenge.generatorDiscordId === String(approverDiscordId)) {
      throw new Error('MONEY_JAR_SELF_APPROVAL_NOT_ALLOWED');
    }
    delete this.state.moneyJar.challenges[challengeId];
    const entry = {
      entryId: randomBytes(16).toString('hex'),
      challengeId,
      amountCents: challenge.amountCents,
      generatorUsername: challenge.generatorUsername,
      generatorDisplayName: challenge.generatorDisplayName,
      verifiedByDiscordId: String(approverDiscordId),
      verifiedByUsername: String(approverUsername || '').slice(0, 64),
      verifiedByDisplayName: String(approverDisplayName || '').slice(0, 96),
      createdAtMs: now,
    };
    this.state.moneyJar.entries.push(entry);
    this.save();
    return entry;
  }

  async getMoneyJarSummary() {
    const entries = [...this.state.moneyJar.entries]
      .sort((left, right) => right.createdAtMs - left.createdAtMs)
      .slice(0, 100);
    const balanceCents = this.state.moneyJar.entries.reduce((total, item) => total + item.amountCents, 0);
    const memberTotals = new Map();
    for (const entry of this.state.moneyJar.entries) {
      const id = String(entry.verifiedByDiscordId || '');
      if (!/^\d{15,25}$/.test(id)) continue;
      memberTotals.set(id, (memberTotals.get(id) || 0) + Number(entry.amountCents || 0));
    }
    return { balanceCents, entryCount: this.state.moneyJar.entries.length, entries,
      memberTotals: [...memberTotals].map(([discordId, amountCents]) => ({ discordId, amountCents })) };
  }

  createSession(rawToken, discordId, now = Date.now()) {
    const accountId = String(discordId);
    const existing = Object.entries(this.state.sessions)
      .filter(([, session]) => String(session?.discordId) === accountId)
      .sort(([, left], [, right]) =>
        Number(left?.lastSeenAt ?? left?.createdAt ?? 0) -
        Number(right?.lastSeenAt ?? right?.createdAt ?? 0));

    while (existing.length >= MAX_WEB_SESSIONS_PER_ACCOUNT) {
      const [oldestHash] = existing.shift();
      delete this.state.sessions[oldestHash];
    }

    const tokenHash = digest(rawToken);
    this.state.sessions[tokenHash] = {
      discordId: accountId,
      createdAt: now,
      lastSeenAt: now,
      expiresAt: now + SESSION_TTL_MS,
    };
    this.save();
  }

  getUserForSession(rawToken, now = Date.now()) {
    if (!rawToken) return null;
    const tokenHash = digest(rawToken);
    const session = this.state.sessions[tokenHash];
    if (!session) return null;
    const lastSeenAt = Number(session.lastSeenAt ?? session.createdAt ?? 0);
    if (Number(session.expiresAt) <= now || now - lastSeenAt > SESSION_IDLE_TTL_MS) {
      delete this.state.sessions[tokenHash];
      this.save();
      return null;
    }
    if (now - lastSeenAt >= SESSION_TOUCH_INTERVAL_MS) {
      session.lastSeenAt = now;
      this.save();
    }
    return this.getUser(session.discordId);
  }

  deleteSession(rawToken) {
    if (!rawToken) return;
    const tokenHash = digest(rawToken);
    if (this.state.sessions[tokenHash]) {
      delete this.state.sessions[tokenHash];
      this.save();
    }
  }

  revokeSessions(discordId) {
    const accountId = String(discordId);
    let removed = 0;
    for (const [tokenHash, session] of Object.entries(this.state.sessions)) {
      if (String(session?.discordId) === accountId) {
        delete this.state.sessions[tokenHash];
        removed += 1;
      }
    }
    if (removed) this.save();
    return removed;
  }

  isAccessBanned({ ipHash = '', deviceHash = '' } = {}) {
    const bans = this.state.securityBans || { ips: {}, devices: {} };
    return Boolean((ipHash && bans.ips?.[ipHash]) || (deviceHash && bans.devices?.[deviceHash]));
  }

  addAccessBan({ ipHash = '', deviceHash = '', discordId = '', reason = 'access_not_granted' } = {}, now = Date.now()) {
    if (!ipHash && !deviceHash) return false;
    if (!this.state.securityBans) this.state.securityBans = { ips: {}, devices: {} };
    const record = { createdAt: now, discordId: String(discordId || '').slice(0, 25), reason: String(reason || 'access_not_granted').slice(0, 64) };
    if (ipHash) this.state.securityBans.ips[ipHash] = { ...record };
    if (deviceHash) this.state.securityBans.devices[deviceHash] = { ...record };
    this.save();
    return true;
  }

  getAccessBanCounts() {
    const bans = this.state.securityBans || { ips: {}, devices: {} };
    return { ips: Object.keys(bans.ips || {}).length, devices: Object.keys(bans.devices || {}).length };
  }

  removeAccessBans({ ipHash = '', deviceHash = '' } = {}) {
    const bans = this.state.securityBans || { ips: {}, devices: {} };
    let ips = 0;
    let devices = 0;
    if (ipHash && bans.ips?.[ipHash]) {
      delete bans.ips[ipHash];
      ips = 1;
    }
    if (deviceHash && bans.devices?.[deviceHash]) {
      delete bans.devices[deviceHash];
      devices = 1;
    }
    if (ips || devices) {
      this.state.securityBans = bans;
      this.save();
    }
    return { ips, devices };
  }

}
function authorizationUrl(config, state, verifier) {
  const challenge = createHash('sha256').update(verifier).digest('base64url');
  const url = new URL('https://discord.com/oauth2/authorize');
  url.searchParams.set('client_id', config.clientId);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('redirect_uri', config.redirectUri);
  url.searchParams.set('scope', 'identify email connections');
  url.searchParams.set('state', state);
  url.searchParams.set('code_challenge', challenge);
  url.searchParams.set('code_challenge_method', 'S256');
  return url.toString();
}


function verifiedXboxConnection(connections) {
  if (!Array.isArray(connections)) return null;
  const connection = connections.find((item) =>
    item && item.type === 'xbox' && item.verified === true && item.revoked !== true &&
    typeof item.name === 'string' && item.name.trim()
  );
  if (!connection) return null;
  return {
    id: String(connection.id || '').slice(0, 160),
    name: String(connection.name).trim().slice(0, 64),
    type: 'xbox',
    verified: true,
    revoked: false,
  };
}

function sendJson(response, status, payload, headers = {}) {
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...headers,
  });
  response.end(JSON.stringify(payload));
}

async function readActivityJsonBody(request, maxBytes = 8192) {
  const declaredLength = request.headers['content-length'];
  if (declaredLength !== undefined) {
    const textLength = String(declaredLength);
    if (!/^\d+$/.test(textLength) || !Number.isSafeInteger(Number(textLength))) {
      request.resume();
      throw new Error('INVALID_JSON');
    }
    if (Number(textLength) > maxBytes) {
      request.resume();
      throw new Error('REQUEST_BODY_TOO_LARGE');
    }
  }

  const chunks = [];
  return new Promise((resolve, reject) => {
    let size = 0;
    let settled = false;
    const cleanup = () => {
      request.removeListener('data', onData);
      request.removeListener('end', onEnd);
      request.removeListener('error', onError);
      request.removeListener('aborted', onAborted);
    };
    const fail = (error) => {
      if (settled) return;
      settled = true;
      cleanup();
      chunks.length = 0;
      request.resume();
      reject(error);
    };
    const onData = (chunk) => {
      const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      size += bytes.length;
      if (size > maxBytes) {
        fail(new Error('REQUEST_BODY_TOO_LARGE'));
        return;
      }
      chunks.push(bytes);
    };
    const onEnd = () => {
      if (settled) return;
      settled = true;
      cleanup();
      if (!size) {
        resolve({});
        return;
      }
      try {
        const decoded = new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks));
        const parsed = JSON.parse(decoded);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          throw new Error('JSON object required.');
        }
        resolve(parsed);
      } catch {
        reject(new Error('INVALID_JSON'));
      }
    };
    const onError = () => fail(new Error('INVALID_JSON'));
    const onAborted = () => fail(new Error('INVALID_JSON'));

    request.on('data', onData);
    request.once('end', onEnd);
    request.once('error', onError);
    request.once('aborted', onAborted);
  });
}

function activityBearer(request) {
  const header = String(request.headers.authorization || '');
  const match = header.match(/^Bearer\s+(.+)$/i);
  return match?.[1]?.trim() || '';
}

const ACTIVITY_CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "img-src 'self' data:",
  "media-src 'self' blob:",
  "connect-src 'self' https://font-cdn-hoster-mus-api.vercel.app",
  "font-src 'self' data: https://fonts.gstatic.com https://raw.githubusercontent.com https://font-cdn-hoster-mus-api.vercel.app",
  "frame-ancestors https://discord.com https://*.discord.com https://discordapp.com https://*.discordapp.com https://*.discordsays.com",
  "base-uri 'none'",
  "object-src 'none'",
  "form-action 'self'",
].join('; ');

function sendHtml(response, status, markup, headers = {}) {
  response.writeHead(status, {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-store',
    ...headers,
  });
  response.end(markup);
}

export function page(user, canLogin = true, message = '') {
  const statusMessage = String(message || '').trim();
  const statusMarkup = canLogin && statusMessage
    ? '<p class="login-status" role="status">' + escapeHtml(statusMessage) + '</p>'
    : '';
  const loginMarkup = canLogin
    ? '<a class="button discord-button" href="/auth/discord">' +
      '<img class="discord-icon" src="/assets/web/5abc27131b4da101245e010771dff1cdbefd7f38.svg" alt="" aria-hidden="true">' +
      '<span>Login with Discord</span></a>' +
      '<button id="hso-open-login" class="hso-open-login-link" type="button">Log in</button>' +
      '<div id="hso-login-overlay" class="hso-login-overlay" hidden aria-hidden="true">' +
      '<button class="hso-login-overlay-backdrop" type="button" data-hso-login-dismiss aria-label="Close login overlay"></button>' +
      '<section class="hso-login-dialog" role="dialog" aria-modal="true" aria-labelledby="hso-login-title">' +
      '<button id="hso-close-login" class="hso-login-close" type="button" aria-label="Close login">×</button>' +
      '<h1 id="hso-login-title" class="hso-login-title">Log In</h1>' +
      '<form id="hso-login-form" class="hso-login-form">' +
      '<label class="hso-login-field-label" id="hso-login-identifier-label"><span class="hso-login-label-row"><span class="hso-login-label-main" id="hso-login-identifier-label-text">Discord username or Email</span><span class="hso-login-label-error" id="hso-login-identifier-error"></span></span><input id="hso-login-identifier" type="text" autocomplete="username" maxlength="254" required></label>' +
      '<label class="hso-login-field-label" id="hso-login-password-label"><span class="hso-login-label-row"><span class="hso-login-label-main" id="hso-login-password-label-text">Password</span><span class="hso-login-label-error" id="hso-login-password-error"></span></span><input id="hso-login-password" type="password" autocomplete="current-password" maxlength="128" required></label>' +
      '<button class="button hso-password-login hso-login-action" type="submit" aria-label="Sign in"><span class="hso-login-button-label" id="hso-password-login-label">Sign in</span><span class="hso-login-dots" aria-hidden="true"><i class="hso-login-dot"></i><i class="hso-login-dot"></i><i class="hso-login-dot"></i></span><span class="hso-login-failure-mark" aria-hidden="true">×</span></button>' +
      '<button class="button hso-passkey-login hso-login-action" id="hso-passkey-login" type="button" aria-label="Sign in with passkey"><span class="material-symbols-outlined hso-passkey-icon" aria-hidden="true">passkey</span><span class="hso-passkey-label" id="hso-passkey-login-label">Sign in with passkey</span><span class="hso-login-dots" aria-hidden="true"><i class="hso-login-dot"></i><i class="hso-login-dot"></i><i class="hso-login-dot"></i></span></button>' +
      '<div id="hso-login-totp" hidden><label>Authenticator or recovery code<input id="hso-login-totp-code" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="24"></label><button class="button hso-password-login" id="hso-login-totp-submit" type="button">Verify</button></div>' +
      '<p id="hso-login-status" class="login-status" role="status" aria-live="polite"></p></form>' +
      '</section></div>'
    : '<p class="login-unavailable" role="status">' +
      escapeHtml(statusMessage || 'Discord sign-in is temporarily unavailable. Please try again later.') +
      '</p>';
  const content = user
    ? '<section class="account" aria-label="Signed-in Discord account"><div class="avatar">' +
      (user.avatarUrl ? '<img src="' + escapeHtml(user.avatarUrl) + '" alt="">' :
        escapeHtml(String(user.globalName || user.username || 'H').slice(0, 1).toUpperCase())) +
      '</div><div class="account-text"><strong>' + escapeHtml(user.globalName || user.username) +
      '</strong><span>@' + escapeHtml(user.username || '') + '</span></div></section>' +
      '<form method="post" action="/auth/logout"><button class="secondary" type="submit">Sign out</button></form>'
    : '<section class="login-container" aria-label="Discord sign-in">' + statusMarkup + loginMarkup + '</section>';

  return '<!doctype html><html lang="en"><head><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width, initial-scale=1">' +
    '<meta name="theme-color" content="#101014"><link rel="icon" href="/favicon.svg?v=hso-app-icon"><title>HSoCrack</title>' +
    '<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>' +
    '<link href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@20..48,400,0,0" rel="stylesheet">' +
    '<style>' +
    ':root{color-scheme:dark;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;background:#101014;color:#f5f5f7}' +
    '*{box-sizing:border-box}html,body{width:100%;height:100%;margin:0;overflow:hidden}body{height:100vh;height:100dvh;min-height:0;display:grid;place-items:center;padding:0;background-color:#101014;background-image:url("/assets/web/d8680b1c1576ecc8.svg");background-position:center;background-size:cover;background-repeat:no-repeat;background-attachment:fixed}' +
    'main{width:100%;height:100%;min-height:0;display:grid;place-items:center;padding:0}' +
    '@font-face{font-family:"ABC Ginto Discord Nord";src:url("/assets/web/67110b10efb84547ce5e8ef7_ABCGintoDiscordNord-Bold.woff2") format("woff2");font-style:normal;font-weight:700;font-display:swap}' +
    '.button,button{display:inline-flex;align-items:center;justify-content:center;gap:12px;min-height:50px;padding:0 20px;border:0;border-radius:13px;color:#fff;font:600 14px -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;text-decoration:none;cursor:pointer}' +
    '.button.discord-button{position:relative;isolation:isolate;display:inline-flex;align-items:center;justify-content:center;gap:12px;width:min(264px,calc(100vw - 40px));min-height:54px;padding:0 22px;border:1px solid rgba(255,255,255,.16);border-radius:12px;background:#5865f2;box-shadow:0 2px 5px rgba(0,0,0,.24),inset 0 1px 0 rgba(255,255,255,.13);font-family:"ABC Ginto Discord Nord","gg sans","Noto Sans","Helvetica Neue",Arial,sans-serif;font-size:15px;font-weight:700;line-height:1;letter-spacing:-.01em;transition:background-color .3s ease,box-shadow .3s ease,transform .3s ease}.button.discord-button::before{position:absolute;z-index:-1;inset:-7px;border-radius:inherit;background:#5865f2;filter:blur(13px);opacity:0;transform:scale(.92);transition:opacity .36s cubic-bezier(.2,.7,.2,1),transform .36s cubic-bezier(.2,.7,.2,1);pointer-events:none;content:""}.button.discord-button:hover::before,.button.discord-button:focus-visible::before{opacity:.82;transform:scale(1)}.button.discord-button span{white-space:nowrap}.button.discord-button:hover{background:#5865f2;box-shadow:0 0 0 1px rgba(88,101,242,.34),0 0 16px rgba(88,101,242,.62),0 0 34px rgba(88,101,242,.38),inset 0 1px 0 rgba(255,255,255,.13);transform:translateY(-1px)}.button.discord-button:active{background:#3c46ad;box-shadow:0 2px 5px rgba(0,0,0,.22);transform:translateY(0) scale(.985)}.button.discord-button:focus-visible{outline:3px solid rgba(255,255,255,.92);outline-offset:4px}.discord-icon{display:block;width:24px;height:auto;flex:0 0 24px;object-fit:contain}@media(prefers-reduced-motion:reduce){.button.discord-button,.button.discord-button::before{transition:none}}' +
    '.secondary{background:rgba(255,255,255,.12)}.secondary:hover{background:rgba(255,255,255,.2)}' +
    '.login-container{display:grid;justify-items:center;gap:9px;padding:24px}.login-status,.login-unavailable{max-width:min(520px,calc(100vw - 48px));margin:0;color:#d7d7df;text-align:center;font-size:13px;line-height:1.6}.login-unavailable{color:#b9b9c6}' +
    '.hso-open-login-link{display:inline-flex;align-items:center;justify-content:center;min-height:0;padding:4px 8px;border:0;border-radius:8px;background:transparent;color:rgba(245,247,255,.86);font:600 13px/1.4 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;letter-spacing:.01em;text-decoration:none;text-underline-offset:4px;cursor:pointer;transition:color .2s ease,text-decoration-color .2s ease}.hso-open-login-link:hover{color:#fff;text-decoration:underline}.hso-open-login-link:focus-visible,.hso-login-close:focus-visible{outline:2px solid rgba(255,255,255,.95);outline-offset:4px}' +
    '.hso-login-overlay[hidden]{display:none!important}.hso-login-overlay{position:fixed;inset:0;z-index:100;display:grid;place-items:center;padding:20px;opacity:0;visibility:hidden;transition:opacity .22s ease,visibility .22s ease}.hso-login-overlay.is-open{opacity:1;visibility:visible}.hso-login-overlay-backdrop{position:absolute;inset:0;width:100%;height:100%;min-height:0;padding:0;border:0;border-radius:0;background:rgba(4,9,18,.55);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);cursor:default}.hso-login-dialog{position:relative;z-index:1;width:min(450px,100%);max-height:min(90dvh,760px);overflow-y:auto;padding:30px 26px 26px;display:grid;justify-items:center;gap:15px;border:1px solid rgba(232,243,255,.34);border-radius:28px;background:linear-gradient(145deg,rgba(235,246,255,.2),rgba(91,126,169,.1) 36%,rgba(8,18,34,.86) 100%);color:#f6f9ff;backdrop-filter:blur(34px) saturate(190%);-webkit-backdrop-filter:blur(34px) saturate(190%);box-shadow:0 32px 100px rgba(0,0,0,.52),inset 1.5px 1.5px 2px rgba(255,255,255,.62),inset 0 -2px 8px rgba(2,9,20,.25);opacity:0;transform:translateY(12px) scale(.975);transition:opacity .22s ease,transform .32s cubic-bezier(.2,.8,.2,1)}.hso-login-overlay.is-open .hso-login-dialog{opacity:1;transform:translateY(0) scale(1)}.hso-login-title{margin:0 0 2px;color:#fff;font-family:"ABC Ginto Discord Nord","gg sans","Noto Sans","Helvetica Neue",Arial,sans-serif;font-size:22px;font-weight:750;letter-spacing:-.035em}.hso-login-close{position:absolute;top:13px;right:14px;width:36px;height:36px;min-height:36px;padding:0;display:grid;place-items:center;border:0;border-radius:10px;background:transparent;color:#fff;font:400 23px/1 system-ui,sans-serif;cursor:pointer;transition:background .2s ease,transform .2s ease}.hso-login-close:hover{background:rgba(255,255,255,.09);transform:scale(1.05)}.hso-login-overlay .hso-login-form{width:100%;max-width:360px}@media(max-width:480px){.hso-login-overlay{padding:12px}.hso-login-dialog{padding:27px 17px 20px;border-radius:22px}.hso-login-title{font-size:20px}}@media(prefers-reduced-motion:reduce){.hso-open-login-link,.hso-login-overlay,.hso-login-dialog,.hso-login-close{transition:none}}' +
    '.account{display:flex;align-items:center;gap:14px}.avatar{width:48px;height:48px;display:grid;place-items:center;overflow:hidden;border-radius:50%;background:#34343d;color:white;font-size:20px;font-weight:700}.avatar img{width:100%;height:100%;object-fit:cover}.account-text{display:grid;gap:5px}.account-text strong{font-size:15px}.account-text span{color:#aaaab4;font-size:12px}form{margin:18px 0 0}' +
    '.hso-login-form{width:min(360px,calc(100vw - 36px));display:grid;gap:10px;margin:0;padding:0;border:0;border-radius:0;background:transparent;backdrop-filter:none;-webkit-backdrop-filter:none}.hso-login-form label,.hso-security-form label{display:grid;gap:6px;color:rgba(240,244,255,.8);font-size:11px;font-weight:650}.hso-login-form input{width:100%;min-width:0;min-height:40px;padding:0 11px;border:0;border-radius:10px;background:rgba(2,7,17,.56);color:#fff;font:500 13px inherit}.hso-security-form input{width:100%;min-width:0;min-height:40px;padding:0 11px;border:1px solid rgba(255,255,255,.18);border-radius:10px;background:rgba(2,7,17,.56);color:#fff;font:500 13px inherit}.hso-login-form input:focus-visible{outline:2px solid rgba(255,255,255,.78);outline-offset:2px}.hso-login-form button{width:100%;min-height:42px;border:0;border-radius:10px;background:rgba(255,255,255,.1);color:#fff;font-weight:700}.hso-login-form button:disabled{opacity:.5}.hso-login-form .hso-password-login{background:#5865f2}.hso-password-login.is-error{animation:hso-password-error-flash 3s ease forwards}@keyframes hso-password-error-flash{0%,100%{background-color:#5865f2}20%,87%{background-color:#e23d4e}}.hso-login-form .hso-passkey-login{background:rgba(255,255,255,.1)}.hso-login-form .hso-passkey-login{display:flex;align-items:center;justify-content:center;gap:9px}.hso-passkey-icon{display:inline-flex;align-items:center;justify-content:center;flex:0 0 auto;font-family:"Material Symbols Outlined";font-size:20px;font-weight:400;font-style:normal;line-height:1;letter-spacing:normal;text-transform:none;white-space:nowrap;direction:ltr;-webkit-font-feature-settings:"liga";-webkit-font-smoothing:antialiased;font-variation-settings:"FILL" 0,"wght" 400,"GRAD" 0,"opsz" 20}' +
    '.hso-login-field-label{min-width:0;transition:color .4s ease}.hso-login-label-row{display:flex;align-items:baseline;flex-wrap:wrap;column-gap:0;row-gap:2px;min-height:14px}.hso-login-label-main{color:rgba(240,244,255,.8);transition:color .42s ease}.hso-login-field-label.is-invalid .hso-login-label-main{color:#ff6877}.hso-login-label-error{display:inline-flex;color:#ff6877;white-space:pre}.hso-login-field-error-letter{display:inline-block;opacity:0;transform:translateY(4px) scale(.72);animation:hso-login-field-error-in .28s cubic-bezier(.16,.84,.24,1) forwards;animation-delay:var(--letter-delay,0ms)}@keyframes hso-login-field-error-in{to{opacity:1;transform:translateY(0) scale(1)}}.hso-login-field-label.is-invalid input{box-shadow:inset 0 0 0 1px rgba(255,104,119,.52)}' +
    '.hso-login-action{position:relative;overflow:hidden;isolation:isolate}.hso-login-button-label{display:inline-flex;align-items:center;justify-content:center;white-space:pre}.hso-login-letter{display:inline-block;transform-origin:center;will-change:opacity,transform}.hso-login-dots{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;gap:5px;opacity:0;pointer-events:none}.hso-login-dot{width:5px;height:5px;flex:0 0 5px;border-radius:50%;background:currentColor;opacity:0;transform:translateX(-7px) scale(.25)}.hso-login-action.is-loading .hso-login-dots{opacity:1}.hso-login-action.is-loading .hso-login-dot{animation:hso-login-dot-entry .32s cubic-bezier(.18,.82,.24,1) forwards,hso-login-dot-pulse .86s ease-in-out infinite;animation-delay:var(--dot-delay,0ms),calc(var(--dot-delay,0ms) + .34s)}@keyframes hso-login-dot-entry{to{opacity:1;transform:translateX(0) scale(1)}}@keyframes hso-login-dot-pulse{0%,100%{scale:.88}50%{scale:1.22}}.hso-password-login .hso-login-dot:nth-child(1){--dot-delay:0ms}.hso-password-login .hso-login-dot:nth-child(2){--dot-delay:90ms}.hso-password-login .hso-login-dot:nth-child(3){--dot-delay:180ms}.hso-password-login.is-loading:disabled{opacity:1}.hso-password-login.is-loading .hso-login-button-label .hso-login-letter{animation:hso-login-letter-out .3s ease forwards;animation-delay:var(--letter-delay,0ms)}@keyframes hso-login-letter-out{to{opacity:0;transform:translateX(-5px) scale(.42);filter:blur(1.5px)}}.hso-login-failure-mark{position:absolute;inset:0;display:grid;place-items:center;opacity:0;transform:translateY(12px) scale(.72);pointer-events:none;color:#fff;font-size:22px;font-weight:500;line-height:1}.hso-password-login.is-error .hso-login-button-label{opacity:0}.hso-password-login.is-error .hso-login-dots .hso-login-dot{animation:hso-login-dots-rise .28s ease forwards}@keyframes hso-login-dots-rise{to{opacity:0;transform:translateY(-13px) scale(.45)}}.hso-password-login.is-error .hso-login-failure-mark{animation:hso-login-x-rise .32s cubic-bezier(.16,.84,.24,1) forwards}@keyframes hso-login-x-rise{to{opacity:1;transform:translateY(0) scale(1)}}' +
    '.hso-passkey-login{position:relative}.hso-passkey-login .hso-passkey-icon{position:absolute;z-index:1;left:calc(50% - 86px);top:50%;transform:translateY(-50%);transition:left .48s cubic-bezier(.18,.82,.22,1)}.hso-passkey-label{position:absolute;z-index:1;left:calc(50% - 58px);top:50%;display:inline-flex;align-items:center;white-space:pre;transform:translateY(-50%)}.hso-passkey-login.is-loading .hso-passkey-icon{left:calc(50% - 30px)}.hso-passkey-login.is-loading .hso-passkey-label .hso-login-letter{animation:hso-passkey-label-out .28s ease forwards;animation-delay:var(--letter-delay,0ms)}@keyframes hso-passkey-label-out{to{opacity:0;transform:translateX(7px) scale(.45);filter:blur(1.5px)}}.hso-passkey-login .hso-login-dots{left:calc(50% + 5px);right:auto;top:50%;bottom:auto;width:auto;height:auto;transform:translateY(-50%);justify-content:flex-start;gap:5px}.hso-passkey-login .hso-login-dot:nth-child(1){--dot-delay:0ms}.hso-passkey-login .hso-login-dot:nth-child(2){--dot-delay:85ms}.hso-passkey-login .hso-login-dot:nth-child(3){--dot-delay:170ms}.hso-passkey-login.is-loading .hso-login-dots{opacity:1}.hso-passkey-login.is-loading .hso-login-dot{animation:hso-login-dot-entry .32s cubic-bezier(.18,.82,.24,1) forwards,hso-login-dot-pulse .86s ease-in-out infinite;animation-delay:var(--dot-delay,0ms),calc(var(--dot-delay,0ms) + .34s)}.hso-passkey-login:disabled{opacity:1}.hso-login-form input[aria-invalid="true"]{box-shadow:inset 0 0 0 1px rgba(255,104,119,.52)}' +
    '@media(prefers-reduced-motion:reduce){.hso-login-action,.hso-login-letter,.hso-login-field-error-letter,.hso-login-dot,.hso-passkey-icon,.hso-login-failure-mark{animation:none!important;transition:none!important}.hso-login-field-error-letter{opacity:1;transform:none}.hso-login-action.is-loading .hso-login-dots{opacity:1}.hso-login-action.is-loading .hso-login-dot{opacity:1;transform:none}.hso-password-login.is-loading .hso-login-button-label{opacity:0}.hso-passkey-login.is-loading .hso-passkey-label .hso-login-letter{opacity:0}.hso-password-login.is-error .hso-login-failure-mark{opacity:1;transform:none}}' +
    '</style></head><body><main>' + content + '<script src="/assets/web/security.js?v=security-login-field-transitions-20261229-r5"></script></main></body></html>';
}


const ACCOUNT_CUSTOMIZATION_STYLES = String.raw`/* Account Center appearance customization */
.hso-security-form{display:grid;gap:10px;margin:14px 0 0}
.hso-security-form label,.hso-security-name-field{display:grid;gap:6px;color:rgba(235,243,255,.78);font-size:11px;font-weight:650}
.hso-security-form input,.hso-security-name-field input{width:100%;min-width:0;min-height:40px;padding:0 11px;border:1px solid rgba(231,242,255,.2);border-radius:10px;background:rgba(3,10,22,.42);color:#fff;font:500 13px inherit}
.hso-security-form input:focus,.hso-security-name-field input:focus{outline:2px solid rgba(181,215,255,.62);outline-offset:2px}
.hso-security-form button{justify-self:start}
.hso-security-name-field{margin:13px 0}
.hso-passkey-list{display:grid;gap:8px;margin:13px 0;padding:0;list-style:none}
.hso-passkey-list li{display:flex;align-items:center;justify-content:space-between;gap:12px;min-width:0;padding:10px 11px;border:1px solid rgba(231,242,255,.12);border-radius:11px;background:rgba(255,255,255,.035)}
.hso-passkey-list li>span{display:grid;gap:3px;min-width:0}
.hso-passkey-list strong{overflow:hidden;color:rgba(248,251,255,.92);font-size:12px;text-overflow:ellipsis}
.hso-passkey-list small{color:rgba(224,236,252,.56);font-size:10px}
.hso-totp-qr{display:block;width:min(220px,100%);height:auto;margin:14px auto;padding:8px;border-radius:13px;background:#fff}
.hso-totp-secret{display:block;max-width:100%;margin:10px 0;padding:10px;border:1px solid rgba(231,242,255,.16);border-radius:9px;background:rgba(3,10,22,.45);color:#fff;overflow-wrap:anywhere;white-space:normal}
#hso-totp-recovery pre{max-height:220px;overflow:auto;padding:12px;border-radius:10px;background:rgba(3,10,22,.56);color:#fff;font-size:12px;line-height:1.8;white-space:pre-wrap;user-select:all}
body.dashboard-page{background-color:var(--hso-background-color,#0e1729);background-attachment:fixed;font-family:var(--hso-site-font,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif);transition:background-color .42s ease}
body.dashboard-page.heatwave-fallback[data-hso-background="heatwave"]{background-color:var(--hso-background-color,#0b1220);}
body.dashboard-page *{font-family:var(--hso-site-font,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif)!important}
#heatwave-canvas{transition:opacity .45s ease,filter .45s ease}
body[data-hso-background="heatwave"][data-hso-custom-background="true"] #heatwave-canvas{opacity:.22}
body[data-hso-background="heatwave"][data-hso-custom-background="true"].heatwave-fallback #heatwave-canvas{opacity:.08}
body[data-hso-background]:not([data-hso-background="heatwave"]) #heatwave-canvas{opacity:0!important}
body.hso-theme-changing .dashboard-topbar,body.hso-theme-changing .dashboard-card,body.hso-theme-changing .account-modal,body.hso-theme-changing .account-detail-card,body.hso-theme-changing .account-tab,body.hso-theme-changing .dashboard-account-trigger{animation:hso-theme-arrive .58s cubic-bezier(.2,.8,.2,1) both}
@keyframes hso-theme-arrive{0%{filter:saturate(.72)}45%{filter:saturate(1.18)}100%{filter:saturate(1)}}
.customization-group{margin:0 0 23px}.customization-group+.customization-group{padding-top:20px;border-top:1px solid rgba(225,236,252,.12)}
.customization-group-heading{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:0 0 10px}.customization-group-heading h4{margin:0;color:#f8fbff;font-size:13px;font-weight:720;letter-spacing:-.01em}

.customization-theme-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:11px}
.customization-theme-choice{min-width:0;min-height:78px;padding:9px;display:grid;grid-template-columns:76px minmax(0,1fr);align-items:center;gap:11px;border:1px solid rgba(231,242,255,.16);border-radius:16px;background:rgba(255,255,255,.045);color:#f6f8ff;text-align:left;cursor:pointer;transition:transform .22s ease,border-color .22s ease,background .22s ease,box-shadow .22s ease}
.customization-theme-choice:hover{transform:translateY(-2px);border-color:rgba(208,229,255,.4);background:rgba(255,255,255,.085)}.customization-theme-choice[aria-pressed="true"]{border-color:rgba(174,211,255,.74);background:rgba(148,193,255,.13);box-shadow:0 0 0 2px rgba(142,190,255,.14),0 9px 24px rgba(0,0,0,.16)}
.customization-theme-choice:focus-visible,.customization-control:focus-visible,.customization-reset:focus-visible{outline:2px solid rgba(204,229,255,.95);outline-offset:3px}
.customization-theme-copy{min-width:0;display:grid;gap:4px}.customization-theme-copy strong{display:block;overflow-wrap:anywhere;font-size:11px;font-weight:720;line-height:1.3}.customization-theme-copy small{display:block;color:rgba(226,237,251,.57);font-size:9px;line-height:1.4}
.customization-theme-preview{position:relative;display:block;width:76px;height:54px;overflow:hidden;border:1px solid rgba(255,255,255,.2);border-radius:11px;background:#26364c;box-shadow:inset 0 1px 2px rgba(255,255,255,.22)}
.customization-theme-preview:before{content:"";position:absolute;left:7px;right:7px;top:7px;height:9px;border-radius:6px;background:rgba(255,255,255,.46)}.customization-theme-preview:after{content:"";position:absolute;left:7px;right:23px;bottom:7px;height:20px;border-radius:6px;background:rgba(255,255,255,.22);box-shadow:31px 0 0 -5px rgba(255,255,255,.14)}
.preview-liquid-glass{background:linear-gradient(145deg,#354b70,#10192e 68%,#7da3c9)}.preview-dorfic{background:linear-gradient(135deg,#f7f8f9 0 53%,#ff6500 53% 63%,#3d4853 63% 76%,#d62828 76% 83%,#f7f8f9 83%)}.preview-dorfic{background:linear-gradient(135deg,#fff 0%,#f0f2f5 58%,#ff6a00 59%,#e52521 100%)}.preview-material-3{background:linear-gradient(145deg,#2e344b,#191d2b)}.preview-frutiger-aero{background:radial-gradient(circle at 72% 25%,#fff 0 3%,transparent 4%),linear-gradient(145deg,#64d5f8,#0c6cba 55%,#b8f4ff)}.preview-y2k{background:linear-gradient(135deg,#f2a7df,#52577e 45%,#e5e8fa 55%,#7b5caa)}.preview-aqua{background:linear-gradient(180deg,#d7f8ff,#3b9dd2 48%,#1760a0)}.preview-material-3-glass{background:linear-gradient(145deg,rgba(199,220,255,.8),rgba(42,72,118,.95)),linear-gradient(45deg,#253959,#6f90bf)}.preview-fluent{background:linear-gradient(135deg,#7fa6ce,#334b6a 58%,#1b2739)}.preview-neumorphism{background:linear-gradient(145deg,#42546d,#243349)}.preview-minimal{background:linear-gradient(145deg,#252b35,#111720)}.preview-cyberpunk{background:linear-gradient(135deg,#21203d,#152c42 55%,#6b285e)}.preview-retro-terminal{background:linear-gradient(145deg,#071e19,#0b3327 65%,#0e5c39)}
.customization-controls{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:13px}.customization-field{min-width:0;display:grid;align-content:start;gap:7px;color:rgba(238,245,255,.83);font-size:11px;font-weight:650}
.customization-switch-row{position:relative;grid-column:1/-1;min-width:0;min-height:58px;padding:10px 12px;display:flex;align-items:center;justify-content:space-between;gap:14px;border:1px solid rgba(231,242,255,.17);border-radius:13px;background:rgba(255,255,255,.045);color:rgba(238,245,255,.9);cursor:pointer;transition:background .2s ease,border-color .2s ease}
.customization-switch-row:hover{background:rgba(255,255,255,.075);border-color:rgba(221,237,255,.34)}
.customization-switch-copy{min-width:0;display:grid;gap:4px}
.customization-switch-copy strong{font-size:11px;font-weight:700;line-height:1.35}
.customization-switch-copy small{color:rgba(226,237,251,.56);font-size:9px;font-weight:500;line-height:1.45}
.customization-switch-input{position:absolute;width:1px;height:1px;opacity:0;pointer-events:none}
.customization-switch-track{position:relative;width:44px;height:26px;flex:0 0 44px;border:1px solid rgba(231,242,255,.2);border-radius:999px;background:rgba(9,18,31,.56);box-shadow:inset 0 1px 3px rgba(0,0,0,.2);transition:background .22s ease,border-color .22s ease,box-shadow .22s ease}
.customization-switch-track:after{content:"";position:absolute;top:3px;left:3px;width:18px;height:18px;border-radius:50%;background:linear-gradient(145deg,#fff,#d8e5f5);box-shadow:0 1px 4px rgba(0,0,0,.32);transition:transform .22s cubic-bezier(.2,.8,.2,1)}
.customization-switch-input:checked+.customization-switch-track{background:var(--hso-theme-accent,var(--hso-theme-accent-strong,#6f9ed5));border-color:var(--hso-theme-accent-strong,rgba(190,220,255,.7));box-shadow:inset 0 0 0 1px rgba(255,255,255,.12)}
.customization-switch-input:checked+.customization-switch-track:after{transform:translateX(18px)}
.customization-switch-input:focus-visible+.customization-switch-track{outline:2px solid var(--hso-theme-accent-strong,#c5ddff);outline-offset:3px}
.customization-field input[type="color"]{width:100%;height:43px;padding:4px;border:1px solid rgba(231,242,255,.2);border-radius:12px;background:rgba(255,255,255,.075);cursor:pointer}
.customization-control{width:100%;min-width:0;height:43px;padding:0 11px;border:1px solid rgba(231,242,255,.2);border-radius:12px;background:rgba(7,15,28,.42);color:#f8fbff;font-size:12px;font-weight:500}.customization-control option{background:#172236;color:#fff}
.customization-file-field{grid-column:1/-1}.customization-file-input{width:100%;min-width:0;color:rgba(238,245,255,.72);font-size:11px}.customization-file-input::file-selector-button{min-height:36px;margin-right:10px;padding:0 12px;border:1px solid rgba(231,242,255,.2);border-radius:10px;background:rgba(255,255,255,.1);color:#f8fbff;font-size:11px;font-weight:650;cursor:pointer}
.customization-actions{display:flex;align-items:center;flex-wrap:wrap;gap:10px;margin-top:12px}.customization-reset{min-height:36px;padding:0 12px;border:1px solid rgba(231,242,255,.2);border-radius:11px;background:rgba(255,255,255,.07);color:#f6f8ff;font-size:11px;font-weight:650;cursor:pointer;transition:background .2s ease,transform .2s ease}.customization-reset:hover{background:rgba(255,255,255,.14);transform:translateY(-1px)}
.customization-status{min-height:17px;margin:11px 0 0;color:rgba(199,227,255,.76);font-size:10px;line-height:1.5}

/* Material 3 */
body[data-hso-theme="material-3"] .dashboard-topbar,body[data-hso-theme="material-3"] .dashboard-card,body[data-hso-theme="material-3"] .account-modal,body[data-hso-theme="material-3"] .account-detail-card{border-color:rgba(204,211,236,.16);border-radius:26px;background:#202536;backdrop-filter:none;-webkit-backdrop-filter:none;box-shadow:0 8px 22px rgba(0,0,0,.2)}
body[data-hso-theme="material-3"] .dashboard-topbar:before,body[data-hso-theme="material-3"] .dashboard-topbar:after,body[data-hso-theme="material-3"] .account-modal:before,body[data-hso-theme="material-3"] .account-detail-card:before{display:none}
body[data-hso-theme="material-3"] .account-tab[aria-selected="true"],body[data-hso-theme="material-3"] .grades-button.primary{border-color:transparent;background:#d2c7ff;color:#271f42;box-shadow:none}body[data-hso-theme="material-3"] .account-tab{border-radius:999px}
body[data-hso-theme="material-3"] .dashboard-card{transition:background-color .25s ease,transform .2s ease,box-shadow .25s ease}body[data-hso-theme="material-3"] .dashboard-card:hover{transform:translateY(-2px);box-shadow:0 12px 26px rgba(0,0,0,.24)}

/* Frutiger Aero */
body[data-hso-theme="frutiger-aero"] .dashboard-topbar,body[data-hso-theme="frutiger-aero"] .dashboard-card,body[data-hso-theme="frutiger-aero"] .account-modal,body[data-hso-theme="frutiger-aero"] .account-detail-card{border-color:rgba(202,246,255,.48);border-radius:30px;background:linear-gradient(145deg,rgba(190,243,255,.24),rgba(39,148,207,.16) 42%,rgba(10,54,104,.48));backdrop-filter:blur(28px) saturate(205%);-webkit-backdrop-filter:blur(28px) saturate(205%);box-shadow:0 24px 56px rgba(0,42,100,.28),inset 1px 1px 2px rgba(255,255,255,.7),inset 0 -2px 8px rgba(4,80,135,.18)}
body[data-hso-theme="frutiger-aero"] .dashboard-topbar:before,body[data-hso-theme="frutiger-aero"] .dashboard-card:before{background:linear-gradient(115deg,rgba(255,255,255,.34),transparent 36%,rgba(110,220,255,.12))}
body[data-hso-theme="frutiger-aero"] .account-tab[aria-selected="true"]{background:linear-gradient(110deg,rgba(164,239,255,.38),rgba(255,255,255,.15));border-color:rgba(191,244,255,.5);box-shadow:0 0 20px rgba(87,202,255,.24)}
body[data-hso-theme="frutiger-aero"] .dashboard-card:hover,body[data-hso-theme="frutiger-aero"] .account-detail-card:hover{transform:translateY(-3px);box-shadow:0 28px 60px rgba(0,74,140,.34),inset 1px 1px 2px rgba(255,255,255,.74)}
body[data-hso-theme="frutiger-aero"] .dashboard-app-icon{border-radius:17px;background:linear-gradient(145deg,#e9ffff,#59c4ee 54%,#167ab7);box-shadow:0 0 22px rgba(105,221,255,.46),inset 1px 1px 2px #fff}

/* Y2K chrome */
body[data-hso-theme="y2k"] .dashboard-topbar,body[data-hso-theme="y2k"] .dashboard-card,body[data-hso-theme="y2k"] .account-modal,body[data-hso-theme="y2k"] .account-detail-card{border-color:rgba(236,226,255,.44);border-radius:22px;background:linear-gradient(135deg,rgba(255,255,255,.2),rgba(132,113,164,.18) 25%,rgba(38,34,60,.86) 55%,rgba(221,223,255,.16));box-shadow:0 18px 50px rgba(12,7,31,.38),inset 0 1px 1px rgba(255,255,255,.8),inset 0 -2px 5px rgba(10,8,23,.38);backdrop-filter:blur(22px) saturate(165%);-webkit-backdrop-filter:blur(22px) saturate(165%)}
body[data-hso-theme="y2k"] .dashboard-topbar:before,body[data-hso-theme="y2k"] .dashboard-card:before{background:linear-gradient(115deg,rgba(255,255,255,.3),transparent 28%,rgba(230,202,255,.14) 72%,rgba(255,255,255,.2))}
body[data-hso-theme="y2k"] .account-tab[aria-selected="true"]{background:linear-gradient(135deg,#f3d7ff,#a9caff 46%,#d4faff);color:#271d40;border-color:#fff;box-shadow:0 0 20px rgba(211,174,255,.4)}
body[data-hso-theme="y2k"] .dashboard-card:hover{transform:perspective(700px) rotateX(1deg) translateY(-2px)}
body[data-hso-theme="y2k"] .dashboard-app-icon{border-radius:12px;background:linear-gradient(145deg,#fff,#9da9c9 38%,#525b7a 53%,#f4e6ff 72%,#8c72ba);color:#22233d;text-shadow:0 1px #fff}

/* Aqua */
body[data-hso-theme="aqua"] .dashboard-topbar,body[data-hso-theme="aqua"] .dashboard-card,body[data-hso-theme="aqua"] .account-modal,body[data-hso-theme="aqua"] .account-detail-card{border:1px solid rgba(215,246,255,.58);border-radius:23px;background:linear-gradient(180deg,rgba(213,246,255,.2),rgba(88,177,224,.15) 17%,rgba(11,61,111,.58) 50%,rgba(4,36,77,.72));box-shadow:0 16px 40px rgba(0,31,75,.34),inset 0 1px 1px rgba(255,255,255,.78),inset 0 -2px 4px rgba(0,20,55,.5);backdrop-filter:blur(25px) saturate(175%);-webkit-backdrop-filter:blur(25px) saturate(175%)}
body[data-hso-theme="aqua"] .account-tab[aria-selected="true"]{background:linear-gradient(180deg,#f0fdff,#8ad9f6 42%,#2589c5);border-color:#e4fbff;color:#06345a;box-shadow:0 5px 14px rgba(0,18,56,.24),inset 0 1px 1px #fff}
body[data-hso-theme="aqua"] .dashboard-card:hover{transform:translateY(-2px);box-shadow:0 20px 44px rgba(0,43,94,.42),inset 0 1px 1px #fff}

/* Material 3 Glass, informed by Rahkeen/MaterialGlass */
body[data-hso-theme="material-3-glass"] .dashboard-topbar,body[data-hso-theme="material-3-glass"] .dashboard-card,body[data-hso-theme="material-3-glass"] .account-modal,body[data-hso-theme="material-3-glass"] .account-detail-card{border-color:rgba(211,225,255,.32);border-radius:28px;background:linear-gradient(145deg,rgba(221,230,255,.22),rgba(155,181,230,.1) 48%,rgba(35,48,82,.52));backdrop-filter:blur(26px) saturate(190%);-webkit-backdrop-filter:blur(26px) saturate(190%);box-shadow:0 22px 60px rgba(8,18,46,.3),inset 1px 1px 2px rgba(255,255,255,.58),inset 0 -2px 5px rgba(6,13,31,.22)}
body[data-hso-theme="material-3-glass"] .account-tab[aria-selected="true"]{border-radius:999px;background:linear-gradient(110deg,rgba(208,220,255,.33),rgba(255,255,255,.12));border-color:rgba(231,239,255,.42);box-shadow:0 8px 20px rgba(4,12,32,.16),inset 1px 1px 1px rgba(255,255,255,.36)}
body[data-hso-theme="material-3-glass"] .account-tab:active,body[data-hso-theme="material-3-glass"] .account-footer-button:active,body[data-hso-theme="material-3-glass"] .dashboard-account-trigger:active{transform:scale(.965)}
body[data-hso-theme="material-3-glass"] .dashboard-card:hover{transform:translateY(-2px) scale(1.003)}

/* Windows 11 Fluent */
body[data-hso-theme="fluent"] .dashboard-topbar,body[data-hso-theme="fluent"] .dashboard-card,body[data-hso-theme="fluent"] .account-modal,body[data-hso-theme="fluent"] .account-detail-card{border-color:rgba(225,235,250,.2);border-radius:20px;background:linear-gradient(135deg,rgba(244,248,255,.16),rgba(160,182,214,.08) 48%,rgba(20,34,57,.56));backdrop-filter:blur(30px) saturate(145%);-webkit-backdrop-filter:blur(30px) saturate(145%);box-shadow:0 18px 54px rgba(0,0,0,.3),inset 0 1px rgba(255,255,255,.22)}
body[data-hso-theme="fluent"] .account-tab[aria-selected="true"]{background:rgba(150,190,245,.17);border-color:rgba(194,220,255,.3);box-shadow:inset 3px 0 #8abaff}
body[data-hso-theme="fluent"] .dashboard-card:hover{background:linear-gradient(135deg,rgba(245,250,255,.2),rgba(164,195,240,.12) 48%,rgba(24,45,78,.62))}

/* Neumorphism */
body[data-hso-theme="neumorphism"] .dashboard-topbar,body[data-hso-theme="neumorphism"] .dashboard-card,body[data-hso-theme="neumorphism"] .account-modal,body[data-hso-theme="neumorphism"] .account-detail-card{border:1px solid rgba(255,255,255,.06);border-radius:27px;background:#253449;backdrop-filter:none;-webkit-backdrop-filter:none;box-shadow:12px 12px 28px rgba(4,10,19,.36),-8px -8px 24px rgba(113,143,177,.09),inset 1px 1px 0 rgba(255,255,255,.05)}
body[data-hso-theme="neumorphism"] .dashboard-topbar:before,body[data-hso-theme="neumorphism"] .dashboard-topbar:after,body[data-hso-theme="neumorphism"] .account-modal:before{display:none}
body[data-hso-theme="neumorphism"] .account-tab[aria-selected="true"]{background:#2b405b;border-color:rgba(255,255,255,.04);box-shadow:inset 4px 4px 9px rgba(3,10,20,.32),inset -3px -3px 8px rgba(120,154,192,.1)}

/* Minimal */
body[data-hso-theme="minimal"] .dashboard-topbar,body[data-hso-theme="minimal"] .dashboard-card,body[data-hso-theme="minimal"] .account-modal,body[data-hso-theme="minimal"] .account-detail-card{border-color:rgba(255,255,255,.13);border-radius:16px;background:rgba(17,25,39,.94);backdrop-filter:none;-webkit-backdrop-filter:none;box-shadow:0 9px 28px rgba(0,0,0,.16)}
body[data-hso-theme="minimal"] .dashboard-topbar:before,body[data-hso-theme="minimal"] .dashboard-topbar:after,body[data-hso-theme="minimal"] .account-modal:before,body[data-hso-theme="minimal"] .account-detail-card:before{display:none}
body[data-hso-theme="minimal"] .dashboard-card:hover,body[data-hso-theme="minimal"] .account-detail-card:hover{transform:none;box-shadow:0 12px 30px rgba(0,0,0,.2)}
body[data-hso-theme="minimal"] .account-tab[aria-selected="true"]{background:rgba(255,255,255,.1);border-color:rgba(255,255,255,.13);box-shadow:none}

/* Cyberpunk */
body[data-hso-theme="cyberpunk"] .dashboard-topbar,body[data-hso-theme="cyberpunk"] .dashboard-card,body[data-hso-theme="cyberpunk"] .account-modal,body[data-hso-theme="cyberpunk"] .account-detail-card{border-color:rgba(0,235,255,.38);border-radius:15px;background:linear-gradient(135deg,rgba(12,25,48,.94),rgba(31,15,48,.92));box-shadow:0 0 0 1px rgba(255,0,200,.08),0 12px 36px rgba(0,0,0,.35),0 0 25px rgba(0,209,255,.09)}
body[data-hso-theme="cyberpunk"] .account-tab[aria-selected="true"]{border-color:rgba(0,239,255,.6);background:linear-gradient(100deg,rgba(0,225,255,.2),rgba(255,0,200,.15));box-shadow:0 0 18px rgba(0,225,255,.19)}
body[data-hso-theme="cyberpunk"] .dashboard-card:hover{box-shadow:0 0 0 1px rgba(0,237,255,.28),0 0 26px rgba(0,211,255,.2),0 12px 36px rgba(0,0,0,.3);transform:translateY(-2px)}
body[data-hso-theme="cyberpunk"] .dashboard-app-icon{border-color:rgba(0,242,255,.7);box-shadow:0 0 18px rgba(0,242,255,.36),0 0 28px rgba(255,0,190,.18)}

/* Retro Terminal */
body[data-hso-theme="retro-terminal"] .dashboard-topbar,body[data-hso-theme="retro-terminal"] .dashboard-card,body[data-hso-theme="retro-terminal"] .account-modal,body[data-hso-theme="retro-terminal"] .account-detail-card{border:1px solid rgba(94,255,170,.32);border-radius:8px;background:rgba(3,23,18,.96);backdrop-filter:none;-webkit-backdrop-filter:none;box-shadow:0 0 22px rgba(0,255,132,.08),inset 0 0 24px rgba(0,255,132,.025)}
body[data-hso-theme="retro-terminal"] .account-tab[aria-selected="true"]{background:rgba(0,255,126,.12);border-color:rgba(110,255,177,.4);box-shadow:inset 3px 0 #59ffa6}
body[data-hso-theme="retro-terminal"] .dashboard-card-title,body[data-hso-theme="retro-terminal"] .dashboard-heading h1{color:#a9ffd0;text-shadow:0 0 18px rgba(78,255,155,.18)}
body[data-hso-theme="retro-terminal"] .dashboard-card:hover{box-shadow:0 0 26px rgba(0,255,132,.14)}
body[data-hso-theme="frutiger-aero"] .dashboard-app-icon,body[data-hso-theme="aqua"] .dashboard-app-icon{animation:hso-gloss-drift 5.5s ease-in-out infinite}
body[data-hso-theme="y2k"] .account-tab[aria-selected="true"]{animation:hso-chrome-shimmer 3.5s ease-in-out infinite}
body[data-hso-theme="cyberpunk"] .dashboard-app-icon{animation:hso-neon-pulse 3.2s ease-in-out infinite}
@keyframes hso-gloss-drift{0%,100%{filter:brightness(1)}50%{filter:brightness(1.16) saturate(1.12)}}
@keyframes hso-chrome-shimmer{0%,100%{filter:brightness(1)}50%{filter:brightness(1.16)}}
@keyframes hso-neon-pulse{0%,100%{box-shadow:0 0 12px rgba(0,242,255,.24)}50%{box-shadow:0 0 24px rgba(0,242,255,.5),0 0 32px rgba(255,0,190,.2)}}
@media(max-width:720px){.customization-theme-grid{grid-template-columns:minmax(0,1fr)}}@media(max-width:520px){.customization-controls{grid-template-columns:minmax(0,1fr)}}
@media(prefers-reduced-motion:reduce){body.dashboard-page,#heatwave-canvas,.customization-theme-choice{transition:none!important}body.hso-theme-changing .dashboard-topbar,body.hso-theme-changing .dashboard-card,body.hso-theme-changing .account-modal,body.hso-theme-changing .account-detail-card,body.hso-theme-changing .account-tab,body.hso-theme-changing .dashboard-account-trigger,body[data-hso-theme="frutiger-aero"] .dashboard-app-icon,body[data-hso-theme="aqua"] .dashboard-app-icon,body[data-hso-theme="y2k"] .account-tab[aria-selected="true"],body[data-hso-theme="cyberpunk"] .dashboard-app-icon{animation:none!important}}

/* MaterialGlass web port: tonal glass, beveled refraction, crisp rest states and spring-driven presses. */
body[data-hso-theme="material-3-glass"]{--hso-m3-primary:#b9c9ff;--hso-m3-on-primary:#172448;--hso-m3-outline:rgba(220,230,255,.42);--hso-m3-shadow:rgba(4,10,26,.38)}
body[data-hso-theme="material-3-glass"] .dashboard-topbar,body[data-hso-theme="material-3-glass"] .dashboard-card,body[data-hso-theme="material-3-glass"] .account-modal,body[data-hso-theme="material-3-glass"] .account-detail-card,body[data-hso-theme="material-3-glass"] .dashboard-account-details{border:1px solid var(--hso-m3-outline);border-radius:28px;background:linear-gradient(145deg,rgba(235,241,255,.27),rgba(125,155,220,.13) 38%,rgba(17,27,51,.78));-webkit-backdrop-filter:blur(2px) saturate(165%);backdrop-filter:blur(2px) saturate(165%);box-shadow:0 6px 18px var(--hso-m3-shadow),inset 0 1px 0 rgba(255,255,255,.72),inset 0 -1px 0 rgba(8,17,39,.38),inset 0 0 0 1px rgba(255,255,255,.08)}
body[data-hso-theme="material-3-glass"] .dashboard-topbar:before,body[data-hso-theme="material-3-glass"] .dashboard-card:before,body[data-hso-theme="material-3-glass"] .account-detail-card:before{content:"";position:absolute;inset:1px;border-radius:inherit;pointer-events:none;background:linear-gradient(118deg,rgba(255,255,255,.38),transparent 25%,transparent 70%,rgba(164,198,255,.18));box-shadow:inset 0 1px 8px rgba(255,255,255,.16)}
body[data-hso-theme="material-3-glass"] .account-tab,body[data-hso-theme="material-3-glass"] .customization-theme-choice,body[data-hso-theme="material-3-glass"] .customization-reset,body[data-hso-theme="material-3-glass"] .grades-button,body[data-hso-theme="material-3-glass"] .dashboard-grade-open{border:1px solid rgba(220,230,255,.38);border-radius:999px;background:linear-gradient(145deg,rgba(220,232,255,.22),rgba(92,119,176,.12));box-shadow:0 3px 8px rgba(4,10,26,.24),inset 0 1px 0 rgba(255,255,255,.5);transition:transform 420ms cubic-bezier(.2,.9,.2,1),border-radius 220ms cubic-bezier(.2,.9,.2,1),background 280ms ease,box-shadow 280ms ease}
body[data-hso-theme="material-3-glass"] .account-tab[aria-selected="true"]{color:var(--hso-m3-on-primary);background:linear-gradient(145deg,rgba(224,233,255,.96),rgba(166,190,245,.86));border-color:rgba(255,255,255,.9);box-shadow:0 4px 12px rgba(4,10,26,.2),inset 0 1px 0 #fff}
body[data-hso-theme="material-3-glass"] button:active,body[data-hso-theme="material-3-glass"] a.dashboard-grade-open:active{transform:scale(1.12);border-radius:16px;transition-duration:120ms}
body[data-hso-theme="material-3-glass"] .customization-theme-choice[aria-pressed="true"]{background:linear-gradient(145deg,rgba(224,233,255,.32),rgba(132,162,226,.2));border-color:rgba(236,243,255,.92)}
.dashboard-shell{padding-left:max(env(safe-area-inset-left),clamp(10px,2.2vw,28px));padding-right:max(env(safe-area-inset-right),clamp(10px,2.2vw,28px))}.dashboard-topbar{width:100%;max-width:1440px;min-width:0}.dashboard-main{width:min(1100px,100%);max-width:1100px;padding-inline:clamp(0px,1vw,12px)}
.dashboard-card,.account-modal,.account-modal-content,.account-panel,.customization-group,.customization-theme-choice{min-width:0;max-width:100%}.account-modal{width:min(980px,calc(100vw - 24px));max-height:calc(100dvh - max(20px,env(safe-area-inset-top)) - max(20px,env(safe-area-inset-bottom)))}.account-modal-content{overflow:auto;overscroll-behavior:contain}
.customization-controls{grid-template-columns:repeat(auto-fit,minmax(min(100%,220px),1fr))}.customization-theme-grid{grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr))}.customization-field,.customization-control{min-width:0;max-width:100%}.dashboard-heading h1{font-size:clamp(1.8rem,4.4vw,3.5rem);overflow-wrap:anywhere}img,svg,video,canvas{max-width:100%}
@media(max-width:900px){.dashboard-topbar{gap:12px;padding-inline:clamp(10px,2vw,18px)}.dashboard-main{width:100%}.account-modal-body{grid-template-columns:minmax(0,1fr);grid-template-rows:auto minmax(0,1fr)}.account-modal-sidebar{padding:20px 20px 14px;border-right:0;border-bottom:1px solid rgba(237,246,255,.14)}.account-modal-title{margin-bottom:14px;font-size:20px}.account-modal-nav{display:flex;flex-direction:row;overflow-x:auto;max-width:100%;gap:8px;padding:0;scrollbar-width:none}.account-modal-nav .account-tab{flex:0 0 auto;min-width:max-content}}
@media(max-width:680px){.dashboard-shell{padding-top:max(10px,env(safe-area-inset-top));padding-bottom:max(12px,env(safe-area-inset-bottom))}.dashboard-topbar{height:auto;min-height:60px;flex-basis:auto;border-radius:20px}.dashboard-main{padding-top:clamp(20px,4vh,34px)}.dashboard-widgets{gap:12px}.dashboard-card{padding:clamp(14px,3.8vw,22px);border-radius:20px}.account-modal{width:calc(100vw - 20px);max-height:calc(100dvh - 20px);padding:clamp(12px,3vw,20px);border-radius:24px}.account-modal-title{margin-bottom:12px;font-size:19px}.account-modal-close{top:12px;right:14px}.account-modal-body{padding-top:0}.account-modal-content{padding:14px 2px}.account-detail-grid{grid-template-columns:minmax(0,1fr)}.customization-theme-grid{grid-template-columns:minmax(0,1fr)}}
@media(max-width:420px){.dashboard-brand{gap:8px;font-size:12px}.dashboard-app-icon{width:34px;height:34px;flex-basis:34px}.dashboard-brand-logo{height:20px;max-width:min(160px,calc(100vw - 185px))}.dashboard-topbar{padding-inline:10px}.dashboard-account,.dashboard-account-trigger{width:42px;height:42px}.dashboard-account{flex-basis:42px}.dashboard-heading h1{font-size:clamp(1.65rem,8vw,2.25rem)}.dashboard-card-title{font-size:clamp(1rem,4.8vw,1.3rem)}.account-tab{min-height:42px;padding-inline:12px}.customization-theme-choice{grid-template-columns:64px minmax(0,1fr);gap:9px}.customization-theme-preview{width:64px}}
@media(max-width:320px){.dashboard-brand span{max-width:42vw;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.dashboard-topbar{gap:6px}.dashboard-account,.dashboard-account-trigger{width:38px;height:38px}.dashboard-account{flex-basis:38px}.account-modal{width:calc(100vw - 12px);padding:10px;border-radius:18px}.account-modal-title{font-size:17px;margin-bottom:10px}.account-modal-close{top:9px;right:10px;width:38px;height:38px;flex-basis:38px}.account-modal-body{padding-top:0}.account-tab{padding-inline:9px;font-size:11px}.customization-theme-choice{grid-template-columns:1fr}.customization-theme-preview{width:100%;height:48px}}
@media(max-height:520px) and (orientation:landscape){.account-modal{max-height:calc(100dvh - 12px);overflow:auto}.dashboard-shell{padding-top:8px}.dashboard-main{padding-top:12px}}
@media(hover:none){.customization-theme-choice:hover{transform:none}.customization-theme-choice:active{transform:scale(.985)}}
@media(prefers-reduced-motion:reduce){body[data-hso-theme="material-3-glass"] button,body[data-hso-theme="material-3-glass"] a{transition:none!important}body[data-hso-theme="material-3-glass"] button:active,body[data-hso-theme="material-3-glass"] a:active{transform:none}}
.customization-wallpaper-field{min-width:0;display:grid;align-content:start;gap:7px}
.customization-color-row{display:grid;grid-template-columns:minmax(0,1fr) minmax(112px,.92fr);gap:8px;align-items:center}
.customization-color-row input[type="color"]{width:100%;height:43px;min-width:0;padding:4px;border:1px solid rgba(231,242,255,.2);border-radius:12px;background:rgba(255,255,255,.075);cursor:pointer}
.customization-wallpaper-button{min-width:0;min-height:43px;padding:0 10px;display:flex;align-items:center;justify-content:center;gap:8px;border:1px solid rgba(231,242,255,.2);border-radius:12px;background:linear-gradient(135deg,rgba(255,255,255,.13),rgba(255,255,255,.045));color:#f8fbff;font-size:11px;font-weight:680;cursor:pointer;transition:background .2s ease,border-color .2s ease,transform .2s ease}
.customization-wallpaper-button:hover{transform:translateY(-1px);border-color:rgba(225,239,255,.44);background:rgba(255,255,255,.13)}
.customization-wallpaper-button:focus-visible,.wallpaper-modal-close:focus-visible,.wallpaper-choice:focus-visible{outline:2px solid var(--hso-theme-accent-strong,#c5ddff);outline-offset:3px}

.account-modal{transition:opacity .3s ease,filter .3s ease,transform .5s cubic-bezier(.2,.82,.2,1),backdrop-filter .25s ease}
.account-modal.is-wallpaper-open{filter:blur(9px) saturate(.78)!important;opacity:.58;transform:scale(.985);pointer-events:none}
.wallpaper-overlay[hidden]{display:none!important}
.wallpaper-overlay{position:fixed;inset:0;z-index:60;display:grid;place-items:center;padding:12px;opacity:0;visibility:hidden;transition:opacity .22s ease,visibility .22s ease}
.wallpaper-overlay.is-open{opacity:1;visibility:visible}
.wallpaper-overlay-backdrop{position:absolute;inset:0;width:100%;height:100%;border:0;border-radius:0;background:rgba(3,8,18,.18);cursor:default}
.wallpaper-modal{position:relative;z-index:1;width:95%;height:50dvh;min-height:0;display:flex;flex-direction:column;overflow:hidden;border:1px solid var(--hso-theme-border,rgba(235,245,255,.3));border-radius:26px;background:var(--hso-theme-elevated,linear-gradient(145deg,rgba(33,48,70,.97),rgba(11,21,37,.98)));color:var(--hso-theme-text,#fff);box-shadow:0 32px 90px rgba(0,0,0,.52),inset 1px 1px 1px rgba(255,255,255,.24);backdrop-filter:blur(30px) saturate(175%);-webkit-backdrop-filter:blur(30px) saturate(175%);opacity:0;transform:translateY(12px) scale(.985);transition:opacity .24s ease,transform .32s cubic-bezier(.2,.8,.2,1)}
.wallpaper-overlay.is-open .wallpaper-modal{opacity:1;transform:translateY(0) scale(1)}
.wallpaper-modal-header{min-height:64px;padding:12px 17px;display:flex;align-items:center;justify-content:space-between;gap:12px;border-bottom:1px solid var(--hso-theme-border,rgba(255,255,255,.12));background:rgba(255,255,255,.035)}
.wallpaper-modal-header>div{min-width:0;display:grid;gap:3px}
.wallpaper-modal-header h3{margin:0;color:inherit;font-size:16px;font-weight:730;letter-spacing:-.025em}
.wallpaper-modal-header span{color:var(--hso-theme-muted,rgba(230,239,253,.58));font-size:10px}
.wallpaper-modal-close{position:absolute;top:13px;right:15px;z-index:2;width:40px;height:40px;display:grid;place-items:center;border:1px solid var(--hso-theme-border,rgba(255,255,255,.22));border-radius:var(--hso-theme-control-radius,12px);background:var(--hso-theme-control-bg,rgba(255,255,255,.08));color:var(--hso-theme-control-text,#fff);font:400 23px/1 system-ui,sans-serif;cursor:pointer;transition:transform .2s ease,border-color .2s ease,background .2s ease,box-shadow .2s ease}
.wallpaper-grid{min-height:0;flex:1;display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));grid-auto-flow:row;grid-auto-rows:max-content;align-content:start;align-items:start;gap:20px;padding:60px 28px 28px;overflow-y:auto;overscroll-behavior:contain;scrollbar-width:none;-ms-overflow-style:none}.wallpaper-grid::-webkit-scrollbar{display:none;width:0;height:0}
.wallpaper-choice{position:relative;display:block;width:100%;height:auto;min-width:0;min-height:0;max-width:100%;flex:none;aspect-ratio:16/10;padding:0;overflow:hidden;border:1px solid var(--hso-theme-border,rgba(255,255,255,.16));border-radius:min(var(--hso-theme-control-radius,13px),18px);background:var(--hso-theme-control-bg,rgba(255,255,255,.06));cursor:pointer;transition:transform .2s ease,border-color .2s ease,box-shadow .2s ease}
.wallpaper-choice:hover{transform:translateY(-2px);border-color:rgba(235,245,255,.62);box-shadow:0 10px 24px rgba(0,0,0,.25)}
.wallpaper-choice img{position:absolute;inset:0;display:block;width:100%;height:100%;max-width:none;object-fit:contain;object-position:center;transform:none;transition:none}
.wallpaper-choice:hover img{transform:none}
.wallpaper-choice[aria-pressed="true"]{border:2px solid var(--hso-theme-accent-strong,#c5ddff);box-shadow:0 0 0 2px color-mix(in srgb,var(--hso-theme-accent,#8fb8ee) 32%,transparent),0 10px 25px rgba(0,0,0,.24)}
.wallpaper-choice-selected{position:absolute;right:8px;top:8px;width:24px;height:24px;display:grid;place-items:center;border:1px solid rgba(255,255,255,.62);border-radius:50%;background:var(--hso-theme-accent,#8fb8ee);color:var(--hso-theme-on-accent,#13243a);font-size:12px;font-weight:850;opacity:0;transform:scale(.75);transition:opacity .16s ease,transform .16s ease}
.wallpaper-choice[aria-pressed="true"] .wallpaper-choice-selected{opacity:1;transform:scale(1)}
@media(max-width:560px){.customization-color-row{grid-template-columns:minmax(0,1fr) minmax(104px,.9fr)}.wallpaper-modal{min-height:0;height:50dvh;border-radius:20px}.wallpaper-modal-close{top:10px;right:11px;width:38px;height:38px}.wallpaper-grid{grid-template-columns:repeat(auto-fill,minmax(126px,1fr));gap:14px;padding:58px 16px 18px}}
@media(prefers-reduced-motion:reduce){.wallpaper-overlay,.wallpaper-modal,.wallpaper-choice,.wallpaper-choice img,.wallpaper-choice-selected,.customization-wallpaper-button,.account-modal{transition:none!important}.wallpaper-choice:hover,.wallpaper-choice:hover img{transform:none}}

`;

export function dashboardPage(user, appIconUrl = '', approvedName = 'Member', jupiterStatus = { connected: false }) {
  const displayName = escapeHtml(user.globalName || user.username || 'Member');
  const greetingName = escapeHtml(approvedName || 'Member');
  const username = escapeHtml(user.username || '');
  const accountEmail = escapeHtml(user.email || '');
  const emailVerified = Boolean(user.emailVerified && user.email);
  const gradesVisible = Boolean(jupiterStatus?.connected);
  const qrOnly = Boolean(user.moneyJarQrGenerator);
  const securityState = securitySummary(user);
  const passkeyRowsMarkup = '<ul id="hso-passkey-list" class="hso-passkey-list"' +
    (securityState.passkeys.length ? '' : ' hidden') + '>' +
    (securityState.passkeys.length ? securityState.passkeys.map((item) =>
      '<li><span><strong>' + escapeHtml(item.name) + '</strong><small>' +
      (item.deviceType === 'multiDevice' ? 'Synced passkey' : 'Device passkey') +
      '</small></span><button type="button" class="grades-button" data-remove-passkey="' +
      escapeHtml(item.id) + '">Remove</button></li>').join('') : '') + '</ul>';
  const connectionsTabMarkup = qrOnly ? '' :
    '<button class="account-tab" type="button" id="account-tab-connections" data-account-tab="connections" role="tab" aria-selected="false" aria-controls="account-panel-connections" tabindex="-1"><img src="icons/link-linear.svg" alt=""><span>Connections</span></button>';
  const connectionsPanelMarkup = qrOnly ? '' :
    '<section class="account-panel" id="account-panel-connections" data-account-panel="connections" role="tabpanel" tabindex="0" aria-labelledby="account-tab-connections" hidden>' +
    '<section class="jupiter-connection" aria-labelledby="jupiter-connection-title"><div class="jupiter-connection-heading"><img id="jupiter-brand-icon" class="jupiter-brand-icon" src="/assets/web/jupiter-icon" alt=""><h3 id="jupiter-connection-title">Jupiter Ed</h3></div><p>Connect your school account to show your grades on the dashboard. Your login is encrypted for your HSoCrack account and is only used when you request a grade check. Verification challenges are never bypassed.</p>' +
    '<p><a class="account-footer-button" href="https://login.jupitered.com/" target="_blank" rel="noopener noreferrer">Open Jupiter Ed</a></p>' +
    '<p class="jupiter-connection-status" id="jupiter-connection-status" role="status" aria-live="polite">Checking secure connection…</p>' +
    '<div class="grades-actions"><button class="grades-button primary" id="jupiter-check" type="button" hidden>Check grades now</button><button class="grades-button" id="jupiter-disconnect" type="button" hidden>Disconnect Jupiter</button></div>' +
    '<form class="jupiter-connection-form" id="jupiter-connection-form">' +
    '<label>Jupiter username or student ID<input id="jupiter-username" name="username" type="text" maxlength="128" autocomplete="username" required></label>' +
    '<label>Jupiter password<input id="jupiter-password" name="password" type="password" maxlength="512" autocomplete="current-password" required></label>' +
    '<label>School name<input id="jupiter-school" name="school" type="text" maxlength="128" value="Edison High School" autocomplete="organization" required></label>' +
    '<label>School city<input id="jupiter-city" name="city" type="text" maxlength="80" value="Stockton" autocomplete="address-level2" required></label>' +
    '<label class="jupiter-region-field">Jupiter region code<input id="jupiter-state" name="state" type="text" maxlength="20" value="us_ca" placeholder="us_ca" autocomplete="off" required></label>' +
    '<button class="grades-button primary" id="jupiter-save" type="submit">Save Jupiter connection</button></form></section>' +
    '<section class="hso-provider-connections" aria-labelledby="hso-music-providers-title"><h3 id="hso-music-providers-title">Music Services</h3>' +
    '<p>Connect each service using your own account session. Each connection is stored separately in your encrypted HSoCrack account.</p>' +
    '<div class="hso-provider-grid">' +
    '<article class="hso-provider-card" data-provider-card="youtube"><div><strong>YouTube Music</strong><span>Playback provider</span></div><p>Connect your signed-in YouTube Music session for search and track matching. HSoCrack tries configured BitChord add-ons first and falls back to the official YouTube player when needed.</p><span class="hso-provider-status" data-provider-status="youtube" role="status">Checking connection…</span><div class="hso-provider-actions"><a class="grades-button primary" href="/auth/music/youtube/start" data-provider-connect="youtube">Connect YouTube Music</a><button class="grades-button" type="button" data-provider-disconnect="youtube" hidden>Disconnect</button></div></article>' +
    '<article class="hso-provider-card" data-provider-card="spotify"><div><strong>Spotify</strong><span>Library and recommendations only</span></div><p>Connect with your own sp_dc session cookie. HSoCrack uses it only to read your saved songs, albums, playlists, and personalized top tracks. Spotify is never used for playback or account changes.</p><span class="hso-provider-status" data-provider-status="spotify" role="status">Checking connection…</span><div class="hso-provider-actions"><a class="grades-button primary" href="#" data-provider-connect="spotify">Connect Spotify Library</a><button class="grades-button" type="button" data-provider-disconnect="spotify" hidden>Disconnect</button></div></article>' +
    '<article class="hso-provider-card" data-provider-card="apple"><div><strong>Apple Music</strong><span>Connect account</span></div><p>Connect your own Apple Music media session. Protected playback runs inside the browser media module.</p><span class="hso-provider-status" data-provider-status="apple" role="status">Checking connection…</span><div class="hso-provider-actions"><button class="grades-button primary" type="button" data-provider-connect="apple">Connect Apple Music</button><button class="grades-button" type="button" data-provider-disconnect="apple" hidden>Disconnect</button></div></article>' +
    '</div></section>' +
    '</section>';
  const appIconMarkup = appIconUrl
    ? '<img src="' + escapeHtml(appIconUrl) + '" alt="HSoCrack app icon">'
    : '<span aria-hidden="true">HS</span>';
  const styles = '<style>' +
    ':root{color-scheme:dark;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;background:#0b1220;color:#f5f7fb}' +
    '*{box-sizing:border-box}html,body{width:100%;min-height:100%;margin:0}html{overflow-x:clip;overflow-y:auto;overscroll-behavior-y:contain;scrollbar-width:none;-ms-overflow-style:none}html::-webkit-scrollbar,body.dashboard-page::-webkit-scrollbar{display:none;width:0;height:0}body.dashboard-page{position:relative;width:100%;min-height:100vh;min-height:100dvh;height:auto;overflow-x:clip;overflow-y:visible;overscroll-behavior-y:contain;background:#0e1729;background-attachment:fixed}' +
    '#heatwave-canvas{position:fixed;inset:0;z-index:0;display:block;width:100%;height:100vh;height:100dvh;pointer-events:none}' +
    '#hso-background-root{position:fixed;inset:0;z-index:0;width:100vw;height:100vh;height:100dvh;overflow:hidden;pointer-events:none;isolation:isolate}' +
    '.hso-background-effect{position:absolute;inset:0;width:100%;height:100%;overflow:hidden;pointer-events:none}' +
    '.hso-background-effect>.antigravity,.hso-background-effect>.aero-shards,.hso-background-effect>.crt-warp-container,.hso-background-effect>.gradient-waves-container,.hso-background-effect>.faulty-terminal-container,.hso-background-effect>.iridescence-container{position:relative;width:100%;height:100%;min-height:100%;overflow:hidden}' +
    '.hso-background-effect canvas{position:absolute;inset:0;display:block;width:100%;height:100%;pointer-events:none}' +
    '#hso-wallpaper-layer{position:fixed;inset:0;z-index:0;opacity:0;pointer-events:none;background-image:linear-gradient(180deg,rgba(5,10,20,.12),rgba(5,10,20,.22)),var(--hso-wallpaper-image,none);background-position:center;background-size:cover;background-repeat:no-repeat;transition:opacity .36s ease}' +
    'body[data-hso-wallpaper="true"] #hso-wallpaper-layer{opacity:1}body[data-hso-wallpaper="true"] #heatwave-canvas{opacity:0!important}body[data-hso-wallpaper="true"]:not([data-hso-wallpaper-overlay="true"]) #hso-background-root{opacity:0!important}body[data-hso-wallpaper-overlay="true"] #hso-background-root{opacity:1!important}' +
    'svg.dashboard-effects{position:absolute;width:0;height:0;overflow:hidden;pointer-events:none}' +
    '.dashboard-shell{position:relative;z-index:1;width:100%;height:auto;min-height:100vh;min-height:100dvh;margin:0 auto;padding:16px 0 20px;display:flex;flex-direction:column;justify-content:flex-start;overflow:visible}' +
    '.dashboard-topbar{--mouse-x:50%;--mouse-y:40%;position:relative;isolation:isolate;z-index:2;width:90.4762%;max-width:none;height:76px;flex:0 0 76px;margin:0 auto;display:flex;align-items:center;justify-content:space-between;gap:20px;padding:0 16px 0 19px;overflow:visible;border:1px solid rgba(235,244,255,.24);border-radius:28px;background:linear-gradient(135deg,rgba(255,255,255,.17),rgba(255,255,255,.055) 43%,rgba(255,255,255,.105));backdrop-filter:blur(24px) saturate(180%);-webkit-backdrop-filter:blur(24px) saturate(180%);box-shadow:0 22px 70px rgba(0,0,0,.24),inset 1.5px 1.5px 2px rgba(255,255,255,.7),inset 0 1px 18px rgba(255,255,255,.1),inset -1px -2px 5px rgba(5,12,26,.28)}' +
    '.dashboard-topbar:before{content:"";position:absolute;inset:1px;border-radius:inherit;pointer-events:none;background:linear-gradient(112deg,rgba(255,255,255,.2),transparent 27%,transparent 70%,rgba(255,255,255,.1));opacity:.72;z-index:0}' +
    '.dashboard-topbar:after{content:"";position:absolute;inset:0;border-radius:inherit;pointer-events:none;background:radial-gradient(360px circle at var(--mouse-x) var(--mouse-y),rgba(255,255,255,.24),rgba(255,255,255,.075) 28%,transparent 68%);mix-blend-mode:screen;opacity:.86;z-index:0}' +
    '.dashboard-brand{position:relative;z-index:1;display:flex;align-items:center;gap:13px;min-width:0;color:#f8faff;font-size:15px;font-weight:700;letter-spacing:.025em;text-shadow:0 1px 12px rgba(0,0,0,.18)}' +
    '.dashboard-brand-logo{display:block;width:auto;height:32px;max-width:min(250px,calc(100vw - 230px));flex:0 1 auto;object-fit:contain;object-position:left center;user-select:none;-webkit-user-drag:none}' +
    '.dashboard-app-icon{width:43px;height:43px;flex:0 0 43px;display:grid;place-items:center;overflow:hidden;border:1px solid rgba(255,255,255,.3);border-radius:15px;background:linear-gradient(145deg,rgba(255,255,255,.2),rgba(255,255,255,.07));box-shadow:0 7px 24px rgba(0,0,0,.2),inset 1px 1px 1px rgba(255,255,255,.5),inset 0 -1px 3px rgba(0,0,0,.18);color:#fff;font-size:13px;font-weight:800}.dashboard-app-icon img{width:100%;height:100%;object-fit:cover}' +
    '.dashboard-account{--mouse-x:50%;--mouse-y:40%;position:relative;z-index:4;width:50px;height:50px;flex:0 0 50px;overflow:visible}' +
    '.dashboard-account-trigger{position:relative;isolation:isolate;width:50px;height:50px;padding:3px;display:grid;place-items:center;border:1px solid rgba(255,255,255,.42);border-radius:50%;overflow:visible;background:linear-gradient(145deg,rgba(255,255,255,.34),rgba(255,255,255,.08) 55%,rgba(15,24,42,.28));color:#fff;cursor:pointer;backdrop-filter:blur(16px) saturate(185%);-webkit-backdrop-filter:blur(16px) saturate(185%);box-shadow:0 8px 26px rgba(0,0,0,.25),inset 1.5px 1.5px 2px rgba(255,255,255,.7),inset 0 -2px 5px rgba(5,12,26,.28);transition:transform .35s cubic-bezier(.2,.8,.2,1),box-shadow .3s ease,border-color .3s ease}' +
    '.dashboard-account-trigger:before{content:"";position:absolute;inset:1px;border:1px solid rgba(255,255,255,.38);border-radius:inherit;pointer-events:none;z-index:2}.dashboard-account-trigger:after{content:"";position:absolute;inset:0;border-radius:inherit;pointer-events:none;background:radial-gradient(100px circle at var(--mouse-x) var(--mouse-y),rgba(255,255,255,.34),transparent 68%);mix-blend-mode:screen;z-index:2}' +
    '.dashboard-account-trigger:hover{transform:translateY(-1px) scale(1.035);border-color:rgba(255,255,255,.72);box-shadow:0 11px 30px rgba(0,0,0,.3),inset 1.5px 1.5px 2px rgba(255,255,255,.82),inset 0 -2px 5px rgba(5,12,26,.3)}' +
    '.dashboard-account-trigger:focus-visible,.dashboard-logout:focus-visible{outline:2px solid rgba(255,255,255,.92);outline-offset:4px}' +
    '.discord-avatar-stack{position:relative;z-index:3;isolation:isolate;display:block;width:100%;height:100%;overflow:visible;flex:0 0 auto;aspect-ratio:1}' +
    '.discord-avatar-image{position:absolute;inset:0;z-index:1;width:100%;height:100%;display:block;overflow:hidden;border-radius:50%;object-fit:cover}' +
    '.discord-avatar-image.dashboard-account-avatar-fallback{display:grid;place-items:center;font-size:15px;font-weight:800;background:linear-gradient(145deg,rgba(255,255,255,.2),rgba(255,255,255,.04))}' +
    '.discord-avatar-decoration{position:absolute;inset:-17%;z-index:2;width:134%;height:134%;max-width:none;display:block;object-fit:contain;pointer-events:none;user-select:none;-webkit-user-drag:none}' +
    '.dashboard-account-avatar-stack{width:100%;height:100%}.account-discord-avatar-stack{width:68px;height:68px;flex:0 0 68px}' +
    '.account-discord-profile{position:relative;z-index:1;display:flex;align-items:center;gap:18px;min-width:0}.account-discord-identity{display:grid;gap:6px;min-width:0;flex:1}.account-discord-identity .account-detail-title{margin:0}.account-discord-identity .account-detail-value{margin:2px 0 0}.account-discord-identity .account-detail-note{margin:0}' +
    '.dashboard-account-details{--mouse-x:50%;--mouse-y:35%;position:absolute;top:calc(100% + 13px);right:0;z-index:5;width:min(360px,calc(100vw - 40px));padding:22px;border:1px solid rgba(255,255,255,.32);border-radius:26px;overflow:hidden;opacity:0;visibility:hidden;pointer-events:none;transform:perspective(1000px) translate3d(12px,-12px,0) scale(.88);transform-origin:top right;background:linear-gradient(145deg,rgba(247,251,255,.25),rgba(190,211,244,.095) 42%,rgba(30,44,69,.3)),linear-gradient(35deg,rgba(255,255,255,.08),transparent 62%);backdrop-filter:blur(24px) saturate(180%);-webkit-backdrop-filter:blur(24px) saturate(180%);box-shadow:0 28px 82px rgba(0,0,0,.38),inset 1.5px 1.5px 2px rgba(255,255,255,.7),inset 0 1px 20px rgba(255,255,255,.12),inset -2px -3px 7px rgba(5,12,26,.3);transition:opacity .24s ease,transform .68s cubic-bezier(.34,1.56,.64,1),visibility .68s;will-change:transform,opacity;text-align:left}' +
    '.dashboard-account-details:before{content:"";position:absolute;inset:0;border-radius:inherit;pointer-events:none;background:radial-gradient(340px circle at var(--mouse-x) var(--mouse-y),rgba(255,255,255,.24),rgba(255,255,255,.07) 30%,transparent 69%);mix-blend-mode:screen;opacity:.9}' +
    '.dashboard-account-details:after{content:"";position:absolute;inset:1px;border:1px solid rgba(255,255,255,.12);border-radius:25px;pointer-events:none;box-shadow:inset 0 1px 0 rgba(255,255,255,.22)}' +
    '.dashboard-account-details.hso-account-popover.is-open{opacity:1;visibility:visible;pointer-events:auto;transform:perspective(1000px) translate3d(0,0,0) scale(1)}.dashboard-account-details.hso-account-popover{position:fixed;top:0;right:auto;left:0;z-index:45;width:min(360px,calc(100vw - 32px));max-height:calc(100dvh - 24px);overflow-x:hidden;overflow-y:auto;scrollbar-width:none;-ms-overflow-style:none}.dashboard-account-details.hso-account-popover::-webkit-scrollbar{display:none;width:0;height:0}' +
    '.dashboard-account.is-rippling .dashboard-account-details{filter:url(#liquid-refraction)}' +
    '.dashboard-account-menu-header{position:relative;z-index:1;display:flex;align-items:center;justify-content:space-between;gap:14px;min-width:0}.dashboard-account-menu-identity{display:grid;gap:6px;min-width:0;flex:1}.dashboard-account-menu-identity .dashboard-account-name{max-width:100%}.dashboard-account-menu-identity .dashboard-account-username{margin-top:0}.account-settings-trigger{width:42px;height:42px;flex:0 0 42px;display:grid;place-items:center;border:1px solid rgba(255,255,255,.22);border-radius:13px;background:rgba(255,255,255,.09);color:#fff;cursor:pointer;transition:background .2s ease,border-color .2s ease,transform .2s ease}.account-settings-trigger img{width:20px;height:20px;display:block}.account-settings-trigger:hover{background:rgba(255,255,255,.18);border-color:rgba(255,255,255,.44);transform:translateY(-1px)}.account-settings-trigger:focus-visible{outline:2px solid rgba(255,255,255,.92);outline-offset:3px}.dashboard-account-divider,.dashboard-logout-form{position:relative;z-index:1}' +
    '.dashboard-account-name{display:block;width:100%;max-width:none;overflow:hidden;color:#fff;font-size:17px;font-weight:750;letter-spacing:-.02em;text-align:left;text-overflow:ellipsis;white-space:nowrap;text-shadow:0 1px 14px rgba(0,0,0,.22)}' +
    '.dashboard-account-username{display:block;width:100%;margin-top:6px;color:rgba(242,247,255,.72);font-size:13px;letter-spacing:.01em;text-align:left}' +
    '.dashboard-account-divider{height:1px;margin:18px 0 15px;background:linear-gradient(90deg,transparent,rgba(255,255,255,.4) 14%,rgba(255,255,255,.23) 86%,transparent);box-shadow:0 1px 2px rgba(0,0,0,.12)}' +
    '.dashboard-logout-form{margin:0}.dashboard-logout-form+.dashboard-logout-form{margin-top:8px}.dashboard-logout{width:100%;min-height:42px;padding:0 14px;display:flex;align-items:center;justify-content:center;gap:10px;border:1px solid rgba(255,255,255,.2);border-radius:14px;background:linear-gradient(135deg,rgba(255,255,255,.15),rgba(255,255,255,.06));color:rgba(255,255,255,.92);font:650 13px -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;cursor:pointer;backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);box-shadow:inset 1px 1px 1px rgba(255,255,255,.24),inset 0 -1px 2px rgba(0,0,0,.14);transition:background .25s ease,border-color .25s ease,color .25s ease,transform .25s ease,box-shadow .25s ease}' +
    '.dashboard-logout:hover{border-color:rgba(255,116,128,.46);background:linear-gradient(125deg,rgba(255,92,108,.22),rgba(170,34,53,.13));color:#fff2f3;transform:translateY(-1px);box-shadow:0 8px 22px rgba(120,20,35,.16),inset 1px 1px 1px rgba(255,255,255,.22)}.dashboard-logout svg{width:16px;height:16px;flex:0 0 16px;opacity:.86}' +
     '.jupiter-connection-heading{display:flex;align-items:center;gap:11px;margin-bottom:12px}.jupiter-connection-heading h3{margin:0}.jupiter-brand-icon{width:32px;height:32px;display:block;flex:0 0 32px;object-fit:contain;border-radius:8px}' +
    'html.account-overlay-open,body.account-overlay-open{overflow:hidden}.account-overlay[hidden]{display:none!important}.account-overlay{position:fixed;inset:0;z-index:50;display:grid;place-items:center;padding:clamp(12px,2.8vw,30px);isolation:isolate}.account-overlay-backdrop{position:absolute;inset:0;opacity:0;background:rgba(8,14,25,.2);backdrop-filter:blur(0) saturate(100%) brightness(1);-webkit-backdrop-filter:blur(0) saturate(100%) brightness(1);transition:opacity .24s ease,backdrop-filter .24s ease,-webkit-backdrop-filter .24s ease}.account-overlay.is-open .account-overlay-backdrop{opacity:1;background:rgba(8,14,25,.38);backdrop-filter:blur(8px) saturate(128%) brightness(.82);-webkit-backdrop-filter:blur(8px) saturate(128%) brightness(.82)}.account-overlay.is-closing .account-overlay-backdrop{opacity:0;backdrop-filter:blur(0) saturate(100%) brightness(1);-webkit-backdrop-filter:blur(0) saturate(100%) brightness(1);transition-delay:.2s}.account-modal{position:relative;z-index:1;width:min(1080px,100%);max-height:min(820px,calc(100dvh - 56px));display:flex;flex-direction:column;overflow:hidden;border:1px solid rgba(235,245,255,.34);border-radius:30px;background:linear-gradient(142deg,rgba(246,251,255,.19),rgba(195,218,249,.085) 34%,rgba(35,53,79,.34) 72%,rgba(12,23,41,.58)),rgba(17,29,48,.72);backdrop-filter:blur(34px) saturate(185%);-webkit-backdrop-filter:blur(34px) saturate(185%);box-shadow:0 38px 110px rgba(0,0,0,.48),inset 1.5px 1.5px 2px rgba(255,255,255,.68),inset 0 1px 22px rgba(255,255,255,.13),inset -1px -2px 7px rgba(4,11,22,.32);opacity:0;filter:blur(8px);transform:translate3d(0,24px,0) scale(.965);transform-origin:50% 48%;transition:opacity .3s ease,filter .3s ease,transform .5s cubic-bezier(.2,.82,.2,1);transition-delay:0s;will-change:opacity,filter,transform}.account-modal:before{content:"";position:absolute;inset:1px;z-index:0;border:1px solid rgba(255,255,255,.12);border-radius:29px;pointer-events:none;background:radial-gradient(720px circle at 8% -12%,rgba(255,255,255,.18),transparent 54%),linear-gradient(115deg,rgba(255,255,255,.085),transparent 35%,transparent 72%,rgba(255,255,255,.045))}.account-overlay.is-open .account-modal{opacity:1;filter:blur(0);transform:translate3d(0,0,0) scale(1);transition-delay:.17s}.account-overlay.is-closing .account-modal{opacity:0;filter:blur(6px);transform:translate3d(0,16px,0) scale(.975);transition-delay:0s}.account-modal-body{position:relative;z-index:1}.account-modal-title{position:static;display:block;max-width:100%;margin:0 0 26px;color:#fff;font-size:clamp(18px,1.55vw,22px);font-weight:720;letter-spacing:-.045em;line-height:1.15;text-shadow:0 2px 18px rgba(0,0,0,.18);pointer-events:none}.account-modal-close{position:absolute;top:17px;right:24px;z-index:3;width:42px;height:42px;flex:0 0 42px;display:grid;place-items:center;border:1px solid rgba(255,255,255,.22);border-radius:15px;background:linear-gradient(145deg,rgba(255,255,255,.17),rgba(255,255,255,.055));color:#fff;cursor:pointer;backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);box-shadow:inset 1px 1px 1px rgba(255,255,255,.3),0 8px 22px rgba(0,0,0,.12);transition:transform .22s ease,border-color .22s ease,background .22s ease}.account-modal-close img{width:19px;height:19px;display:block;opacity:.9}.account-modal-close:hover{transform:rotate(5deg) scale(1.045);border-color:rgba(255,255,255,.48);background:rgba(255,255,255,.19)}.account-modal-close:focus-visible,.account-tab:focus-visible,.account-footer-button:focus-visible{outline:2px solid rgba(207,229,255,.95);outline-offset:3px}.account-modal-body{display:grid;grid-template-columns:minmax(220px,.95fr) minmax(0,3.05fr);min-height:0;flex:1;overflow:hidden;padding-top:0}.account-modal-sidebar{position:relative;display:flex;flex-direction:column;align-items:stretch;min-width:0;min-height:0;padding:27px 19px 22px;border-right:1px solid rgba(237,246,255,.14);background:transparent;box-shadow:none}.account-modal-nav{position:relative;display:flex;flex-direction:column;align-items:stretch;gap:9px;min-width:0;padding:0;border:0;background:transparent;box-shadow:none}.account-tab{position:relative;width:100%;min-width:0;min-height:52px;padding:0 12px;display:flex;align-items:center;gap:11px;overflow:hidden;border:1px solid transparent;border-radius:15px;background:transparent;color:rgba(230,240,255,.67);font:600 12px -apple-system,BlinkMacSystemFont,Segoe UI,sans-serif;text-align:left;cursor:pointer;transition:color .22s ease,border-color .22s ease,background .22s ease,box-shadow .22s ease,transform .22s ease}.account-tab:before{content:"";position:absolute;left:0;top:11px;bottom:11px;width:3px;border-radius:0 4px 4px 0;background:linear-gradient(180deg,#eaf5ff,#9cc7ff);box-shadow:0 0 13px rgba(157,202,255,.8);opacity:0;transform:scaleY(.55);transition:opacity .22s ease,transform .22s ease}.account-tab img{position:relative;z-index:1;width:19px;height:19px;flex:0 0 19px;display:block;opacity:.63;filter:drop-shadow(0 0 0 transparent);transition:opacity .22s ease,filter .22s ease,transform .22s ease}.account-tab span{position:relative;z-index:1;min-width:0;overflow-wrap:anywhere;line-height:1.3}.account-tab:hover{color:rgba(255,255,255,.96);background:rgba(255,255,255,.065);border-color:rgba(255,255,255,.1)}.account-tab:hover img{opacity:.92}.account-tab[aria-selected="true"]{border-color:rgba(214,233,255,.22);background:linear-gradient(115deg,rgba(202,226,255,.2),rgba(255,255,255,.085) 55%,rgba(255,255,255,.045));color:#fff;font-weight:720;box-shadow:0 10px 26px rgba(0,0,0,.14),inset 1px 1px 1px rgba(255,255,255,.22),inset 0 -1px 2px rgba(0,0,0,.12)}.account-tab[aria-selected="true"]:before{opacity:1;transform:scaleY(1)}.account-tab[aria-selected="true"] img{opacity:1;filter:drop-shadow(0 0 7px rgba(174,211,255,.55));transform:scale(1.06)}.account-modal-content{min-width:0;min-height:0;overflow:auto;padding:27px 30px 30px;scrollbar-width:none;-ms-overflow-style:none;overscroll-behavior:contain}.account-modal,.account-modal *{scrollbar-width:none!important;-ms-overflow-style:none!important}.account-modal *::-webkit-scrollbar{display:none;width:0;height:0}.account-panel[hidden]{display:none}.account-panel:not([hidden]){animation:account-panel-enter .28s cubic-bezier(.2,.75,.25,1) both}@keyframes account-panel-enter{from{opacity:0;transform:translate3d(0,8px,0)}to{opacity:1;transform:translate3d(0,0,0)}}.account-section-heading{margin:0 0 7px;color:#fff;font-size:20px;font-weight:720;letter-spacing:-.035em}.account-panel[data-account-panel="details"]>.account-section-heading{font-size:23px}.account-section-description{margin:0 0 22px;color:rgba(226,237,251,.63);font-size:12px;line-height:1.65}.account-detail-card{position:relative;isolation:isolate;padding:19px 20px;border:1px solid rgba(231,242,255,.17);border-radius:19px;overflow:hidden;background:linear-gradient(135deg,rgba(255,255,255,.105),rgba(255,255,255,.035) 58%,rgba(255,255,255,.065));backdrop-filter:blur(22px) saturate(155%);-webkit-backdrop-filter:blur(22px) saturate(155%);box-shadow:0 12px 30px rgba(0,0,0,.13),inset 1px 1px 1px rgba(255,255,255,.2),inset 0 -1px 2px rgba(0,0,0,.1)}.account-detail-card:before{content:"";position:absolute;inset:1px;z-index:-1;border-radius:18px;pointer-events:none;background:linear-gradient(115deg,rgba(255,255,255,.1),transparent 42%,transparent 76%,rgba(255,255,255,.04))}.account-detail-card+.account-detail-card{margin-top:13px}.account-detail-title{display:flex;align-items:center;gap:10px;margin:0;color:#f7faff;font-size:13px;font-weight:720;letter-spacing:-.01em}.account-detail-title img{width:18px;height:18px;opacity:.9}.account-detail-value{margin:10px 0 0;color:rgba(248,251,255,.94);font-size:14px;font-weight:620;overflow-wrap:anywhere}.account-detail-note{margin:7px 0 0;color:rgba(224,236,252,.59);font-size:11px;line-height:1.55}.account-detail-status{display:inline-flex;align-items:center;gap:6px;margin-top:11px;color:#b9e9cb;font-size:11px;font-weight:700}.account-detail-status img{width:14px;height:14px}.account-security-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:13px;margin-top:13px}.account-security-grid .account-detail-card{margin:0;min-height:132px}.account-feature-status{display:inline-block;margin-top:12px;padding:6px 9px;border:1px solid rgba(255,255,255,.14);border-radius:999px;background:rgba(255,255,255,.065);color:rgba(232,241,253,.7);font-size:10px;font-weight:700}.account-footer-button{min-height:38px;padding:0 13px;display:inline-flex;align-items:center;justify-content:center;gap:8px;border:1px solid rgba(255,255,255,.18);border-radius:12px;background:linear-gradient(135deg,rgba(255,255,255,.12),rgba(255,255,255,.045));color:#f7faff;font:650 11px -apple-system,BlinkMacSystemFont,Segoe UI,sans-serif;text-decoration:none;cursor:pointer;backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);box-shadow:inset 1px 1px 1px rgba(255,255,255,.18);transition:background .2s ease,border-color .2s ease,transform .2s ease}.account-footer-button img{width:16px;height:16px}.account-footer-button:hover{transform:translateY(-1px);border-color:rgba(255,255,255,.36);background:rgba(255,255,255,.15)}.jupiter-connection{margin:0;padding:0;border:0}.jupiter-connection h3{margin:0 0 8px;color:#f5f7fb;font-size:16px}.jupiter-connection p{max-width:720px;color:rgba(230,240,253,.69);font-size:12px;line-height:1.65}.jupiter-connection-form{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:13px;margin-top:18px}.jupiter-connection-form label{display:grid;gap:7px;color:rgba(235,243,255,.78);font-size:11px;font-weight:620}.jupiter-connection-form input{width:100%;min-width:0;height:44px;padding:0 12px;border:1px solid rgba(231,242,255,.2);border-radius:12px;background:linear-gradient(135deg,rgba(3,10,20,.4),rgba(255,255,255,.045));color:#fff;font:500 13px -apple-system,BlinkMacSystemFont,Segoe UI,sans-serif;box-shadow:inset 0 1px 2px rgba(0,0,0,.15);outline:none}.jupiter-connection-form input:focus{border-color:rgba(181,215,255,.62);box-shadow:0 0 0 3px rgba(151,194,255,.13),inset 0 1px 2px rgba(0,0,0,.15)}.jupiter-region-field{grid-column:1/-1}.jupiter-region-field span{color:rgba(224,236,252,.58);font-size:10px;line-height:1.45}.jupiter-connection-form button{grid-column:1/-1;justify-self:start}.jupiter-connection-status{min-height:18px}.jupiter-connection-status[data-state="connected"]{color:#b8e8ca}.jupiter-connection-status[data-state="warning"]{color:#f3c6a7}.jupiter-disconnect{margin-top:0}.jupiter-connection button:disabled{opacity:.5;cursor:wait}.jupiter-connection .grades-actions{margin-top:14px}@media(max-width:720px){.account-overlay{padding:10px}.account-modal{width:100%;max-height:calc(100dvh - 20px);border-radius:24px}.account-modal-body{grid-template-columns:minmax(0,1fr);grid-template-rows:auto minmax(0,1fr)}.account-modal-sidebar{padding:18px 18px 13px;border-right:0;border-bottom:1px solid rgba(237,246,255,.14)}.account-modal-title{margin-bottom:13px;font-size:19px}.account-modal-nav{flex-direction:row;gap:8px;padding:0}.account-tab{min-height:72px;flex-direction:column;justify-content:center;gap:6px;padding:9px 3px;text-align:center;font-size:clamp(9px,2.55vw,11px)}.account-tab img{width:18px;height:18px;flex-basis:18px}.account-tab:before{left:0;top:14px;bottom:14px}.account-modal-content{padding:19px 14px 22px}.account-section-heading{font-size:18px}.account-security-grid{grid-template-columns:minmax(0,1fr)}.jupiter-connection-form{grid-template-columns:minmax(0,1fr)}.jupiter-region-field{grid-column:auto}}@media(max-width:420px){.account-modal-close{width:38px;height:38px;flex-basis:38px}.account-modal-nav{padding:12px 4px}.account-tab{min-height:68px;font-size:9px}.account-modal-content{padding:16px 11px 18px}.account-detail-card{padding:15px 13px;border-radius:16px}}@media(prefers-reduced-motion:reduce){.account-overlay-backdrop,.account-modal,.account-modal-close,.account-tab,.account-footer-button{transition:none!important}.account-panel:not([hidden]){animation:none!important}}' +
    '.dashboard-main{width:min(1100px,100%);max-width:1100px;margin:0 auto;padding-top:clamp(26px,4vh,44px)}.dashboard-heading{width:100%;margin:0;text-align:left}.dashboard-heading h1{max-width:100%;margin:0;color:#fff;font-size:clamp(34px,4.35vw,56px);font-weight:650;letter-spacing:-.045em;line-height:1.12;text-align:left;text-wrap:balance;text-shadow:0 4px 30px rgba(0,0,0,.22)}' +
    '.dashboard-widgets{display:grid;grid-template-columns:minmax(0,1fr);gap:18px;margin-top:clamp(26px,3.5vh,38px)}.dashboard-card[hidden]{display:none!important}.dashboard-card{position:relative;isolation:isolate;min-width:0;padding:23px 25px 22px;border:1px solid rgba(235,244,255,.2);border-radius:26px;overflow:hidden;background:linear-gradient(135deg,rgba(255,255,255,.13),rgba(255,255,255,.045) 48%,rgba(255,255,255,.085));backdrop-filter:blur(24px) saturate(170%);-webkit-backdrop-filter:blur(24px) saturate(170%);box-shadow:0 20px 58px rgba(0,0,0,.2),inset 1px 1px 1px rgba(255,255,255,.24),inset 0 -1px 3px rgba(0,0,0,.16)}.dashboard-card:before{content:"";position:absolute;inset:1px;border-radius:inherit;pointer-events:none;background:linear-gradient(112deg,rgba(255,255,255,.13),transparent 32%,transparent 72%,rgba(255,255,255,.055));z-index:-1}.dashboard-card-header{display:flex;align-items:center;justify-content:space-between;gap:18px}.dashboard-card-heading{min-width:0}.dashboard-card-kicker{display:block;margin-bottom:5px;color:rgba(226,237,253,.54);font-size:10px;font-weight:750;letter-spacing:.14em;text-transform:uppercase}.dashboard-card-title{margin:0;color:#f7f9ff;font-size:21px;font-weight:700;letter-spacing:-.025em}.dashboard-card-status{flex:0 0 auto;padding:6px 10px;border:1px solid rgba(255,255,255,.16);border-radius:999px;background:rgba(255,255,255,.055);color:rgba(237,243,255,.7);font-size:11px;font-weight:650}.dashboard-grade-empty{margin-top:20px;padding:19px;border:1px solid rgba(255,255,255,.12);border-radius:19px;background:rgba(5,13,27,.16)}.dashboard-grade-message{margin:0;color:rgba(240,245,255,.84);font-size:13px;line-height:1.55}.dashboard-grade-format-label{display:block;margin-top:17px;color:rgba(218,230,249,.53);font-size:10px;font-weight:700;letter-spacing:.11em;text-transform:uppercase}.dashboard-grade-format{display:flex;align-items:center;flex-wrap:wrap;gap:10px;margin-top:9px}.dashboard-grade-format span{padding:8px 11px;border:1px solid rgba(255,255,255,.13);border-radius:11px;background:rgba(255,255,255,.055);color:rgba(247,249,255,.9);font-size:12px;font-weight:650}.dashboard-grade-actions{display:flex;align-items:center;flex-wrap:wrap;gap:12px;margin-top:17px}.dashboard-grade-open{min-height:38px;padding:0 14px;display:inline-flex;align-items:center;justify-content:center;border:1px solid rgba(255,255,255,.23);border-radius:12px;background:rgba(255,255,255,.1);color:#f8faff;font-size:12px;font-weight:700;text-decoration:none;transition:background .2s ease,border-color .2s ease}.dashboard-grade-open:hover{border-color:rgba(255,255,255,.4);background:rgba(255,255,255,.16)}.dashboard-grade-info{color:rgba(216,229,249,.62);font-size:11px;line-height:1.45}.dashboard-grade-details{margin-top:15px;border-top:1px solid rgba(255,255,255,.1);padding-top:13px}.dashboard-grade-details summary{width:max-content;max-width:100%;color:rgba(230,239,253,.72);font-size:11px;font-weight:650;cursor:pointer}.dashboard-grade-details p{max-width:760px;margin:10px 0 0;color:rgba(225,235,250,.64);font-size:11px;line-height:1.6}.dashboard-grade-details a{color:#dce8ff;text-underline-offset:3px}' +
    'body.dashboard-page.heatwave-fallback[data-hso-background="heatwave"]{background:radial-gradient(ellipse at 50% 100%,#1d3557 0,transparent 58%),var(--hso-background-color,#0b1220);background-attachment:fixed}' +
    '@media(max-width:680px){.dashboard-shell{padding:12px 0 12px}.dashboard-topbar{height:66px;flex-basis:66px;margin-top:0;padding:0 12px 0 13px;border-radius:23px}.dashboard-app-icon{width:39px;height:39px;flex-basis:39px;border-radius:13px}.dashboard-brand{gap:10px;font-size:14px}.dashboard-brand-logo{height:23px;max-width:min(200px,calc(100vw - 200px))}.dashboard-account,.dashboard-account-trigger{width:46px;height:46px}.dashboard-account{flex-basis:46px}.dashboard-account-details{top:calc(100% + 11px);width:min(300px,calc(100vw - 32px));padding:19px;border-radius:23px}.dashboard-account-details:after{border-radius:22px}.dashboard-main{padding-top:clamp(24px,4vh,36px)}.dashboard-heading h1{font-size:clamp(32px,8vw,46px)}}' +
    '@media(prefers-reduced-motion:reduce){.dashboard-account-trigger,.dashboard-account-details,.dashboard-logout{transition:none!important}.dashboard-account.is-rippling .dashboard-account-details{filter:none!important}}' +
    ACCOUNT_CUSTOMIZATION_STYLES +
    HSO_THEME_REDESIGN_STYLES +
    '</style>';
  return '<!doctype html><html lang="en"><head><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width, initial-scale=1">' +
    '<meta name="theme-color" content="#0e1729"><link rel="preconnect" href="https://font-cdn-hoster-mus-api.vercel.app" crossorigin><link rel="icon" href="/favicon.svg?v=hso-app-icon"><link rel="stylesheet" href="/assets/web/backgrounds.bundle.css?v=liquid-glass-visible-refraction-20261228-r4"><title>HSoCrack</title>' +
    styles + '<link rel="stylesheet" href="/assets/web/liquid-glass-system.css?v=liquid-glass-wallpaper-picker-frost-20261230-r13">' + '<link rel="stylesheet" href="/assets/web/money-jar.css?v=money-jar-smoked-glass-coin-bank-redesign-20261230-r3">' + '<link rel="stylesheet" href="/assets/web/app-pages.css?v=music-home-icon-algorithm-20270102-r1">' + '</head><body class="dashboard-page" data-hso-theme="liquid-glass" data-hso-background="heatwave">' +
    '<div id="hso-wallpaper-layer" aria-hidden="true"></div><canvas id="heatwave-canvas" data-dynamic aria-hidden="true"></canvas><div id="hso-background-root" aria-hidden="true"></div>' +
    '<svg class="dashboard-effects" aria-hidden="true" focusable="false"><defs><filter id="liquid-refraction" x="-20%" y="-20%" width="140%" height="140%" color-interpolation-filters="sRGB"><feTurbulence id="liquid-turbulence" type="fractalNoise" baseFrequency="0.018 0.024" numOctaves="2" seed="8" result="liquid-noise"/><feDisplacementMap id="liquid-displacement" in="SourceGraphic" in2="liquid-noise" scale="0" xChannelSelector="R" yChannelSelector="G"/></filter></defs></svg>' +
    '<div class="dashboard-shell"><header class="dashboard-topbar" id="dashboard-topbar">' +
    '<a class="dashboard-brand" href="/" aria-label="HSoCrack dashboard home"><span id="dashboard-app-icon" class="dashboard-app-icon">' + appIconMarkup + '</span><img class="dashboard-brand-logo" src="/assets/web/hsocrack_logo.png?v=hsocrack-wordmark-20261226" alt="HSoCrack" draggable="false"></a>' +
    (qrOnly ? '' :
    '<nav class="hso-page-nav" aria-label="Main navigation">' +
    '<a class="hso-page-link" href="#home" data-hso-page-link="home" aria-current="page"><span class="hso-page-link-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/></svg></span><span>Home</span></a>' +
    '<a class="hso-page-link" href="#music" data-hso-page-link="music"><span class="hso-page-link-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg></span><span>Music</span></a>' +
    '<a class="hso-page-link" href="#games" data-hso-page-link="games"><span class="hso-page-link-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M6 9h12a4 4 0 0 1 3.8 5l-1 3.4a2 2 0 0 1-3.3 1l-2.2-2H8.7l-2.2 2a2 2 0 0 1-3.3-1l-1-3.4A4 4 0 0 1 6 9Z"/><path d="M8 12v4m-2-2h4m6-1h.01M18 15h.01"/></svg></span><span>Games</span></a>' +
    '<a class="hso-page-link" href="#movies" data-hso-page-link="movies"><span class="hso-page-link-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 4v16M17 4v16M3 9h4m-4 6h4m10-6h4m-4 6h4"/></svg></span><span>Movies</span></a></nav>') +
    '<div class="dashboard-account" id="dashboard-account" data-open="false">' +
    '<button class="dashboard-account-trigger" id="dashboard-account-trigger" type="button" aria-label="Open Discord account menu" aria-expanded="false" aria-controls="dashboard-account-details">' +
    discordAvatarMarkup(user, { id: 'dashboard-account-avatar', variant: 'dashboard-account-avatar-stack' }) +
    '</button>' +
    '<div class="dashboard-account-details" id="dashboard-account-details" aria-hidden="true">' +
    '<div class="dashboard-account-menu-header"><div class="dashboard-account-menu-identity"><strong id="dashboard-account-name" class="dashboard-account-name">' + displayName + '</strong><span id="dashboard-account-username" class="dashboard-account-username">@' + username + '</span></div>' +
    '<button class="account-settings-trigger" id="manage-account-trigger" type="button" aria-label="Manage account settings" title="Manage account settings" aria-haspopup="dialog" aria-expanded="false" aria-controls="manage-account-overlay"><img src="icons/settings-linear.svg" alt="" aria-hidden="true"></button></div>' +
    '<div class="dashboard-account-divider" aria-hidden="true"></div>' +
    '<form class="dashboard-logout-form" method="post" action="/auth/logout"><button class="dashboard-logout" type="submit"><img src="icons/logout-2-linear.svg" alt="" aria-hidden="true"><span>Log out</span></button></form>' +
    '<form class="dashboard-logout-form" method="post" action="/auth/logout-all"><button class="dashboard-logout" type="submit"><span>Sign out all web sessions</span></button></form>' +
    '</div></div></header><main class="dashboard-main" data-active-page="home">' +
    '<div class="dashboard-heading"><h1 id="dashboard-greeting" data-name="' + greetingName + '">' +
    escapeHtml(buildDashboardGreeting(new Date(), approvedName)) + '</h1></div>' +
    '<style>' +
    '.grades-button{display:inline-flex;align-items:center;justify-content:center;min-height:42px;padding:0 15px;border:1px solid rgba(255,255,255,.18);border-radius:12px;background:rgba(255,255,255,.09);color:#f5f7fb;font:600 13px -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;cursor:pointer}.grades-button.primary{background:#f1e6fa;color:#20182a;border-color:transparent}.grades-hint,.grades-status-message{color:rgba(238,241,249,.68);font-size:12px;line-height:1.5}.grades-list{display:grid;gap:0;margin-top:12px}.grades-item{display:grid;grid-template-columns:52px 66px minmax(0,1fr);gap:12px;align-items:center;padding:12px 0;border-bottom:1px solid rgba(255,255,255,.09)}.grades-item:last-child{border-bottom:0}.grades-letter{font-size:21px;font-weight:750}.grades-percent{font-size:14px;font-weight:650}.grades-class{font-size:14px;color:rgba(245,247,251,.86)}.grades-actions{display:flex;gap:9px;flex-wrap:wrap;margin-top:14px}.grades-empty-note{color:rgba(238,241,249,.7);font-size:13px;line-height:1.55}.grades-button:disabled{opacity:.45;cursor:not-allowed}@media(max-width:520px){.grade-edit-row{grid-template-columns:62px 78px minmax(100px,1fr);gap:6px}.grades-item{grid-template-columns:42px 58px minmax(0,1fr);gap:8px}}' +
    '</style>' +

    '<style>\n/* 2026-12-30: smoked-glass coin-bank redesign. */\nbody.dashboard-page[data-hso-theme] .money-jar-card { width:min(1100px,calc(100% - 28px)); padding:clamp(22px,3vw,34px) clamp(16px,2.8vw,30px) 26px; border-radius:clamp(26px,3vw,34px); background:linear-gradient(145deg,color-mix(in srgb,var(--hso-theme-glass,rgba(230,245,255,.12)) 76%,transparent),var(--hso-theme-surface,rgba(10,25,42,.2))); border-color:var(--hso-theme-border,rgba(235,246,255,.22)); box-shadow:0 24px 66px rgba(0,0,0,.2),inset 0 1px 0 rgba(255,255,255,.16); }\n.money-jar-inner::before { inset:5% 20% 9%; background:radial-gradient(ellipse,rgba(191,150,83,.12),rgba(91,135,164,.06) 44%,transparent 74%); filter:blur(28px); }\n.money-jar-title { margin-bottom:clamp(14px,2vh,21px); color:var(--hso-theme-text,#f5f9fc); font-size:clamp(26px,3.1vw,36px); letter-spacing:-.06em; text-shadow:0 2px 18px rgba(0,0,0,.18); }\n.money-jar-total { gap:7px; color:var(--hso-theme-text,#f5f9fc); }\n.money-jar-total-value { color:var(--hso-theme-accent-strong,#e9d09d); font-size:clamp(31px,3.8vw,47px); letter-spacing:-.075em; text-shadow:0 5px 22px rgba(0,0,0,.18); }\n.money-jar-total-label { color:var(--hso-theme-muted,rgba(228,239,252,.7)); font-size:10px; font-weight:720; letter-spacing:.13em; text-transform:uppercase; }\n.money-jar-illustration { width:min(100%,410px); filter:drop-shadow(0 26px 38px rgba(0,0,0,.24)); }\n.money-jar-liquid-body { fill:url(#money-jar-water-gradient); opacity:.91; }\n.money-jar-liquid-surface { stroke:rgba(255,231,185,.9); stroke-width:2.7; filter:drop-shadow(0 0 4px rgba(234,190,116,.24)); }\n.money-jar-liquid-wave { stroke:rgba(255,235,197,.26); }\n.money-jar-liquid-shine { stroke:rgba(255,246,221,.46); opacity:.54; }\n.money-jar-coin-stack { filter:drop-shadow(0 4px 6px rgba(58,35,12,.22)); transform-box:fill-box; transform-origin:center bottom; }\n.money-jar-coin { stroke-linejoin:round; }\n.money-jar-particle { opacity:0; }\n.money-jar-illustration.is-contributing .money-jar-coin-stack { animation:money-jar-coins-hop .82s cubic-bezier(.2,.8,.2,1); }\n.money-jar-illustration.is-contributing .money-jar-liquid-surface { animation:money-jar-impact-ripple .9s ease-out; }\n.money-jar-member { grid-template-columns:minmax(0,1fr) 40px; padding:6px 0; border:0!important; border-radius:0; background:transparent!important; box-shadow:none!important; }\n.money-jar-member-amount { color:var(--hso-theme-text,#f5f9fc); text-shadow:0 1px 10px rgba(0,0,0,.18); }\n.money-jar-member-avatar { width:38px; height:38px; border:1px solid color-mix(in srgb,var(--hso-theme-border,rgba(240,248,255,.42)) 78%,transparent); background:linear-gradient(145deg,rgba(239,247,252,.22),rgba(100,143,171,.12)); box-shadow:0 5px 15px rgba(0,0,0,.16),inset 0 1px 0 rgba(255,255,255,.2); }\n.money-jar-amount-shell { gap:12px; }\n.money-jar-amount { column-gap:1%; }\n.money-jar-digit { border-radius:12px; font-size:31px; text-shadow:none; }\n.money-jar-digit:focus { background:color-mix(in srgb,var(--hso-theme-accent,#c8dff0) 18%,transparent); }\n.money-jar-contribute-button { border-color:color-mix(in srgb,var(--hso-theme-accent,#b9d6e9) 44%,transparent); background:linear-gradient(140deg,color-mix(in srgb,var(--hso-theme-accent,#b9d6e9) 74%,white),var(--hso-theme-accent,#b9d6e9)); box-shadow:0 10px 25px rgba(18,83,125,.17),inset 0 1px 0 rgba(255,255,255,.5); color:var(--hso-theme-on-accent,#10283c); }\n.money-jar-status { color:var(--hso-theme-muted,rgba(230,240,250,.72)); }\n@media(max-width:760px) { body.dashboard-page[data-hso-theme] .money-jar-card { width:calc(100% - 20px); padding:20px 14px 22px; } .money-jar-stage { grid-template-columns:minmax(0,.9fr) minmax(0,1.1fr); min-height:0; gap:12px; } .money-jar-total { grid-column:1; grid-row:1; justify-self:center; } .money-jar-members { grid-column:2; grid-row:1; gap:8px; } .money-jar-member { grid-template-columns:minmax(0,1fr) 32px; gap:6px; padding:4px 0; } .money-jar-member-avatar { width:30px; height:30px; } .money-jar-illustration { grid-column:1/-1; grid-row:2; width:min(76vw,300px); margin:0 auto; } .money-jar-contribute { margin-top:10px; } }\n@media(max-width:430px) { .money-jar-stage { gap:8px; } .money-jar-illustration { width:min(74vw,270px); } .money-jar-total-value { font-size:clamp(22px,6vw,29px); } .money-jar-member { grid-template-columns:minmax(0,1fr) 27px; gap:4px; } .money-jar-member-avatar { width:26px; height:26px; } .money-jar-amount-shell { width:min(100%,260px); } .money-jar-digit { font-size:24px; } }\n@media(prefers-reduced-motion:reduce) { .money-jar-illustration,.money-jar-liquid,.money-jar-liquid-surface,.money-jar-liquid-wave,.money-jar-liquid-shine,.money-jar-coin-stack,.money-jar-particle { animation:none!important; transition:none!important; } }</style>' +    '<div class="dashboard-widgets" aria-label="Dashboard containers">' +
    '<section class="dashboard-card" id="dashboard-grades" aria-labelledby="dashboard-grades-title"' + (gradesVisible ? '' : ' hidden') + '>' +
    '<div class="dashboard-card-header"><div class="dashboard-card-heading"><h2 class="dashboard-card-title" id="dashboard-grades-title">Grades</h2></div></div>' +
    '<div id="grades-results" class="grades-list" aria-live="polite"></div>' +
    '</section>' +

    '<style>' +
    "\n.money-jar-card{width:min(1120px,calc(100% - 20px));max-width:1120px;margin:clamp(25px,4vh,40px) auto 0;padding:clamp(17px,2.5vw,28px) 18px 22px;border:1px solid rgba(235,245,255,.25);border-radius:28px;overflow:visible;background:linear-gradient(145deg,rgba(245,250,255,.13),rgba(255,255,255,.04) 44%,rgba(8,21,40,.34));backdrop-filter:blur(28px) saturate(175%);-webkit-backdrop-filter:blur(28px) saturate(175%);box-shadow:0 24px 64px rgba(0,0,0,.24),inset 1px 1px 1px rgba(255,255,255,.26),inset 0 -1px 3px rgba(0,0,0,.13)}\n.money-jar-card[hidden],.money-jar-overlay[hidden],.money-jar-role-panel[hidden]{display:none!important}.money-jar-inner{display:grid;justify-items:center;min-width:0}.money-jar-title{margin:0 0 clamp(8px,1.5vh,17px);color:#fff;font-size:clamp(25px,3.3vw,36px);font-weight:740;letter-spacing:-.055em;text-align:center;text-shadow:0 2px 18px rgba(0,0,0,.48),0 1px 4px rgba(0,0,0,.5)}\n.money-jar-stage{width:min(100%,990px);min-height:clamp(300px,39vw,430px);display:grid;grid-template-columns:minmax(145px,.78fr) minmax(250px,1.35fr) minmax(155px,.9fr);align-items:center;gap:clamp(6px,2vw,22px);margin:0 auto;overflow:visible}\n.money-jar-total{justify-self:end;display:grid;justify-items:end;gap:5px;min-width:0;color:#fff;text-align:right}.money-jar-total-value{font-size:clamp(28px,4.6vw,49px);font-weight:780;letter-spacing:-.065em;font-variant-numeric:tabular-nums;white-space:nowrap}.money-jar-total-label{color:rgba(238,245,255,.58);font-size:10px}\n.money-jar-illustration{justify-self:center;width:min(100%,390px);height:auto;display:block;overflow:visible;filter:drop-shadow(0 20px 28px rgba(0,0,0,.22));transform-origin:50% 80%}.money-jar-illustration.is-contributing{animation:money-jar-impact var(--jar-impact-duration,.78s) cubic-bezier(.18,.8,.3,1)}\n@keyframes money-jar-impact{0%{transform:scale(1)}22%{transform:scale(var(--jar-impact-x,1.045),var(--jar-impact-y,.965)) rotate(var(--jar-impact-tilt,-1deg))}48%{transform:scale(.99,1.02) rotate(calc(var(--jar-impact-tilt,-1deg)*-.35))}72%{transform:scale(1.01,.995)}100%{transform:scale(1)}}\n.money-jar-liquid{transition:transform 1.25s cubic-bezier(.2,.78,.16,1)}.money-jar-liquid-surface{fill:#fff1a8;opacity:.98;filter:drop-shadow(0 0 5px rgba(255,218,117,.38))}.money-jar-liquid-body{fill:url(#money-jar-water-gradient);opacity:.86}.money-jar-liquid-shine{fill:none;stroke:rgba(255,249,216,.88);stroke-width:3;stroke-linecap:round}.money-jar-cash-note{filter:drop-shadow(0 4px 7px rgba(25,67,47,.24))}.money-jar-coin-stack{filter:drop-shadow(0 4px 7px rgba(82,47,8,.28))}.money-jar-coin{stroke-linejoin:round}.money-jar-particle{opacity:0}.money-jar-illustration.is-contributing .money-jar-particle{animation:money-jar-bubble .95s ease-out forwards}\n@keyframes money-jar-bubble{0%{opacity:0;transform:translateY(12px) scale(.55)}22%{opacity:.9}100%{opacity:0;transform:translateY(-45px) scale(1.18)}}\n.money-jar-members{justify-self:start;width:100%;display:grid;gap:clamp(11px,2vh,19px);margin-right:-22px}.money-jar-member{display:grid;grid-template-columns:minmax(0,1fr) 48px;align-items:center;gap:10px;min-width:0;transform:translateX(12px)}\n.money-jar-member-amount{color:#fff;font-size:clamp(14px,1.65vw,19px);font-weight:710;text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap;text-shadow:0 2px 12px rgba(0,0,0,.62),0 1px 3px rgba(0,0,0,.52)}.money-jar-member-avatar{width:47px;height:47px;display:grid;place-items:center;overflow:hidden;border:2px solid rgba(245,250,255,.72);border-radius:50%;background:rgba(255,255,255,.12);box-shadow:0 7px 22px rgba(0,0,0,.27);color:#fff;font-size:14px;font-weight:800}.money-jar-member-avatar img{width:100%;height:100%;display:block;object-fit:cover}.money-jar-member-empty{opacity:.68}\n.money-jar-contribute{display:flex;align-items:center;justify-content:center;gap:13px;width:min(100%,420px);margin:4px auto 0}.money-jar-amount-wrap{flex:0 1 190px;min-width:0}.money-jar-amount{width:100%;height:58px;padding:0 16px;border:1px solid rgba(237,247,255,.27);border-radius:17px;outline:0;background:linear-gradient(145deg,rgba(5,16,32,.38),rgba(255,255,255,.085));box-shadow:inset 0 2px 5px rgba(0,0,0,.18),0 10px 22px rgba(0,0,0,.12);color:#fff;font:760 29px/1 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;letter-spacing:.28em;text-align:center;font-variant-numeric:tabular-nums}.money-jar-amount::placeholder{color:rgba(237,247,255,.3)}.money-jar-amount:focus{border-color:rgba(173,227,255,.8);box-shadow:0 0 0 3px rgba(142,212,255,.16)}\n.money-jar-contribute-button{height:58px;min-width:148px;padding:0 23px;border:1px solid rgba(255,255,255,.28);border-radius:17px;background:linear-gradient(140deg,#c2f0ff,#82d7ff 55%,#a3e9ff);box-shadow:0 10px 25px rgba(37,129,179,.24),inset 0 1px 1px rgba(255,255,255,.8);color:#102b40;font:750 14px -apple-system,BlinkMacSystemFont,Segoe UI,sans-serif;cursor:pointer;transition:transform .2s ease,filter .2s ease}.money-jar-contribute-button:hover{transform:translateY(-2px);filter:brightness(1.06)}.money-jar-contribute-button:disabled{opacity:.55;cursor:not-allowed;transform:none}\n.money-jar-status{min-height:17px;margin:10px 0 0;color:rgba(238,246,255,.72);font-size:11px;text-align:center}.money-jar-status[data-state=\"error\"]{color:#ffb6bf}.money-jar-status[data-state=\"success\"]{color:#aef0c8}\n.money-jar-overlay{position:fixed;inset:0;z-index:90;display:grid;place-items:center;padding:16px;isolation:isolate}.money-jar-overlay-backdrop{position:absolute;inset:0;border:0;background:rgba(3,9,19,.48);backdrop-filter:blur(12px) saturate(130%);cursor:pointer}\n.money-jar-modal{position:relative;z-index:1;width:min(480px,100%);max-height:min(760px,calc(100dvh - 32px));overflow:auto;padding:24px;border:1px solid rgba(239,248,255,.34);border-radius:27px;background:linear-gradient(145deg,rgba(240,249,255,.22),rgba(185,214,246,.09) 42%,rgba(8,19,36,.76)),rgba(17,31,51,.83);backdrop-filter:blur(32px) saturate(180%);box-shadow:0 34px 100px rgba(0,0,0,.48),inset 1px 1px 1px rgba(255,255,255,.48)}\n.money-jar-modal-close{position:absolute;top:12px;right:13px;width:36px;height:36px;display:grid;place-items:center;border:1px solid rgba(255,255,255,.25);border-radius:12px;background:rgba(255,255,255,.09);color:#fff;font-size:21px;cursor:pointer}.money-jar-modal-title{margin:0 42px 18px 0;color:#fff;font-size:22px;font-weight:740;letter-spacing:-.04em}.money-jar-modal-copy{margin:0 0 16px;color:rgba(235,244,255,.72);font-size:12px;line-height:1.6}\n.money-jar-camera-actions{display:flex;gap:8px;flex-wrap:wrap}.money-jar-video{display:block;width:min(100%,360px);max-height:250px;aspect-ratio:4/3;object-fit:cover;margin:12px auto;border:1px solid rgba(235,246,255,.2);border-radius:16px;background:#050a13}.money-jar-code-form{display:flex;align-items:end;gap:9px;margin-top:13px}.money-jar-code-form label{display:grid;gap:6px;min-width:0;flex:1;color:rgba(237,246,255,.78);font-size:11px;font-weight:650}\n.money-jar-code-input{width:100%;height:43px;min-width:0;padding:0 11px;border:1px solid rgba(235,244,255,.23);border-radius:12px;background:rgba(4,12,25,.4);color:#fff;font:600 12px ui-monospace,monospace}.money-jar-button{height:43px;padding:0 14px;border:1px solid rgba(235,246,255,.2);border-radius:12px;background:rgba(255,255,255,.1);color:#fff;font:680 11px -apple-system,BlinkMacSystemFont,Segoe UI,sans-serif;cursor:pointer}.money-jar-button.primary{border-color:transparent;background:#a8e5ff;color:#10283c}\n.money-jar-preview{display:grid;gap:10px;margin-top:14px;padding:15px;border:1px solid rgba(168,240,208,.27);border-radius:16px;background:rgba(168,240,208,.08)}.money-jar-preview strong{color:#fff;font-size:27px;font-variant-numeric:tabular-nums}.money-jar-preview small{color:rgba(229,240,255,.67);font-size:10px;line-height:1.5}\n.money-jar-qr-panel{display:grid;justify-items:center;gap:11px;padding:15px;border:1px solid rgba(255,255,255,.16);border-radius:17px;background:rgba(255,255,255,.055)}.money-jar-qr{display:block;width:min(235px,100%);height:auto;padding:10px;border-radius:13px;background:#fff}.money-jar-qr-panel strong{color:#fff;font-size:19px}.money-jar-token{max-width:100%;overflow-wrap:anywhere;color:rgba(238,246,255,.68);font-size:10px;text-align:center}\n.money-jar-modal-status{min-height:17px;margin:11px 0 0;color:rgba(235,244,255,.7);font-size:11px;line-height:1.5}.money-jar-modal-status[data-state=\"error\"]{color:#ffb6bf}.money-jar-modal-status[data-state=\"success\"]{color:#aef0c8}\n@media(max-width:700px){.money-jar-card{width:calc(100% - 16px);padding:16px 12px 19px}.money-jar-stage{grid-template-columns:minmax(82px,.7fr) minmax(150px,1.3fr) minmax(96px,.8fr);min-height:290px;gap:4px}.money-jar-total-value{font-size:clamp(21px,4.5vw,33px)}.money-jar-members{gap:12px;margin-right:-14px}.money-jar-member{grid-template-columns:minmax(0,1fr) 36px;gap:5px;transform:translateX(8px)}.money-jar-member-avatar{width:35px;height:35px;font-size:11px}.money-jar-member-amount{font-size:clamp(10px,2vw,13px)}.money-jar-illustration{width:min(100%,280px)}}\n@media(max-width:430px){.money-jar-stage{min-height:250px;grid-template-columns:minmax(68px,.68fr) minmax(130px,1.28fr) minmax(88px,.82fr);gap:1px}.money-jar-total-value{font-size:20px}.money-jar-member{grid-template-columns:minmax(0,1fr) 30px}.money-jar-member-avatar{width:30px;height:30px}.money-jar-contribute{gap:8px}.money-jar-amount-wrap{flex-basis:130px}.money-jar-amount,.money-jar-contribute-button{height:52px}.money-jar-amount{font-size:24px}.money-jar-contribute-button{min-width:120px;padding:0 15px}.money-jar-modal{padding:20px;border-radius:22px}.money-jar-code-form{align-items:stretch;flex-direction:column}.money-jar-code-form .money-jar-button{width:100%}}\n@media(prefers-reduced-motion:reduce){.money-jar-liquid,.money-jar-illustration,.money-jar-contribute-button{transition:none!important;animation:none!important}}\n.money-jar-title{display:flex;align-items:baseline;justify-content:center;gap:.02em;flex-wrap:wrap;width:100%;min-width:0;margin-inline:auto;text-align:center}\n.money-jar-name-initials{display:inline-flex;align-items:baseline;gap:.015em;transform:translateX(1%);margin-right:-.08em}\n.money-jar-title-initial{appearance:none;display:inline-flex;align-items:baseline;max-width:1.08em;overflow:hidden;padding:0;border:0;background:transparent;color:inherit;font:inherit;letter-spacing:inherit;line-height:inherit;white-space:nowrap;cursor:pointer;transition:color .22s ease,filter .22s ease}\n.money-jar-title-initial:hover,.money-jar-title-initial[aria-expanded=true]{color:#bceeff;filter:drop-shadow(0 0 9px rgba(152,224,255,.32))}\n.money-jar-title-letter{flex:0 0 auto}\n.money-jar-title-tail{display:inline-block;max-width:0;overflow:hidden;opacity:0;white-space:nowrap;transition:max-width .38s cubic-bezier(.2,.78,.18,1),opacity .2s ease}\n.money-jar-title-initial[aria-expanded=true] .money-jar-title-tail{opacity:1}\n.money-jar-title-suffix{white-space:nowrap;margin-left:-.045em}\n.money-jar-total{justify-self:center;display:flex;align-items:baseline;justify-content:center;gap:8px;text-align:center;white-space:nowrap}\n.money-jar-total-value{font-size:clamp(28px,4.2vw,46px);font-weight:790;letter-spacing:-.065em;font-variant-numeric:tabular-nums}\n.money-jar-total-label{font-size:12px;font-weight:600;letter-spacing:.01em;color:rgba(238,245,255,.72)}\n.money-jar-contribute{display:grid;justify-items:center;align-content:start;gap:12px;width:min(100%,310px);margin:8px auto 0;text-align:center}\n.money-jar-amount-shell{display:flex;align-items:center;justify-content:center;gap:11px;width:min(100%,280px);margin-inline:auto}\n.money-jar-currency{flex:0 0 auto;color:#fff;font-size:27px;font-weight:720;letter-spacing:-.05em;text-shadow:0 2px 12px rgba(0,0,0,.22)}\n.money-jar-amount{flex:1 1 auto;min-width:0;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));width:auto;height:62px;overflow:hidden;border:1px solid rgba(237,247,255,.3);border-radius:17px;background:linear-gradient(145deg,rgba(5,16,32,.42),rgba(255,255,255,.09));box-shadow:inset 0 2px 6px rgba(0,0,0,.2),inset 0 1px rgba(255,255,255,.13),0 10px 22px rgba(0,0,0,.12)}\n.money-jar-digit{display:block;width:100%;min-width:0;height:100%;padding:0;border:0;border-radius:0;outline:0;background:transparent;color:#fff;font:760 30px/1 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;letter-spacing:0;text-align:center;font-variant-numeric:tabular-nums;text-shadow:0 2px 12px rgba(0,0,0,.28);caret-color:#c5f0ff}\n.money-jar-digit+.money-jar-digit{border-left:1px solid rgba(235,247,255,.2)}\n.money-jar-digit:focus{background:rgba(154,221,255,.14);box-shadow:inset 0 0 0 1px rgba(184,232,255,.42)}\n.money-jar-digit::selection{background:rgba(142,212,255,.45)}\n.money-jar-contribute-button{display:inline-flex;align-items:center;justify-content:center;justify-self:center;margin-inline:auto;width:min(100%,230px);height:54px;min-width:0}\n@media(max-width:700px){.money-jar-total{justify-self:center}.money-jar-stage{grid-template-columns:minmax(0,.7fr) minmax(0,1.3fr) minmax(0,.8fr);min-height:290px;gap:clamp(2px,.6vw,5px)}.money-jar-members{gap:12px;margin-right:0}.money-jar-member{grid-template-columns:minmax(0,1fr) 35px;gap:5px;transform:none}.money-jar-member-avatar{width:35px;height:35px;font-size:11px}.money-jar-member-amount{font-size:clamp(10px,2vw,13px)}.money-jar-illustration{width:min(100%,280px)}.money-jar-contribute{width:min(100%,290px)}.money-jar-amount-shell{width:min(100%,280px)}.money-jar-amount{height:58px}.money-jar-digit{font-size:27px}}\n@media(max-width:430px){.money-jar-title{font-size:clamp(22px,6.8vw,30px)}.money-jar-stage{min-height:250px;grid-template-columns:minmax(0,.68fr) minmax(0,1.28fr) minmax(0,.82fr);gap:clamp(1px,.4vw,3px)}.money-jar-total-value{font-size:clamp(18px,5.4vw,22px)}.money-jar-total-label{font-size:10px}.money-jar-member{grid-template-columns:minmax(0,1fr) 30px;gap:4px}.money-jar-member-avatar{width:30px;height:30px}.money-jar-member-amount{font-size:clamp(9px,2.7vw,11px)}.money-jar-contribute{width:min(100%,270px);gap:9px}.money-jar-amount-shell{width:min(100%,264px);gap:9px}.money-jar-currency{font-size:24px}.money-jar-amount{height:54px}.money-jar-digit{font-size:25px}.money-jar-contribute-button{width:min(100%,230px);height:50px}}\n@media(max-width:360px){.money-jar-card{padding-inline:10px}.money-jar-stage{min-height:228px}.money-jar-member{grid-template-columns:minmax(0,1fr) 26px;gap:3px}.money-jar-member-avatar{width:26px;height:26px}.money-jar-member-amount{font-size:9px}.money-jar-amount-shell{width:min(100%,245px)}.money-jar-amount{height:50px}.money-jar-digit{font-size:23px}.money-jar-contribute-button{height:48px}}\n\n.money-jar-title-initial[aria-expanded=true]{max-width:9em}\n\n/* 2026-12-30: centered composition, quiet contribution rows, and individual digit focus. */\n.money-jar-title { width: 100%; margin-inline: auto; text-align: center; }\n.money-jar-name-initials { transform: translateX(-2%); }\n.money-jar-title-initial,\n.money-jar-title-initial:hover,\n.money-jar-title-initial[aria-expanded=\"true\"] {\n  border: 0 !important; outline: 0 !important; box-shadow: none !important;\n  border-radius: 0; padding: 0; background: transparent !important;\n}\n.money-jar-title-initial:focus-visible {\n  outline: 0 !important; text-decoration: underline;\n  text-decoration-color: var(--hso-theme-accent-strong, #c5efff);\n  text-decoration-thickness: 1px; text-underline-offset: 5px;\n}\n.money-jar-stage {\n  grid-template-columns: minmax(0, 1fr) minmax(270px, 410px) minmax(0, 1fr);\n  align-items: center; gap: clamp(12px, 2vw, 24px);\n}\n.money-jar-total { grid-column: 1; grid-row: 1; justify-self: end; }\n.money-jar-illustration {\n  grid-column: 2; grid-row: 1; width: min(100%, 390px);\n  filter: drop-shadow(0 24px 36px rgba(0, 0, 0, .22));\n}\n.money-jar-members {\n  grid-column: 3; grid-row: 1; justify-self: start;\n  width: 100%; margin: 0; gap: 12px;\n}\n.money-jar-member {\n  grid-template-columns: minmax(0, 1fr) 40px; gap: 9px; padding: 5px 0;\n  border: 0 !important; border-radius: 0; background: transparent !important;\n  box-shadow: none !important;\n}\n.money-jar-member-amount { text-align: right; }\n.money-jar-contribute {\n  display: grid; justify-items: center; align-content: start; gap: 12px;\n  width: min(100%, 320px); margin: 8px auto 0; text-align: center;\n}\n.money-jar-amount-shell {\n  display: flex; align-items: center; justify-content: center; gap: 10px;\n  width: min(100%, 280px); margin-inline: auto;\n}\n.money-jar-amount {\n  flex: 0 1 190px; display: grid;\n  grid-template-columns: repeat(3, minmax(0, 1fr)); column-gap: 1%;\n  width: min(100%, 190px); min-width: 0; height: 62px; overflow: visible;\n  padding: 0; border: 0 !important; border-radius: 0;\n  background: transparent !important; box-shadow: none !important;\n}\n.money-jar-digit {\n  box-sizing: border-box; display: block; width: 100%; min-width: 0; height: 100%;\n  padding: 0; border: 1px solid transparent; border-radius: 11px; outline: 0;\n  background: transparent; color: var(--hso-theme-control-text, #fff);\n  font: 760 30px/1 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;\n  letter-spacing: 0; text-align: center; font-variant-numeric: tabular-nums;\n  text-shadow: 0 2px 12px rgba(0, 0, 0, .2);\n  caret-color: var(--hso-theme-accent-strong, #c5f0ff); box-shadow: none;\n  transition: border-color .16s ease, background .16s ease;\n}\n.money-jar-digit + .money-jar-digit { border-left: 1px solid transparent; }\n.money-jar-digit:focus {\n  border: 1px solid var(--hso-theme-accent-strong, #bfe9ff); outline: 0;\n  background: color-mix(in srgb, var(--hso-theme-accent, #8fb8ee) 16%, transparent);\n  box-shadow: none !important;\n}\n.money-jar-digit:focus-visible { outline: 0; box-shadow: none !important; }\n\nbody.dashboard-page[data-hso-theme] .money-jar-amount .money-jar-digit:focus,\nbody.dashboard-page[data-hso-theme] .money-jar-amount .money-jar-digit:focus-visible {\n  border: 1px solid var(--hso-theme-accent-strong, #bfe9ff) !important;\n  outline: 0 !important;\n  outline-offset: 0 !important;\n  box-shadow: none !important;\n}\n.money-jar-digit::selection { background: rgba(142, 212, 255, .45); }\n@media (max-width: 760px) {\n  .money-jar-stage { min-height: 0; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 12px; }\n  .money-jar-total { grid-column: 1; grid-row: 1; justify-self: center; align-self: center; }\n  .money-jar-members { grid-column: 2; grid-row: 1; align-self: center; gap: 7px; margin: 0; }\n  .money-jar-member { grid-template-columns: minmax(0, 1fr) 34px; gap: 5px; padding: 4px 0; }\n  .money-jar-member-avatar { width: 32px; height: 32px; }\n  .money-jar-member-amount { font-size: clamp(10px, 2vw, 13px); }\n  .money-jar-illustration { grid-column: 1 / -1; grid-row: 2; width: min(76vw, 300px); margin: -2px auto 0; }\n  .money-jar-contribute { margin-top: 12px; }\n}\n@media (max-width: 430px) {\n  .money-jar-stage { gap: 8px; }\n  .money-jar-illustration { width: min(74vw, 270px); }\n  .money-jar-member { grid-template-columns: minmax(0, 1fr) 29px; gap: 4px; }\n  .money-jar-member-avatar { width: 27px; height: 27px; }\n  .money-jar-amount-shell { width: min(100%, 264px); gap: 9px; }\n  .money-jar-amount { height: 54px; }\n  .money-jar-digit { font-size: 25px; }\n  .money-jar-currency { font-size: 24px; }\n  .money-jar-contribute { width: min(100%, 270px); }\n  .money-jar-contribute-button { height: 50px; }\n}\n@media (max-width: 360px) {\n  .money-jar-stage { gap: 6px; }\n  .money-jar-amount-shell { width: min(100%, 245px); }\n  .money-jar-amount { height: 50px; }\n  .money-jar-digit { font-size: 23px; }\n}\n" +
    '</style>' +
    "<section class=\"dashboard-card money-jar-card\" id=\"dashboard-money-jar\" aria-labelledby=\"dashboard-money-jar-title\" hidden>\n<div class=\"money-jar-inner\"><h2 class=\"money-jar-title\" id=\"dashboard-money-jar-title\"><span class=\"money-jar-name-initials\" aria-label=\"Member name reveal\">\n<button class=\"money-jar-title-initial\" type=\"button\" data-jar-name-initial=\"R\" aria-expanded=\"false\" aria-label=\"Reveal R's first name\"><span class=\"money-jar-title-letter\">R</span><span class=\"money-jar-title-tail\" aria-hidden=\"true\"></span></button>\n<button class=\"money-jar-title-initial\" type=\"button\" data-jar-name-initial=\"S\" aria-expanded=\"false\" aria-label=\"Reveal S's first name\"><span class=\"money-jar-title-letter\">S</span><span class=\"money-jar-title-tail\" aria-hidden=\"true\"></span></button>\n<button class=\"money-jar-title-initial\" type=\"button\" data-jar-name-initial=\"Z\" aria-expanded=\"false\" aria-label=\"Reveal Z's first name\"><span class=\"money-jar-title-letter\">Z</span><span class=\"money-jar-title-tail\" aria-hidden=\"true\"></span></button>\n<button class=\"money-jar-title-initial\" type=\"button\" data-jar-name-initial=\"K\" aria-expanded=\"false\" aria-label=\"Reveal K's first name\"><span class=\"money-jar-title-letter\">K</span><span class=\"money-jar-title-tail\" aria-hidden=\"true\"></span></button>\n</span><span class=\"money-jar-title-suffix\">'s Savings</span></h2>\n<div class=\"money-jar-stage\"><div class=\"money-jar-total\"><strong class=\"money-jar-total-value\" id=\"money-jar-balance\">$0.00</strong><span class=\"money-jar-total-label\">total</span></div>\n<svg class=\"money-jar-illustration\" id=\"money-jar-art\" viewBox=\"0 0 360 390\" role=\"img\" aria-label=\"A smoked-glass savings jar filling with gold coins\">\n<defs>\n<linearGradient id=\"money-jar-water-gradient\" x1=\"0\" y1=\"0\" x2=\"0\" y2=\"1\"><stop stop-color=\"#f3d99f\"/><stop offset=\".36\" stop-color=\"#d4a85f\"/><stop offset=\".76\" stop-color=\"#a96f36\"/><stop offset=\"1\" stop-color=\"#71472c\"/></linearGradient>\n<linearGradient id=\"money-jar-glass-gradient\" x1=\"0\" y1=\"0\" x2=\"1\" y2=\"1\"><stop stop-color=\"#e8f7ff\" stop-opacity=\".16\"/><stop offset=\".25\" stop-color=\"#b8dff4\" stop-opacity=\".05\"/><stop offset=\".6\" stop-color=\"#527f9d\" stop-opacity=\".035\"/><stop offset=\"1\" stop-color=\"#eaf8ff\" stop-opacity=\".18\"/></linearGradient>\n<linearGradient id=\"money-jar-metal-gradient\" x1=\"0\" y1=\"0\" x2=\"0\" y2=\"1\"><stop stop-color=\"#dce5ec\"/><stop offset=\".2\" stop-color=\"#748796\"/><stop offset=\".48\" stop-color=\"#b9c7d0\"/><stop offset=\".75\" stop-color=\"#596d7e\"/><stop offset=\"1\" stop-color=\"#a9bac6\"/></linearGradient>\n<linearGradient id=\"money-jar-coin-gradient\" x1=\"0\" y1=\"0\" x2=\"1\" y2=\"1\"><stop stop-color=\"#fff0c4\"/><stop offset=\".36\" stop-color=\"#d9ae68\"/><stop offset=\".76\" stop-color=\"#a97137\"/><stop offset=\"1\" stop-color=\"#efcc87\"/></linearGradient>\n<linearGradient id=\"money-jar-glass-edge\" x1=\"0\" y1=\"0\" x2=\"1\" y2=\"0\"><stop stop-color=\"#f4fbff\" stop-opacity=\".76\"/><stop offset=\".22\" stop-color=\"#a8d8f1\" stop-opacity=\".22\"/><stop offset=\".55\" stop-color=\"#fff\" stop-opacity=\".06\"/><stop offset=\"1\" stop-color=\"#f7fcff\" stop-opacity=\".64\"/></linearGradient>\n<radialGradient id=\"money-jar-liquid-glow\" cx=\".5\" cy=\".05\" r=\".95\"><stop stop-color=\"#ffe8b2\" stop-opacity=\".3\"/><stop offset=\"1\" stop-color=\"#c18a48\" stop-opacity=\"0\"/></radialGradient>\n<clipPath id=\"money-jar-interior-clip\"><path d=\"M111 143C111 123 126 109 143 109H217C234 109 249 123 249 143L238 312C236 337 220 352 200 355H160C140 352 124 337 122 312Z\"/></clipPath>\n<filter id=\"money-jar-soft-shadow\" x=\"-35%\" y=\"-35%\" width=\"170%\" height=\"190%\"><feGaussianBlur stdDeviation=\"10\"/></filter>\n</defs>\n<ellipse cx=\"180\" cy=\"376\" rx=\"104\" ry=\"9\" fill=\"#061523\" opacity=\".24\" filter=\"url(#money-jar-soft-shadow)\"/><ellipse cx=\"180\" cy=\"370\" rx=\"78\" ry=\"5\" fill=\"#0a2538\" opacity=\".19\"/>\n<g class=\"money-jar-metal-lid\">\n<path d=\"M122 49H238C246 49 252 55 252 63V85C252 95 245 101 235 101H125C115 101 108 95 108 85V63C108 55 114 49 122 49Z\" fill=\"url(#money-jar-metal-gradient)\" stroke=\"#dce8ef\" stroke-opacity=\".7\" stroke-width=\"1.5\"/>\n<path d=\"M121 55H239M111 85H249\" stroke=\"#f5fbff\" stroke-opacity=\".48\" stroke-width=\"1.4\" stroke-linecap=\"round\"/>\n<rect class=\"money-jar-cap-slot\" x=\"153\" y=\"68\" width=\"54\" height=\"5\" rx=\"2.5\" fill=\"#263746\" opacity=\".88\"/>\n<path d=\"M160 69H200M116 94H244\" stroke=\"#e8f3fa\" stroke-opacity=\".38\" stroke-width=\"1.2\" stroke-linecap=\"round\"/>\n</g>\n<ellipse cx=\"180\" cy=\"108\" rx=\"64\" ry=\"9\" fill=\"#8eafc2\" fill-opacity=\".11\" stroke=\"#e5f4fb\" stroke-opacity=\".62\" stroke-width=\"1.8\"/>\n<g class=\"money-jar-vessel\">\n<path d=\"M92 141C92 116 110 97 133 97H227C250 97 268 116 268 141L255 319C253 348 233 365 207 368H153C127 365 107 348 105 319Z\" fill=\"url(#money-jar-glass-gradient)\" stroke=\"url(#money-jar-glass-edge)\" stroke-width=\"4.5\"/>\n<g clip-path=\"url(#money-jar-interior-clip)\">\n<g class=\"money-jar-liquid\" id=\"money-jar-liquid\" style=\"transform:translateY(324px)\">\n<path class=\"money-jar-liquid-body\" d=\"M78 7C101 -3 123 12 147 6C171 0 190 11 214 7C238 3 260 4 282 9V344H78Z\"/>\n<path d=\"M78 7C101 -3 123 12 147 6C171 0 190 11 214 7C238 3 260 4 282 9V344H78Z\" fill=\"url(#money-jar-liquid-glow)\" opacity=\".58\"/>\n<path class=\"money-jar-liquid-surface\" d=\"M78 7C101 -3 123 12 147 6C171 0 190 11 214 7C238 3 260 4 282 9\"/>\n<path class=\"money-jar-liquid-wave\" d=\"M91 29C119 22 148 32 178 28C210 24 241 22 269 30\"/><path class=\"money-jar-liquid-shine\" d=\"M126 48C150 42 202 42 228 48\"/>\n<g class=\"money-jar-coin-stack\">\n<g class=\"money-jar-coin\" transform=\"translate(102 28)\"><path d=\"M0 0V8C0 12 9 15 20 15S40 12 40 8V0Z\" fill=\"url(#money-jar-coin-gradient)\" stroke=\"#fff0ca\" stroke-opacity=\".68\"/><ellipse cx=\"20\" cy=\"0\" rx=\"20\" ry=\"5.5\" fill=\"#e9c77e\" stroke=\"#fff0ca\" stroke-width=\"1.2\"/></g>\n<g class=\"money-jar-coin\" transform=\"translate(164 63)\"><path d=\"M0 0V8C0 12 8 15 18 15S36 12 36 8V0Z\" fill=\"url(#money-jar-coin-gradient)\" stroke=\"#fff0ca\" stroke-opacity=\".68\"/><ellipse cx=\"18\" cy=\"0\" rx=\"18\" ry=\"5\" fill=\"#e9c77e\" stroke=\"#fff0ca\" stroke-width=\"1.2\"/></g>\n<g class=\"money-jar-coin\" transform=\"translate(205 105)\"><path d=\"M0 0V7C0 11 7 13 16 13S32 11 32 7V0Z\" fill=\"url(#money-jar-coin-gradient)\" stroke=\"#fff0ca\" stroke-opacity=\".68\"/><ellipse cx=\"16\" cy=\"0\" rx=\"16\" ry=\"4.5\" fill=\"#e9c77e\" stroke=\"#fff0ca\" stroke-width=\"1.1\"/></g>\n<g class=\"money-jar-coin\" transform=\"translate(116 139)\"><path d=\"M0 0V8C0 12 8 15 18 15S36 12 36 8V0Z\" fill=\"url(#money-jar-coin-gradient)\" stroke=\"#fff0ca\" stroke-opacity=\".68\"/><ellipse cx=\"18\" cy=\"0\" rx=\"18\" ry=\"5\" fill=\"#e9c77e\" stroke=\"#fff0ca\" stroke-width=\"1.2\"/></g>\n<g class=\"money-jar-coin\" transform=\"translate(183 177)\"><path d=\"M0 0V8C0 12 8 15 18 15S36 12 36 8V0Z\" fill=\"url(#money-jar-coin-gradient)\" stroke=\"#fff0ca\" stroke-opacity=\".68\"/><ellipse cx=\"18\" cy=\"0\" rx=\"18\" ry=\"5\" fill=\"#e9c77e\" stroke=\"#fff0ca\" stroke-width=\"1.2\"/></g>\n<g class=\"money-jar-coin\" transform=\"translate(98 221)\"><path d=\"M0 0V8C0 12 9 15 20 15S40 12 40 8V0Z\" fill=\"url(#money-jar-coin-gradient)\" stroke=\"#fff0ca\" stroke-opacity=\".68\"/><ellipse cx=\"20\" cy=\"0\" rx=\"20\" ry=\"5.5\" fill=\"#e9c77e\" stroke=\"#fff0ca\" stroke-width=\"1.2\"/></g>\n<g class=\"money-jar-coin\" transform=\"translate(162 260)\"><path d=\"M0 0V8C0 12 9 15 20 15S40 12 40 8V0Z\" fill=\"url(#money-jar-coin-gradient)\" stroke=\"#fff0ca\" stroke-opacity=\".68\"/><ellipse cx=\"20\" cy=\"0\" rx=\"20\" ry=\"5.5\" fill=\"#e9c77e\" stroke=\"#fff0ca\" stroke-width=\"1.2\"/></g>\n</g>\n<circle class=\"money-jar-particle\" cx=\"135\" cy=\"92\" r=\"2.5\" fill=\"#fff0cc\"/><circle class=\"money-jar-particle\" cx=\"238\" cy=\"155\" r=\"2.2\" fill=\"#fff0cc\"/><circle class=\"money-jar-particle\" cx=\"154\" cy=\"205\" r=\"1.8\" fill=\"#fff0cc\"/>\n</g>\n</g>\n<path d=\"M92 141C92 116 110 97 133 97H227C250 97 268 116 268 141L255 319C253 348 233 365 207 368H153C127 365 107 348 105 319Z\" fill=\"none\" stroke=\"#eff8fd\" stroke-width=\"2.5\" stroke-opacity=\".68\"/>\n<path d=\"M112 128C106 158 106 198 104 241L102 298C102 317 108 337 120 348\" fill=\"none\" stroke=\"#f5fbff\" stroke-opacity=\".5\" stroke-width=\"4.2\" stroke-linecap=\"round\"/><path d=\"M247 133C254 165 251 204 249 236L245 294\" fill=\"none\" stroke=\"#b9dced\" stroke-opacity=\".4\" stroke-width=\"2.8\" stroke-linecap=\"round\"/>\n<path d=\"M129 111H231\" stroke=\"#f6fbff\" stroke-opacity=\".36\" stroke-width=\"1.4\" stroke-linecap=\"round\"/><path d=\"M145 356Q180 364 215 356\" fill=\"none\" stroke=\"#f4fbff\" stroke-opacity=\".22\" stroke-width=\"2\" stroke-linecap=\"round\"/>\n<path class=\"money-jar-glass-glint\" d=\"M123 151C118 183 118 224 115 263\" fill=\"none\" stroke=\"#fff\" stroke-opacity=\".36\" stroke-width=\"3.5\" stroke-linecap=\"round\"/><path class=\"money-jar-glass-glint\" d=\"M239 163C242 184 240 206 238 226\" fill=\"none\" stroke=\"#d8edf7\" stroke-opacity=\".24\" stroke-width=\"1.8\" stroke-linecap=\"round\"/>\n<circle cx=\"123\" cy=\"143\" r=\"1.8\" fill=\"#f8fdff\" opacity=\".72\"/><circle cx=\"244\" cy=\"153\" r=\"1.5\" fill=\"#f8fdff\" opacity=\".6\"/>\n</g>\n</svg>\n<div class=\"money-jar-members\" id=\"money-jar-members\" aria-label=\"Contributions from the four original members\"></div></div>\n<form class=\"money-jar-contribute\" id=\"money-jar-contribute-form\">\n<div class=\"money-jar-amount-shell\"><span class=\"money-jar-currency\" aria-hidden=\"true\">$</span>\n<div class=\"money-jar-amount\" id=\"money-jar-amount\" role=\"group\" aria-label=\"Contribution amount, up to three digits\">\n<input class=\"money-jar-digit\" data-money-jar-digit type=\"text\" inputmode=\"numeric\" maxlength=\"1\" pattern=\"[0-9]\" autocomplete=\"off\" aria-label=\"First digit\">\n<input class=\"money-jar-digit\" data-money-jar-digit type=\"text\" inputmode=\"numeric\" maxlength=\"1\" pattern=\"[0-9]\" autocomplete=\"off\" aria-label=\"Second digit\">\n<input class=\"money-jar-digit\" data-money-jar-digit type=\"text\" inputmode=\"numeric\" maxlength=\"1\" pattern=\"[0-9]\" autocomplete=\"off\" aria-label=\"Third digit\">\n</div></div>\n<button class=\"money-jar-contribute-button\" id=\"money-jar-contribute-button\" type=\"submit\">Contribute</button></form>\n<p class=\"money-jar-status\" id=\"money-jar-status\" role=\"status\" aria-live=\"polite\"></p></div></section>\n<div class=\"money-jar-overlay\" id=\"money-jar-overlay\" hidden aria-hidden=\"true\"><button class=\"money-jar-overlay-backdrop\" type=\"button\" data-money-jar-close aria-label=\"Close verification\"></button><section class=\"money-jar-modal\" role=\"dialog\" aria-modal=\"true\" aria-labelledby=\"money-jar-modal-title\"><button class=\"money-jar-modal-close\" type=\"button\" data-money-jar-close aria-label=\"Close\">×</button><h3 class=\"money-jar-modal-title\" id=\"money-jar-modal-title\">Verify contribution</h3>\n<section class=\"money-jar-role-panel\" id=\"money-jar-generator\" hidden><form class=\"money-jar-code-form\" id=\"money-jar-generate-form\"><label>Amount<input class=\"money-jar-code-input\" id=\"money-jar-generator-amount\" type=\"text\" inputmode=\"numeric\" maxlength=\"3\" pattern=\"[0-9]{1,3}\" placeholder=\"000\" required></label><button class=\"money-jar-button primary\" id=\"money-jar-generate\" type=\"submit\">Generate QR</button></form><div class=\"money-jar-qr-panel\" id=\"money-jar-qr-panel\" hidden><img class=\"money-jar-qr\" id=\"money-jar-qr\" alt=\"Money Jar verification QR code\"><strong id=\"money-jar-qr-amount\"></strong><span class=\"money-jar-token\" id=\"money-jar-qr-expiry\"></span><button class=\"money-jar-button\" id=\"money-jar-copy-code\" type=\"button\">Copy code</button></div></section>\n<section class=\"money-jar-role-panel\" id=\"money-jar-verifier\" hidden><p class=\"money-jar-modal-copy\">Scan the QR code or enter its code.</p><div class=\"money-jar-camera-actions\"><button class=\"money-jar-button\" id=\"money-jar-camera-start\" type=\"button\">Scan QR code</button><button class=\"money-jar-button\" id=\"money-jar-camera-stop\" type=\"button\" hidden>Stop camera</button></div><video class=\"money-jar-video\" id=\"money-jar-camera\" playsinline muted hidden></video><form class=\"money-jar-code-form\" id=\"money-jar-code-form\"><label>Verification code<input class=\"money-jar-code-input\" id=\"money-jar-code\" name=\"code\" type=\"text\" maxlength=\"64\" autocomplete=\"off\" autocapitalize=\"off\" spellcheck=\"false\" placeholder=\"Enter code\" required></label><button class=\"money-jar-button\" id=\"money-jar-review\" type=\"submit\">Verify</button></form><div class=\"money-jar-preview\" id=\"money-jar-preview\" hidden><strong id=\"money-jar-preview-amount\"></strong><small id=\"money-jar-preview-generator\"></small><button class=\"money-jar-button primary\" id=\"money-jar-confirm\" type=\"button\">Confirm contribution</button></div></section>\n<p class=\"money-jar-modal-status\" id=\"money-jar-modal-status\" role=\"status\" aria-live=\"polite\"></p></section></div>" +
    '</div>' +
    '<section class="hso-app-view" id="hso-music-page" data-hso-page="music" hidden aria-hidden="true"></section>' +
    '<section class="hso-app-view" id="hso-games-page" data-hso-page="games" hidden aria-hidden="true"></section>' +
    '<section class="hso-app-view" id="hso-movies-page" data-hso-page="movies" hidden aria-hidden="true"></section>' +
    '</main></div>' +
    '<div class="account-overlay" id="manage-account-overlay" hidden aria-hidden="true">' +
    '<div class="account-overlay-backdrop" data-account-close></div>' +
    '<section class="account-modal" role="dialog" aria-modal="true" aria-labelledby="manage-account-title">' +
    '<button class="account-modal-close" id="account-overlay-close" type="button" aria-label="Close account center"><img src="icons/close-circle-linear.svg" alt="" aria-hidden="true"></button>' +
    '<div class="account-modal-body"><aside class="account-modal-sidebar"><h2 class="account-modal-title" id="manage-account-title">Account Center</h2><nav class="account-modal-nav" role="tablist" aria-label="Account settings sections">' +
    '<button class="account-tab" type="button" id="account-tab-details" data-account-tab="details" role="tab" aria-selected="true" aria-controls="account-panel-details"><img src="icons/user-circle-linear.svg" alt=""><span>Account Details</span></button>' +
    connectionsTabMarkup +
    (qrOnly ? '' : '<button class="account-tab" type="button" id="account-tab-audio" data-account-tab="audio" role="tab" aria-selected="false" aria-controls="account-panel-audio" tabindex="-1"><img src="icons/music-note-2-linear.svg" alt=""><span>Audio</span></button>') +
    '<button class="account-tab" type="button" id="account-tab-customization" data-account-tab="customization" role="tab" aria-selected="false" aria-controls="account-panel-customization" tabindex="-1"><img src="icons/settings-linear.svg" alt=""><span>Customization</span></button>' +
    '</nav></aside><div class="account-modal-content">' +
    '<section class="account-panel" id="account-panel-details" data-account-panel="details" role="tabpanel" tabindex="0" aria-labelledby="account-tab-details">' +
    '<h3 class="account-section-heading">Account Details</h3>' +
    '<div class="account-detail-card account-discord-card"><div class="account-discord-profile">' +
    discordAvatarMarkup(user, { id: 'hso-account-discord-avatar', variant: 'account-discord-avatar-stack' }) +
    '<div class="account-discord-identity"><h4 class="account-detail-title">Discord account</h4><p id="hso-account-discord-name" class="account-detail-value">' + displayName + '</p><p id="hso-account-discord-username" class="account-detail-note">@' + username + '</p></div></div></div>' +
    '<div class="account-detail-card"><h4 class="account-detail-title"><img src="icons/letter-linear.svg" alt="">Email</h4>' +
    (accountEmail ? '<p id="hso-account-email" class="account-detail-value">' + accountEmail + '</p>' + '<span id="hso-account-email-verified" class="account-detail-status"' + (emailVerified ? '' : ' hidden') + '><img src="icons/check-circle-linear.svg" alt="">' + (emailVerified ? 'Verified by Discord' : '') + '</span>' + '<p id="hso-account-email-note" class="account-detail-note">Email address associated with this account.</p>' : '<p id="hso-account-email" class="account-detail-value">No email available from Discord</p><span id="hso-account-email-verified" class="account-detail-status" hidden><img src="icons/check-circle-linear.svg" alt=""></span><p id="hso-account-email-note" class="account-detail-note">Discord did not return an email address for this account.</p>') +
    '</div>' +
    '<div class="account-security-grid">' +
    '<div class="account-detail-card"><h4 class="account-detail-title"><img src="icons/lock-password-linear.svg" alt="">Password</h4>' +
    '<form id="hso-password-form" class="hso-security-form"><label' + (securityState.passwordEnabled ? '' : ' hidden') + '>Current password<input id="hso-current-password" type="password" autocomplete="current-password" maxlength="128"></label><label>New password<input id="hso-new-password" type="password" autocomplete="new-password" minlength="12" maxlength="128" required></label><label>Confirm new password<input id="hso-confirm-password" type="password" autocomplete="new-password" minlength="12" maxlength="128" required></label><button class="grades-button primary" type="submit">' + (securityState.passwordEnabled ? 'Update password' : 'Set password') + '</button></form><p class="account-detail-note" id="hso-password-status" role="status" aria-live="polite">' + (securityState.passwordEnabled ? 'Password sign-in is enabled.' : 'Set up your password soon after signing in with Discord.') + '</p></div>' +
    '<div class="account-detail-card"><h4 class="account-detail-title"><img src="icons/key-linear.svg" alt="">Passkeys</h4><span class="account-feature-status" id="hso-passkey-count"' + (securityState.passkeys.length ? '' : ' hidden') + '>' + securityState.passkeys.length + ' of 5 registered</span>' + passkeyRowsMarkup + '<button class="grades-button primary" id="hso-passkey-add" type="button"' + (securityState.passkeys.length >= 5 ? ' disabled' : '') + '>Add a passkey</button><p class="account-detail-note" id="hso-passkey-status" role="status" aria-live="polite"></p></div>' +
    '<div class="account-detail-card"><h4 class="account-detail-title"><img src="icons/shield-check-linear.svg" alt="">Authenticator app</h4>' +
    '<button class="grades-button primary" id="hso-totp-start" type="button"' + (securityState.authenticatorEnabled ? ' hidden' : '') + '>Set up authenticator app</button><div id="hso-totp-setup" hidden><img id="hso-totp-qr" class="hso-totp-qr" alt="Authenticator setup QR code" hidden><p class="account-detail-note">Scan this QR code or enter the secret key manually.</p><code id="hso-totp-secret" class="hso-totp-secret"></code><form id="hso-totp-confirm-form" class="hso-security-form"><label>6-digit verification code<input id="hso-totp-confirm-code" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="6" required></label><button class="grades-button primary" type="submit">Verify and enable</button></form></div>' +
    '<button class="grades-button" id="hso-totp-disable" style="margin-top:1%" type="button' + (securityState.authenticatorEnabled ? '' : ' hidden') + '>Disable authenticator app</button><div id="hso-totp-recovery" hidden><p class="account-detail-note">Save these recovery codes somewhere safe. Each code can be used once.</p><pre id="hso-totp-recovery-codes"></pre></div><p class="account-detail-note" id="hso-totp-message" role="status" aria-live="polite"></p></div>' +
    '</div>' +
    '</section>' +
    connectionsPanelMarkup +
    (qrOnly ? '' : '<section class="account-panel" id="account-panel-audio" data-account-panel="audio" role="tabpanel" tabindex="0" aria-labelledby="account-tab-audio" hidden><h3 class="account-section-heading">Audio</h3><p class="account-section-description">Choose your listening quality and tune the sound of HSoCrack Music.</p><div id="hso-audio-settings" class="hso-audio-panel">Loading Audio settings…</div></section>') +
    '<section class="account-panel" id="account-panel-customization" data-account-panel="customization" role="tabpanel" tabindex="0" aria-labelledby="account-tab-customization" hidden>' +
    '<h3 class="account-section-heading">Customization</h3><p class="account-section-description">Shape the HSoCrack interface to match your style. Changes preview instantly.</p>' +
    '<div class="customization-group"><div class="customization-group-heading"><h4>Interface style</h4></div>' +
    '<div class="customization-theme-grid" id="hso-theme-grid">' +
    '<button class="customization-theme-choice" type="button" data-hso-theme-choice="liquid-glass" aria-pressed="true"><span class="customization-theme-preview preview-liquid-glass"></span><span class="customization-theme-copy"><strong>Liquid Glass</strong><small>Refractive glass surfaces, live optics and layered depth</small></span></button>' +
    '<button class="customization-theme-choice" type="button" data-hso-theme-choice="material-3" aria-pressed="false"><span class="customization-theme-preview preview-material-3"></span><span class="customization-theme-copy"><strong>Material 3</strong><small>Tonal color, playful shapes, clear hierarchy</small></span></button>' +
    '<button class="customization-theme-choice" type="button" data-hso-theme-choice="frutiger-aero" aria-pressed="false"><span class="customization-theme-preview preview-frutiger-aero"></span><span class="customization-theme-copy"><strong>Frutiger Aero</strong><small>Optimistic sky, water, and organic gloss</small></span></button>' +
    '<button class="customization-theme-choice" type="button" data-hso-theme-choice="dorfic" aria-pressed="false"><span class="customization-theme-preview preview-dorfic"></span><span class="customization-theme-copy"><strong>DORFic</strong><small>Daylight, orange, red, and graphic futurism</small></span></button>' +
    '<button class="customization-theme-choice" type="button" data-hso-theme-choice="y2k" aria-pressed="false"><span class="customization-theme-preview preview-y2k"></span><span class="customization-theme-copy"><strong>Y2K</strong><small>Chrome, gel buttons, iridescent highlights</small></span></button>' +
    '<button class="customization-theme-choice" type="button" data-hso-theme-choice="aqua" aria-pressed="false"><span class="customization-theme-preview preview-aqua"></span><span class="customization-theme-copy"><strong>Aqua</strong><small>Classic Mac blue gel controls and pinstripes</small></span></button>' +
    '<button class="customization-theme-choice" type="button" data-hso-theme-choice="material-3-glass" aria-pressed="false"><span class="customization-theme-preview preview-material-3-glass"></span><span class="customization-theme-copy"><strong>Material 3 (Glass)</strong><small>Expressive tones, translucent layers, spring motion</small></span></button>' +
    '<button class="customization-theme-choice" type="button" data-hso-theme-choice="fluent" aria-pressed="false"><span class="customization-theme-preview preview-fluent"></span><span class="customization-theme-copy"><strong>Windows 11 Fluent</strong><small>Mica foundations, transient acrylic, quiet depth</small></span></button>' +
    '<button class="customization-theme-choice" type="button" data-hso-theme-choice="neumorphism" aria-pressed="false"><span class="customization-theme-preview preview-neumorphism"></span><span class="customization-theme-copy"><strong>Neumorphism</strong><small>Soft extruded surfaces and inset controls</small></span></button>' +
    '<button class="customization-theme-choice" type="button" data-hso-theme-choice="minimal" aria-pressed="false"><span class="customization-theme-preview preview-minimal"></span><span class="customization-theme-copy"><strong>Minimal</strong><small>Flat surfaces, typography, and restraint</small></span></button>' +
    '<button class="customization-theme-choice" type="button" data-hso-theme-choice="cyberpunk" aria-pressed="false"><span class="customization-theme-preview preview-cyberpunk"></span><span class="customization-theme-copy"><strong>Cyberpunk</strong><small>Noir panels, neon cyan and magenta</small></span></button>' +
    '<button class="customization-theme-choice" type="button" data-hso-theme-choice="retro-terminal" aria-pressed="false"><span class="customization-theme-preview preview-retro-terminal"></span><span class="customization-theme-copy"><strong>Retro Terminal</strong><small>Monospace, phosphor green, hard edges</small></span></button>' +
    '</div>' +
    '</div>' +
    '<div class="customization-group"><div class="customization-group-heading"><h4>Looks</h4></div>' +
    '<div class="customization-controls">' +
    '<div class="customization-background-row"><label class="customization-field customization-background-field">Background<select class="customization-control" id="hso-background-effect"><option value="heatwave">Heatwave</option><option value="antigravity">Antigravity</option><option value="aero-shards">Aero Shards</option><option value="crt-warp">CRT Warp</option><option value="gradient-waves">Gradient Waves</option><option value="faulty-terminal">Faulty Terminal</option><option value="iridescence">Iridescence</option></select></label>' +
    '<section class="customization-background-colors" aria-labelledby="hso-background-colors-title"><div class="customization-background-colors-heading"><h5 id="hso-background-colors-title">Background colors</h5><span class="customization-background-colors-count" id="hso-background-colors-count">1 / 8</span></div><div class="customization-background-colors-list" id="hso-background-colors" aria-label="Dashboard background color stops"></div><div class="customization-background-palette-actions"><button class="customization-background-add" id="hso-background-color-add" type="button">Add color</button><button class="customization-background-pick" id="hso-background-color-pick" type="button">Pick from screen</button></div></section></div>' +
    '<div class="customization-wallpaper-field"><label class="customization-field">Wallpaper</label><div class="customization-color-row"><button class="customization-wallpaper-button" id="hso-wallpaper-open" type="button" aria-haspopup="dialog" aria-expanded="false" aria-controls="hso-wallpaper-overlay"><span>Wallpapers</span></button></div></div>' +
    '<label class="customization-field">Site font<select class="customization-control" id="hso-site-font"><option value="system">System default</option></select></label>' +
    '<label class="customization-switch-row" for="hso-animated-album-covers"><span class="customization-switch-copy"><strong>Animated album covers</strong><small>Subtle motion on album artwork throughout Music.</small></span><input class="customization-switch-input" id="hso-animated-album-covers" type="checkbox"><span class="customization-switch-track" aria-hidden="true"></span></label>' +
    '</div>' +
    '<div class="customization-actions"><button class="customization-reset" id="hso-appearance-reset" type="button">Reset appearance</button></div>' +
    '<p class="customization-status" id="hso-customization-status" role="status" aria-live="polite" hidden></p></div>' +
    '</section>' +
    '</div></div>' +
    '</section>' +
    '<section class="wallpaper-overlay" id="hso-wallpaper-overlay" role="dialog" aria-modal="true" aria-label="Choose a wallpaper" aria-hidden="true" hidden>' +
    '<button class="wallpaper-overlay-backdrop" type="button" data-wallpaper-close aria-label="Close wallpapers"></button>' +
    '<div class="wallpaper-modal"><button class="wallpaper-modal-close" id="hso-wallpaper-close" type="button" aria-label="Close wallpaper gallery">×</button>' +
    '<div class="wallpaper-grid" id="hso-wallpaper-grid" aria-label="Available wallpapers"></div></div></section>' +
    '</div>' +
    '<div class="hso-security-confirm-overlay" id="hso-password-confirm-overlay" hidden aria-hidden="true">' +
    '<button class="hso-security-confirm-backdrop" type="button" data-password-confirm-close aria-label="Close password confirmation"></button>' +
    '<section class="hso-security-confirm-modal" role="dialog" aria-modal="true" aria-labelledby="hso-password-confirm-title">' +
    '<button class="hso-security-confirm-close" type="button" data-password-confirm-close aria-label="Close">×</button>' +
    '<h3 id="hso-password-confirm-title">Confirm password change</h3>' +
    '<p>Confirm this update with one of the security methods registered to your account.</p>' +
    '<div class="hso-security-confirm-factor" id="hso-password-confirm-totp-option" hidden><label for="hso-password-confirm-totp-code">Authenticator app code</label><input id="hso-password-confirm-totp-code" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="6-digit code"><button class="grades-button primary" id="hso-password-confirm-totp" type="button">Confirm with authenticator app</button></div>' +
    '<button class="grades-button primary" id="hso-password-confirm-passkey" type="button" hidden>Use a passkey</button>' +
    '<button class="grades-button primary" id="hso-password-confirm-current" type="button" hidden>Confirm with current password</button>' +
    '<p class="hso-security-confirm-status" id="hso-password-confirm-status" role="status" aria-live="polite"></p>' +
    '</section></div>' +
    '<script type="module" src="/assets/web/account.js?v=account-color-picker-material-icons-20270102-r3"></script><script type="module" src="/assets/web/security.js?v=supabase-passkey-challenge-purpose-readiness-20261229"></script><script type="module" src="/assets/web/heatwave.js?v=dashboard-stockton-palette-20261225"></script><script type="module" src="/assets/web/backgrounds.bundle.js?v=liquid-glass-visible-refraction-20261228-r4"></script><script type="module" src="/assets/web/liquid-glass-system.js?v=liquid-glass-local-control-backdrop-20261230-r8"></script><script type="module" src="/assets/web/greeting.js?v=stockton-personal-greeting-rewrite-200-20261230-r2"></script>' +
    '<script type="module" src="/assets/web/money-jar.js?v=money-jar-fill-animation-rebuild-20261230-r2"></script>' +
    (qrOnly ? '' :
      '<script type="module" src="/assets/web/grades.js?v=grades-auto-check-render-20261230-r1"></script>' +
      '<script type="module" src="/assets/web/jupiter.js?v=jupiter-connections-20261224"></script>' +
      '<script type="module" src="/assets/web/apple-private-player.js?v=apple-private-eme-20270102-r1"></script>' +
      '<script type="module" src="/assets/web/music-connections.js?v=music-token-connect-20270102-r1"></script>' +
      '<script type="module" src="/assets/web/music.js?v=music-home-icon-algorithm-20270102-r1"></script>' +
      '<script type="module" src="/assets/web/games.js?v=games-page-20261230-r1"></script>' +
      '<script type="module" src="/assets/web/movies.js?v=movies-page-20261230-r1"></script>' +
      '<script type="module" src="/assets/web/audio-settings.js?v=audio-crossfade-slider-20270102-r2"></script>' +
      '<script type="module" src="/assets/web/app-pages.js?v=music-fixed-scroll-layout-20270102-r1"></script>') +
    '</body></html>';
}

const DEFAULT_AUDIO_SETTINGS = Object.freeze({
  quality: 'high-quality',
  autoMixEnabled: true,
  autoMixAdaptive: true,
  eq: Object.freeze([0, 0, 0, 0, 0]),
  normalize: false,
  gapless: true,
  crossfadeSeconds: 0,
  lyricProviders: Object.freeze([
    'Apple Music', 'lrc.red', 'PaxSenix', 'BiniLyrics', 'BetterLyrics Portato',
    'BetterLyrics', 'LyricsPlus', 'Unison', 'AMLL TTML DB', 'Zarz', 'LastWave',
    'KuGou', 'LRCLIB (LYRICSFILE FORMAT)', 'YouTube Music', 'Spotify', 'Genius',
  ]),
});

function normalizeAudioSettings(value = {}) {
  const input = value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  const allowedLyrics = DEFAULT_AUDIO_SETTINGS.lyricProviders;
  const lyricOrder = Array.isArray(input.lyricProviders) ? input.lyricProviders : allowedLyrics;
  const lyrics = [...new Set(lyricOrder.filter((name) => allowedLyrics.includes(name)))];
  for (const provider of allowedLyrics) if (!lyrics.includes(provider)) lyrics.push(provider);
  const eq = Array.isArray(input.eq) ? input.eq : DEFAULT_AUDIO_SETTINGS.eq;
  return {
    quality: ['high-quality', 'lossless', 'hi-res-lossless', 'dolby-atmos'].includes(input.quality)
      ? input.quality : DEFAULT_AUDIO_SETTINGS.quality,
    autoMixEnabled: input.autoMixEnabled !== false,
    autoMixAdaptive: input.autoMixAdaptive !== false,
    eq: DEFAULT_AUDIO_SETTINGS.eq.map((_, index) => {
      const parsed = Number(eq[index]);
      return Number.isFinite(parsed) ? Math.max(-12, Math.min(12, Math.round(parsed))) : 0;
    }),
    normalize: input.normalize === true,
    gapless: input.gapless !== false,
    crossfadeSeconds: Number.isFinite(Number(input.crossfadeSeconds))
      ? Math.max(0, Math.min(12, Math.round(Number(input.crossfadeSeconds))))
      : 0,
    lyricProviders: lyrics,
  };
}

function derEcdsaSignatureToJose(signature, coordinateBytes = 32) {
  const bytes = Buffer.from(signature || []);
  let offset = 0;
  if (bytes[offset++] !== 0x30) throw new Error('APPLE_MUSIC_SIGNATURE_INVALID');
  let sequenceLength = bytes[offset++];
  if (sequenceLength & 0x80) {
    const count = sequenceLength & 0x7f;
    if (count < 1 || count > 2 || offset + count > bytes.length) throw new Error('APPLE_MUSIC_SIGNATURE_INVALID');
    sequenceLength = 0;
    for (let index = 0; index < count; index += 1) sequenceLength = (sequenceLength << 8) | bytes[offset++];
  }
  if (offset + sequenceLength !== bytes.length || bytes[offset++] !== 0x02) throw new Error('APPLE_MUSIC_SIGNATURE_INVALID');
  const rLength = bytes[offset++];
  const r = bytes.subarray(offset, offset + rLength);
  offset += rLength;
  if (bytes[offset++] !== 0x02) throw new Error('APPLE_MUSIC_SIGNATURE_INVALID');
  const sLength = bytes[offset++];
  const s = bytes.subarray(offset, offset + sLength);
  if (offset + sLength !== bytes.length || !r.length || !s.length) throw new Error('APPLE_MUSIC_SIGNATURE_INVALID');
  const trimInteger = (value) => {
    let result = Buffer.from(value);
    while (result.length > coordinateBytes && result[0] === 0) result = result.subarray(1);
    if (result.length > coordinateBytes) throw new Error('APPLE_MUSIC_SIGNATURE_INVALID');
    return Buffer.concat([Buffer.alloc(coordinateBytes - result.length), result]);
  };
  return Buffer.concat([trimInteger(r), trimInteger(s)]);
}

export function createAppleMusicDeveloperToken(env = process.env, nowMs = Date.now()) {
  const teamId = String(env.APPLE_MUSIC_TEAM_ID || '').trim();
  const keyId = String(env.APPLE_MUSIC_KEY_ID || '').trim();
  const privateKey = String(env.APPLE_MUSIC_PRIVATE_KEY || '').replace(/\\n/g, '\n').trim();
  if (!teamId || !keyId || !privateKey) return '';
  if (!/^[A-Za-z0-9]{10}$/.test(teamId) || !/^[A-Za-z0-9]{10}$/.test(keyId) ||
      !privateKey.includes('BEGIN PRIVATE KEY')) throw new Error('APPLE_MUSIC_CREDENTIALS_INVALID');
  const issuedAt = Math.floor(Number(nowMs) / 1000);
  if (!Number.isSafeInteger(issuedAt) || issuedAt <= 0) throw new Error('APPLE_MUSIC_CLOCK_INVALID');
  const header = Buffer.from(JSON.stringify({ alg: 'ES256', kid: keyId, typ: 'JWT' })).toString('base64url');
  const payload = Buffer.from(JSON.stringify({
    iss: teamId,
    iat: issuedAt,
    exp: issuedAt + 60 * 60,
  })).toString('base64url');
  const signingInput = header + '.' + payload;
  const signer = createSign('SHA256');
  signer.update(signingInput);
  signer.end();
  const signature = derEcdsaSignatureToJose(signer.sign(privateKey));
  return signingInput + '.' + signature.toString('base64url');
}

function parseAvatarUrl(user) {
  const discordId = String(user?.id || '');
  const avatarHash = String(user?.avatar || '');
  if (!/^\d{15,25}$/.test(discordId) || !/^[A-Za-z0-9_-]{1,128}$/.test(avatarHash)) return '';
  return '/api/account/avatar';
}

function parseAvatarDecorationAsset(user) {
  const asset = String(user?.avatar_decoration_data?.asset || user?.avatar_decoration || '').trim();
  return /^[A-Za-z0-9_-]{1,128}$/.test(asset) ? asset : '';
}

function avatarDecorationImageUrl(asset) {
  const value = String(asset || '').trim();
  return /^[A-Za-z0-9_-]{1,128}$/.test(value)
    ? 'https://cdn.discordapp.com/avatar-decoration-presets/' + encodeURIComponent(value) + '.png'
    : '';
}

function discordAvatarMarkup(user, { id = '', variant = '' } = {}) {
  const avatarUrl = String(user?.avatarUrl || '').trim();
  const decorationUrl = avatarDecorationImageUrl(user?.discordAvatarDecorationAsset);
  const initial = String(user?.username || 'U').slice(0, 1).toUpperCase();
  const avatarId = id ? ' id="' + escapeHtml(id) + '"' : '';
  const avatar = avatarUrl
    ? '<img' + avatarId + ' class="discord-avatar-image dashboard-account-avatar" src="' +
      escapeHtml(avatarUrl) + '" alt="" draggable="false">'
    : '<span' + avatarId + ' class="discord-avatar-image dashboard-account-avatar dashboard-account-avatar-fallback">' +
      escapeHtml(initial) + '</span>';
  const decoration = decorationUrl
    ? '<img class="discord-avatar-decoration" src="' + escapeHtml(decorationUrl) +
      '" alt="" aria-hidden="true" draggable="false">'
    : '';
  return '<span class="discord-avatar-stack' + (variant ? ' ' + escapeHtml(variant) : '') +
    '" aria-hidden="true">' + avatar + decoration + '</span>';
}

async function discordFetch(url, options, fetchImpl) {
  const response = await fetchImpl(url, {
    ...options,
    signal: AbortSignal.timeout(12000),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error('Discord API request failed with status ' + response.status + '.');
    error.status = response.status;
    throw error;
  }
  return data;
}

export function createWebServer({
  env = process.env,
  store: suppliedStore = null,
  fetchImpl = fetch,
  logger = console,
  lyricMixerService = null,
  activityArtworkService = null,
  jupiterBrowserAdapter = null,
  stateFile = null,
} = {}) {
  const config = authConfiguration(env);
  const credentialEncryptionKey = String(env.WEB_CREDENTIAL_ENCRYPTION_KEY || '').trim();
  const postQuantumSeed = String(env.WEB_POST_QUANTUM_ENCRYPTION_SEED || '').trim();
  // Production must never silently fall back to plaintext/legacy account-store encryption.
  // Keep the compatibility path available to local development and explicit test stores.
  if (String(env.NODE_ENV || '').trim().toLowerCase() === 'production' && !postQuantumSeed && !suppliedStore) {
    throw new Error('WEB_POST_QUANTUM_ENCRYPTION_SEED is required in production; refusing to start with an unprotected or legacy account store.');
  }
  const credentialVault = credentialEncryptionKey ? new CredentialVault(credentialEncryptionKey) : null;
  const store = suppliedStore || new WebStore(env.WEB_APP_DATA_FILE || './data/webapp.json', {
    encryptionKey: credentialEncryptionKey,
    postQuantumSeed,
  });
  if (!suppliedStore && !postQuantumSeed) {
    logger.warn?.('[web] WEB_POST_QUANTUM_ENCRYPTION_SEED is not configured; the account database is using legacy AES or plaintext storage until post-quantum encryption is enabled.');
  } else if (!suppliedStore && store.postQuantumVault) {
    logger.info?.('[web] Member account storage uses ML-KEM-768 hybrid encryption via ' + store.postQuantumVault.backend + '.');
  }
  if (!credentialEncryptionKey) {
    logger.warn?.('[web] WEB_CREDENTIAL_ENCRYPTION_KEY is not configured; Jupiter credential storage is disabled.');
  }
  if (!config.userIds.size && config.usernames.size) {
    logger.warn?.('[web] The enrollment allowlist still uses mutable Discord usernames. Configure WEB_ALLOWED_DISCORD_USER_IDS to use immutable account IDs.');
  }
  // Vercel connects directly to Cloudflare Browser Run using server-only credentials.
  // No separate Render browser service or public browser proxy is required.
  const configuredJupiterBrowserAdapter = typeof jupiterBrowserAdapter === 'function'
    ? jupiterBrowserAdapter
    : (env.CLOUDFLARE_ACCOUNT_ID && env.CLOUDFLARE_API_TOKEN
      ? createJupiterBrowserAdapter({ env })
      : null);
  let jupiterAutomation = null;
  function getJupiterAutomation() {
    if (!jupiterAutomation) {
      jupiterAutomation = new JupiterAutomationService({
        store,
        vault: credentialVault,
        adapter: configuredJupiterBrowserAdapter,
      });
    }
    return jupiterAutomation;
  }
  const loginBackgroundFile = path.resolve(String(env.WEB_LOGIN_BACKGROUND_FILE ||
    path.join(process.cwd(), 'assets', 'web', 'd8680b1c1576ecc8.svg')));
  const discordLoginIconFile = path.resolve(path.join(process.cwd(), 'assets', 'web', '5abc27131b4da101245e010771dff1cdbefd7f38.svg'));
  const discordLoginFontFile = path.resolve(path.join(process.cwd(), 'assets', 'web', '67110b10efb84547ce5e8ef7_ABCGintoDiscordNord-Bold.woff2'));
  const failedAttempts = new Map();
  const apiRateLimits = new Map();
  const spotifySessionTokenCache = new Map();
  let musicAddonChain = null;
  const guildMemberCache = new Map();
  let minecraftAgentManifestCache = null;
  let minecraftAgentManifestPending = null;
  const activityStateFile = path.resolve(String(stateFile || env.STATE_FILE || './data/state.json'));
  let lastActivityPlaybackSignature = '';
  logger.info?.('[activity] Shared playback state configured.');
  const activityLyrics = new Map();
  const activityArtwork = new Map();
  const activitySessions = new Map();
  const activityMediaTokens = new Map();
  let jupiterIconCache = null;
  let jupiterIconPending = null;

  async function getJupiterIconAsset() {
    if (jupiterIconCache && jupiterIconCache.expiresAt > Date.now()) return jupiterIconCache;
    if (jupiterIconPending) return jupiterIconPending;

    const pending = (async () => {
      try {
        const upstream = await fetchSafeActivityResource(fetchImpl, JUPITER_ICON_SOURCE, {
          headers: { Accept: 'image/png' },
        }, 8_000);
        const finalUrl = new URL(upstream.url || JUPITER_ICON_SOURCE);
        const contentType = String(upstream.headers.get('content-type') || '')
          .split(';', 1)[0].trim().toLowerCase();
        const declaredLength = Number(upstream.headers.get('content-length') || 0);
        if (!upstream.ok || finalUrl.hostname !== 'login.jupitered.com' ||
            finalUrl.pathname !== '/media/icon_jupiter_32.png' ||
            contentType !== 'image/png' ||
            (declaredLength > 0 && declaredLength > JUPITER_ICON_MAX_BYTES) ||
            !upstream.body) {
          try { await upstream.body?.cancel(); } catch {}
          throw new Error('JUPITER_ICON_UPSTREAM_INVALID');
        }

        const reader = upstream.body.getReader();
        const chunks = [];
        let totalBytes = 0;
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          totalBytes += value.byteLength;
          if (totalBytes > JUPITER_ICON_MAX_BYTES) {
            try { await reader.cancel(); } catch {}
            throw new Error('JUPITER_ICON_TOO_LARGE');
          }
          chunks.push(Buffer.from(value));
        }
        const body = Buffer.concat(chunks, totalBytes);
        const pngSignature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
        if (body.length < pngSignature.length || !body.subarray(0, 8).equals(pngSignature)) {
          throw new Error('JUPITER_ICON_INVALID_PNG');
        }
        return {
          body,
          contentType: 'image/png',
          cacheControl: 'public, max-age=21600, stale-while-revalidate=3600',
          expiresAt: Date.now() + 6 * 60 * 60 * 1000,
        };
      } catch (error) {
        logger.warn?.('[web] Jupiter brand icon unavailable; using local fallback.');
        return {
          body: JUPITER_ICON_FALLBACK,
          contentType: 'image/svg+xml; charset=utf-8',
          cacheControl: 'public, max-age=300',
          expiresAt: Date.now() + 5 * 60 * 1000,
        };
      }
    })();

    jupiterIconPending = pending;
    try {
      jupiterIconCache = await pending;
      return jupiterIconCache;
    } finally {
      if (jupiterIconPending === pending) jupiterIconPending = null;
    }
  }
  let activityLyricsService = lyricMixerService;
  function getActivityLyricsService() {
    if (!activityLyricsService) {
      activityLyricsService = new LyricMixerService({ fetchImpl, timeoutMs: 1800 });
    }
    return activityLyricsService;
  }
  let activityArtService = activityArtworkService;
  function getActivityArtService() {
    if (!activityArtService) {
      activityArtService = new ActivityArtworkService({
        fetchImpl,
        musApiBaseUrl: env.MUS_API_BASE_URL || env.MUS_API_BASE || env.musaudio_api_base,
      });
    }
    return activityArtService;
  }

  function logActivityPlayback(snapshot) {
    const signature = snapshot.playing && snapshot.track
      ? 'playing:' + String(snapshot.track.id)
      : 'idle:' + String(snapshot.sourceStatus || 'unknown');
    if (signature === lastActivityPlaybackSignature) return;
    lastActivityPlaybackSignature = signature;
    if (snapshot.playing && snapshot.track) {
      logger.info?.('[activity] Detected HSoCrack playback: ' +
        String(snapshot.track.title || 'Unknown track').slice(0, 100) + ' — ' +
        String(snapshot.track.artist || 'Unknown artist').slice(0, 100) + '.');
    } else if (snapshot.sourceStatus === 'idle') {
      logger.info?.('[activity] HSoCrack state is readable; no track is currently playing.');
    } else {
      logger.warn?.('[activity] Playback state unavailable (' +
        String(snapshot.sourceStatus || 'unknown') +
        '). The Activity and bot must use the same STATE_FILE.');
    }
  }

  function activitySession(request) {
    const token = activityBearer(request);
    if (!token) return null;
    const key = digest(token);
    const session = activitySessions.get(key);
    if (!session) return null;
    if (session.expiresAt <= Date.now()) {
      activitySessions.delete(key);
      return null;
    }
    return session;
  }

  function consumeActivityPoll(session, now = Date.now()) {
    const recent = (Array.isArray(session.pollRequests) ? session.pollRequests : [])
      .filter((timestamp) => Number.isFinite(timestamp) &&
        now - timestamp >= 0 && now - timestamp < ACTIVITY_POLL_WINDOW_MS);
    if (recent.length >= ACTIVITY_POLL_LIMIT) {
      session.pollRequests = recent;
      return false;
    }
    recent.push(now);
    session.pollRequests = recent;
    return true;
  }

  function issueActivityMediaToken(session, trackId) {
    const key = String(trackId);
    const now = Date.now();
    const existing = session.mediaTokens?.get(key);
    if (existing && existing.expiresAt > now + 30_000) return existing.token;
    if (existing) activityMediaTokens.delete(digest(existing.token));

    const token = randomBytes(32).toString('base64url');
    const record = {
      userId: session.userId,
      trackId: key,
      expiresAt: Math.min(session.expiresAt, now + ACTIVITY_MEDIA_TOKEN_TTL_MS),
    };
    if (!session.mediaTokens) session.mediaTokens = new Map();
    session.mediaTokens.set(key, { token, expiresAt: record.expiresAt });
    activityMediaTokens.set(digest(token), record);
    for (const [hash, entry] of activityMediaTokens) {
      if (entry.expiresAt <= now) activityMediaTokens.delete(hash);
    }
    while (activityMediaTokens.size > 1000) {
      activityMediaTokens.delete(activityMediaTokens.keys().next().value);
    }
    return token;
  }

  function activityMediaTicket(token, trackId) {
    if (!token || String(token).length > 128) return null;
    const hash = digest(token);
    const record = activityMediaTokens.get(hash);
    if (!record) return null;
    if (record.expiresAt <= Date.now() || record.trackId !== String(trackId)) {
      activityMediaTokens.delete(hash);
      return null;
    }
    return record;
  }

  function startActivityLyrics(track) {
    const key = String(track.id);
    let entry = activityLyrics.get(key);
    if (entry && (entry.status === 'loading' || entry.expiresAt > Date.now())) return entry;
    if (entry) activityLyrics.delete(key);

    entry = { status: 'loading', result: null, expiresAt: Number.MAX_SAFE_INTEGER, promise: null };
    activityLyrics.set(key, entry);
    entry.promise = Promise.resolve().then(() => getActivityLyricsService().fetchTrack({
      ...track,
      duration: Number(track.durationMs || 0) / 1000,
    })).then((result) => {
      const tokens = Array.isArray(result?.tokens) ? result.tokens : [];
      if (tokens.length) {
        entry.status = 'available';
        entry.result = {
          provider: String(result.provider || 'Synced lyrics'),
          tokens,
          attribution: result.attribution || null,
        };
        entry.expiresAt = Date.now() + 6 * 60 * 60 * 1000;
      } else {
        entry.status = 'unavailable';
        entry.result = null;
        entry.expiresAt = Date.now() + 10 * 60 * 1000;
      }
      return entry.result;
    }).catch((error) => {
      logger.warn('[activity] Syllable lyrics lookup failed: ' + String(error?.message || error).slice(0, 140));
      entry.status = 'unavailable';
      entry.result = null;
      entry.expiresAt = Date.now() + 10 * 60 * 1000;
      return null;
    }).finally(() => {
      entry.promise = null;
      while (activityLyrics.size > 100) activityLyrics.delete(activityLyrics.keys().next().value);
    });
    return entry;
  }

  function startActivityArtwork(track) {
    const key = String(track.id);
    let entry = activityArtwork.get(key);
    if (entry && (entry.status === 'loading' || entry.expiresAt > Date.now())) return entry;
    if (entry) activityArtwork.delete(key);

    entry = { status: 'loading', result: null, expiresAt: Number.MAX_SAFE_INTEGER, promise: null };
    activityArtwork.set(key, entry);
    entry.promise = getActivityArtService().lookup(track).then((result) => {
      entry.result = result || { staticUrl: '', animatedUrl: '', source: null };
      entry.status = entry.result.staticUrl || entry.result.animatedUrl ? 'ready' : 'unavailable';
      entry.expiresAt = Date.now() + (entry.status === 'ready' ? 6 * 60 * 60 * 1000 : 30 * 60 * 1000);
      return entry.result;
    }).catch((error) => {
      logger.warn('[activity] Artwork lookup failed: ' + String(error?.message || error).slice(0, 140));
      entry.result = { staticUrl: '', animatedUrl: '', source: null };
      entry.status = 'unavailable';
      entry.expiresAt = Date.now() + 30 * 60 * 1000;
      return entry.result;
    }).finally(() => {
      entry.promise = null;
      while (activityArtwork.size > 100) activityArtwork.delete(activityArtwork.keys().next().value);
    });
    return entry;
  }

  function isRateLimited(ip, now = Date.now()) {
    const entry = failedAttempts.get(ip);
    if (!entry) return false;
    if (entry.until <= now) {
      failedAttempts.delete(ip);
      return false;
    }
    return entry.count >= MAX_FAILED_LOGINS;
  }

  function recordFailedAttempt(ip, now = Date.now()) {
    const previous = failedAttempts.get(ip);
    const entry = !previous || previous.until <= now
      ? { count: 1, until: now + AUTH_WINDOW_MS }
      : { count: previous.count + 1, until: previous.until };
    failedAttempts.set(ip, entry);
    if (failedAttempts.size > 5000) {
      for (const [key, value] of failedAttempts) {
        if (value.until <= now) failedAttempts.delete(key);
      }
      while (failedAttempts.size > 5000) failedAttempts.delete(failedAttempts.keys().next().value);
    }
  }

  function getMusicAddonChain() {
    if (musicAddonChain) return musicAddonChain;
    const manifestUrls = [
      env.BITCHORD_ADDON_MANIFEST_URL || env.ADDON_MANIFEST_URL,
      env.BITCHORD_PC_ADDON_MANIFEST_URL || env.ADDON_FALLBACK_1_MANIFEST_URL,
      env.ADDON_FALLBACK_2_MANIFEST_URL,
    ].map((value) => String(value || '').trim()).filter(Boolean);
    const lastWaveManifestUrls = [
      env.LASTWAVE_ADDON_MANIFEST_URL,
      env.LASTWAVE_ADDON_FALLBACK_1_MANIFEST_URL,
      env.LASTWAVE_ADDON_FALLBACK_2_MANIFEST_URL,
    ].map((value) => String(value || '').trim()).filter(Boolean);
    if (!manifestUrls.length && !lastWaveManifestUrls.length) return null;
    musicAddonChain = new AddonChain(manifestUrls, {
      lastWaveManifestUrls,
      lastWaveClientSecret: String(env.LASTWAVE_ADDON_CLIENT_SECRET || '').trim(),
      jamendoClientId: String(env.JAMENDO_CLIENT_ID || '').trim(),
      audiusRestreamAuthorized: String(env.AUDIUS_RESTREAM_AUTHORIZED || '').trim().toLowerCase() === 'true',
    });
    return musicAddonChain;
  }

  function consumeRateLimit(key, limit, windowMs, now = Date.now()) {
    const previous = apiRateLimits.get(key);
    const entry = !previous || previous.until <= now
      ? { count: 1, until: now + windowMs }
      : { count: previous.count + 1, until: previous.until };
    apiRateLimits.set(key, entry);
    if (apiRateLimits.size > 5000) {
      for (const [candidate, value] of apiRateLimits) {
        if (value.until <= now) apiRateLimits.delete(candidate);
      }
      while (apiRateLimits.size > 5000) apiRateLimits.delete(apiRateLimits.keys().next().value);
    }
    return entry.count <= limit;
  }

  function isOriginalApproved(user) {
    if (!user) return false;
    return config.userIds.size
      ? config.userIds.has(String(user.discordId))
      : config.usernames.has(normalizeUsername(user.username));
  }

  function isMoneyJarQrGenerator(user) {
    return Boolean(user && user.moneyJarQrGenerator && !isOriginalApproved(user));
  }

  function isMoneyJarContributor(user) {
    return isOriginalApproved(user);
  }

  function isSiteEntryApproved(user) {
    return isOriginalApproved(user) || isMoneyJarQrGenerator(user);
  }

  async function getLoginEligibility(user) {
    if (!user) return { allowed: false, reason: 'account_missing' };
    const membership = await getGuildMember(user.discordId);
    if (!membership.ok) return { allowed: false, unavailable: true, reason: 'guild_verification_unavailable' };
    if (!membership.member) return { allowed: false, reason: 'not_in_discord_server' };
    if (membership.member.pending === true) {
      return { allowed: false, reason: 'membership_screening_incomplete' };
    }
    const roles = Array.isArray(membership.member.roles) ? membership.member.roles : [];
    const roleApproved = roles.includes(config.accessRoleId);
    return {
      allowed: isSiteEntryApproved(user) || roleApproved,
      reason: isSiteEntryApproved(user) || roleApproved
        ? ''
        : 'not_on_original_list_or_access_role',
    };
  }

  async function banLoginAttempt(request, user, reason) {
    const keys = accessBanKeys(request, config.trustProxy, config.cloudflareProxySecret);
    await store.addAccessBan({
      ...keys,
      discordId: String(user?.discordId || ''),
      reason: reason || 'access_not_granted',
    });
  }

  async function checkMinecraftXboxForLogin(user) {
    if (!user?.minecraftOAuthTokens?.accessToken) return { verified: false };
    try {
      const connection = await refreshMinecraftXboxConnection(user);
      return {
        verified: Boolean(connection?.verified === true && connection.revoked !== true),
      };
    } catch (error) {
      logger.warn?.('[mc-whitelist] Xbox verification is temporarily unavailable during sign-in (HTTP ' +
        String(error?.status || 'unknown') + ').');
      return { verified: false, unavailable: true };
    }
  }

  function hasRecentStrongAuth(user, now = Date.now()) {
    const latest = Math.max(
      Number(user?.lastOAuthLoginAt || 0),
      Number(user?.lastPasswordLoginAt || 0),
      Number(user?.lastPasskeyLoginAt || 0),
    );
    return latest > 0 && now - latest >= 0 && now - latest <= 10 * 60_000;
  }

  function getWebAuthnContext(request) {
    const origin = String(request.headers.origin || '').trim();
    if (!origin || !config.frontendOrigins.has(origin)) return null;
    try {
      const parsed = new URL(origin);
      if (parsed.protocol !== 'https:' || parsed.origin !== origin || parsed.username || parsed.password) return null;
      return { origin: parsed.origin, rpId: parsed.hostname };
    } catch { return null; }
  }

  async function readSecurityJson(request, maxBytes = 24 * 1024) {
    if (!/^application\/json(?:\s*;|$)/i.test(String(request.headers['content-type'] || ''))) {
      throw new Error('JSON_REQUIRED');
    }
    return readActivityJsonBody(request, maxBytes);
  }

  function securityFeaturesAvailable(response) {
    if (store.securityFeaturesReady === false) {
      sendJson(response, 503, { ok: false, error: 'SECURITY_FEATURES_NOT_READY' });
      return false;
    }
    return true;
  }

  async function sendSecurityLogin(user, response) {
    const sessionToken = randomBytes(32).toString('base64url');
    await store.createSession(sessionToken, user.discordId);
    const dashboard = config.frontendUrl ? new URL('dashboard.html', config.frontendUrl) : null;
    sendJson(response, 200, {
      ok: true,
      redirect: dashboard ? dashboard.href : '/',
      sessionToken: dashboard ? sessionToken : '',
    }, dashboard ? {} : {
      'Set-Cookie': cookie(SESSION_COOKIE, sessionToken, Math.floor(SESSION_TTL_MS / 1000)),
    });
  }

  async function currentUser(request) {
    const cookies = parseCookies(request.headers.cookie);
    const authorization = String(request.headers.authorization || '').trim();
    const bearer = /^Bearer ([A-Za-z0-9_-]{40,64})$/i.exec(authorization);
    const sessionToken = cookies[SESSION_COOKIE] || bearer?.[1] || '';
    if (!sessionToken) return null;
    const user = await store.getUserForSession(sessionToken);
    if (!user) return null;
    const matchesConfiguredGenerator = config.moneyJarQrGeneratorUsername &&
      normalizeUsername(user.username) === config.moneyJarQrGeneratorUsername &&
      !isOriginalApproved(user);
    if (matchesConfiguredGenerator && !user.moneyJarQrGenerator) {
      return store.saveUser({
        discordId: user.discordId,
        moneyJarQrGenerator: true,
        jupiterCredentials: null,
        jupiterConnectedAt: null,
        grades: [],
        gradesUpdatedAt: null,
      });
    }
    return user;
  }

  function musicOAuthConfig(provider) {
    const selected = String(provider || '').toLowerCase();
    if (selected === 'youtube') {
      const clientId = String(env.YOUTUBE_CLIENT_ID || env.GOOGLE_CLIENT_ID || '').trim();
      const clientSecret = String(env.YOUTUBE_CLIENT_SECRET || env.GOOGLE_CLIENT_SECRET || '').trim();
      const redirectUri = String(env.YOUTUBE_REDIRECT_URI || env.GOOGLE_REDIRECT_URI ||
        'https://hsocrack.vercel.app/auth/music/youtube/callback').trim();
      let validRedirect = false;
      try { const parsed = new URL(redirectUri); validRedirect = parsed.protocol === 'https:' || parsed.hostname === 'localhost'; } catch {}
      return {
        provider: 'youtube', clientId, clientSecret, redirectUri,
        ready: Boolean(clientId && clientSecret && validRedirect),
        authorizeUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
        tokenUrl: 'https://oauth2.googleapis.com/token',
        scopes: ['openid', 'email', 'profile', 'https://www.googleapis.com/auth/youtube.readonly'],
      };
    }
    return null;
  }

  function musicProviderSetupStatus() {
    return {
      youtube: { configured: true, label: 'YouTube Music', playbackProvider: true },
      spotify: { configured: true, label: 'Spotify library and recommendations only', readOnly: true },
      apple: { configured: true, label: 'Apple Music' },
    };
  }

  function normalizeSpotifySpDc(value) {
    let clean = String(value || '').trim();
    if (clean.startsWith('sp_dc=')) clean = clean.slice(6).trim();
    if (clean.length < 16 || clean.length > 8192 || !/^[A-Za-z0-9._~%+=/-]+$/.test(clean)) return '';
    return clean;
  }

  async function requestSpotifySessionAccessToken(spDc) {
    const response = await fetchImpl('https://open.spotify.com/get_access_token?reason=transport&productType=web_player', {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        Cookie: 'sp_dc=' + spDc,
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36',
      },
      cache: 'no-store',
      redirect: 'manual',
      signal: AbortSignal.timeout(12000),
    });
    const payload = await response.json().catch(() => ({}));
    const accessToken = String(payload.accessToken || payload.access_token || '').trim();
    if (!response.ok || !accessToken) return null;
    let expiresAtMs = Number(payload.accessTokenExpirationTimestampMs || payload.expiresAtMs || payload.expires_at || 0);
    if (expiresAtMs > 0 && expiresAtMs < 1_000_000_000_000) expiresAtMs *= 1000;
    if (!Number.isFinite(expiresAtMs) || expiresAtMs <= Date.now()) {
      expiresAtMs = Date.now() + Math.max(60, Number(payload.expiresIn) || 3300) * 1000;
    }
    return { accessToken, expiresAtMs };
  }

  async function getSpotifySessionAccessToken(user) {
    const discordId = String(user?.discordId || '');
    const spDc = normalizeSpotifySpDc(user?.musicConnections?.spotify?.spDc);
    if (!discordId || !spDc) return '';
    const cached = spotifySessionTokenCache.get(discordId);
    if (cached && cached.expiresAtMs > Date.now() + 60_000) return cached.accessToken;
    try {
      const session = await requestSpotifySessionAccessToken(spDc);
      if (!session) {
        spotifySessionTokenCache.delete(discordId);
        return '';
      }
      spotifySessionTokenCache.set(discordId, session);
      return session.accessToken;
    } catch {
      spotifySessionTokenCache.delete(discordId);
      return '';
    }
  }

  async function getMusicProviderAccessToken(user, provider) {
    const selected = String(provider || '').toLowerCase();
    if (selected !== 'youtube' || !user?.discordId) return '';
    const connection = user.musicConnections?.[selected];
    if (!connection?.accessToken) return '';
    const now = Date.now();
    if (Number(connection.expiresAtMs || 0) > now + 60_000) return String(connection.accessToken);
    if (!connection.refreshToken) return '';
    const oauth = musicOAuthConfig(selected);
    if (!oauth?.ready) return '';
    const form = new URLSearchParams({
      grant_type: 'refresh_token',
      refresh_token: String(connection.refreshToken),
      client_id: oauth.clientId,
    });
    if (selected === 'youtube') form.set('client_secret', oauth.clientSecret);
    let response;
    try {
      response = await fetchImpl(oauth.tokenUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
        body: form,
        signal: AbortSignal.timeout(10000),
      });
    } catch {
      return '';
    }
    const payload = await response.json().catch(() => ({}));
    if (!response.ok || !payload.access_token) return '';
    const nextConnection = {
      ...connection,
      accessToken: String(payload.access_token),
      refreshToken: String(payload.refresh_token || connection.refreshToken),
      expiresAtMs: now + Math.max(60, Number(payload.expires_in) || 3600) * 1000,
      scope: String(payload.scope || connection.scope || ''),
      needsAuthorization: false,
      refreshedAtMs: now,
    };
    await store.saveUser({
      discordId: user.discordId,
      musicConnections: {
        ...(user.musicConnections || {}),
        [selected]: nextConnection,
      },
    });
    return nextConnection.accessToken;
  }

  async function enrichSpotifyLibraryFlags(accessToken, tracks) {
    const rows = Array.isArray(tracks) ? tracks : [];
    const ids = rows.filter((track) => /^spotify:track:[A-Za-z0-9]{10,40}$/.test(String(track?.uri || '')));
    if (!ids.length || !accessToken) return rows;
    for (let offset = 0; offset < ids.length; offset += 40) {
      const batch = ids.slice(offset, offset + 40);
      try {
        const url = new URL('https://api.spotify.com/v1/me/library/contains');
        url.searchParams.set('uris', batch.map((track) => String(track.uri)).join(','));
        const response = await fetchImpl(url, {
          headers: { Authorization: 'Bearer ' + accessToken, Accept: 'application/json' },
          signal: AbortSignal.timeout(8000),
        });
        if (!response.ok) continue;
        const flags = await response.json().catch(() => []);
        if (!Array.isArray(flags)) continue;
        batch.forEach((track, index) => { track.inLibrary = flags[index] === true; });
      } catch { /* Missing library flags should not block a playlist or album from opening. */ }
    }
    return rows;
  }

  async function getGuildMember(discordId) {
    const key = String(discordId || '');
    if (!config.guildId || !config.botToken || !/^\d{15,25}$/.test(key)) {
      return { ok: false, status: 503 };
    }
    const cached = guildMemberCache.get(key);
    if (cached && cached.expiresAt > Date.now()) return cached.promise || cached.value;
    const promise = (async () => {
      try {
        const response = await fetchImpl(
          'https://discord.com/api/v10/guilds/' + encodeURIComponent(config.guildId) +
          '/members/' + encodeURIComponent(key),
          { headers: { Authorization: 'Bot ' + config.botToken }, signal: AbortSignal.timeout(12000) },
        );
        if (response.status === 404) return { ok: true, member: null };
        if (!response.ok) return { ok: false, status: response.status };
        const member = await response.json().catch(() => null);
        if (!member || typeof member !== 'object' || Array.isArray(member)) return { ok: false, status: 502 };
        return { ok: true, member };
      } catch {
        return { ok: false, status: 502 };
      }
    })();
    guildMemberCache.set(key, { promise, expiresAt: Date.now() + 60_000 });
    const result = await promise;
    if (result.ok) guildMemberCache.set(key, { value: result, expiresAt: Date.now() + 60_000 });
    else guildMemberCache.delete(key);
    return result;
  }


  async function refreshMinecraftXboxConnection(user) {
    const credentials = user?.minecraftOAuthTokens;
    if (!credentials?.accessToken) return null;
    let tokens = { ...credentials };
    const now = Date.now();

    if (Number(tokens.expiresAtMs || 0) <= now + 60_000) {
      if (!tokens.refreshToken || !config.clientSecret) {
        await store.saveUser({ ...user, minecraftXboxConnection: null,
          minecraftOAuthTokens: { ...tokens, accessToken: '', refreshToken: '', needsAuthorization: true } });
        return null;
      }
      try {
        const refreshed = await discordFetch('https://discord.com/api/v10/oauth2/token', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
          body: new URLSearchParams({
            client_id: config.clientId,
            client_secret: config.clientSecret,
            grant_type: 'refresh_token',
            refresh_token: tokens.refreshToken,
          }),
        }, fetchImpl);
        tokens = {
          ...tokens,
          accessToken: String(refreshed.access_token || ''),
          refreshToken: String(refreshed.refresh_token || tokens.refreshToken),
          expiresAtMs: now + Math.max(60, Number(refreshed.expires_in) || 604800) * 1000,
          needsAuthorization: false,
        };
        if (!tokens.accessToken) throw new Error('Discord token refresh returned no access token.');
        await store.saveUser({ ...user, minecraftOAuthTokens: tokens });
        user = { ...user, minecraftOAuthTokens: tokens };
      } catch (error) {
        if ([400, 401].includes(Number(error?.status))) {
          await store.saveUser({ ...user, minecraftXboxConnection: null,
            minecraftOAuthTokens: { ...tokens, accessToken: '', refreshToken: '', needsAuthorization: true } });
          return null;
        }
        throw error;
      }
    }

    const checkIntervalMs = 15 * 60_000;
    if (Number(tokens.lastConnectionsCheckAtMs || 0) > now - checkIntervalMs &&
        Number(tokens.expiresAtMs || 0) > now + 60_000) {
      const cached = user.minecraftXboxConnection;
      return cached?.verified === true && cached.revoked !== true
        ? cached : null;
    }

    let connections;
    try {
      connections = await discordFetch('https://discord.com/api/v10/users/@me/connections', {
        headers: { Authorization: 'Bearer ' + tokens.accessToken },
      }, fetchImpl);
    } catch (error) {
      if ([400, 401, 403].includes(Number(error?.status))) {
        await store.saveUser({ ...user, minecraftXboxConnection: null,
          minecraftOAuthTokens: { ...tokens, accessToken: '', refreshToken: '', needsAuthorization: true } });
        return null;
      }
      throw error;
    }

    const xboxConnection = verifiedXboxConnection(connections);
    tokens.lastConnectionsCheckAtMs = now;
    await store.saveUser({
      ...user,
      minecraftXboxConnection: xboxConnection
        ? { ...xboxConnection, linkedAtMs: user.minecraftXboxConnection?.linkedAtMs || now }
        : null,
      minecraftOAuthTokens: tokens,
    });
    return xboxConnection;
  }

  function clearOAuthCookies() {
    return [clearCookie(STATE_COOKIE), clearCookie(VERIFIER_COOKIE)];
  }

  let botAvatarCache = { url: '', fetchedAt: 0, pending: null };
  let faviconCache = { image: null, fetchedAt: 0, pending: null };
  let stocktonWeatherCache = { value: null, fetchedAt: 0, pending: null };
  async function getStocktonWeather() {
    if (Date.now() - stocktonWeatherCache.fetchedAt < 10 * 60 * 1000) {
      return stocktonWeatherCache.value;
    }
    if (stocktonWeatherCache.pending) return stocktonWeatherCache.pending;
    stocktonWeatherCache.pending = (async () => {
      const url = new URL('https://api.open-meteo.com/v1/forecast');
      url.searchParams.set('latitude', '37.9577');
      url.searchParams.set('longitude', '-121.2908');
      url.searchParams.set('current', 'temperature_2m,apparent_temperature,relative_humidity_2m,is_day,precipitation,rain,showers,snowfall,weather_code,cloud_cover,wind_speed_10m');
      url.searchParams.set('temperature_unit', 'fahrenheit');
      url.searchParams.set('wind_speed_unit', 'mph');
      url.searchParams.set('timezone', 'America/Los_Angeles');
      try {
        const upstream = await fetchImpl(url, {
          headers: { Accept: 'application/json' },
          signal: AbortSignal.timeout(8000),
        });
        if (!upstream.ok) throw new Error('Open-Meteo returned HTTP ' + upstream.status + '.');
        const payload = await upstream.json();
        const current = payload?.current;
        const weatherCode = Number(current?.weather_code);
        const temperatureF = Number(current?.temperature_2m);
        if (!Number.isFinite(weatherCode) || !Number.isFinite(temperatureF)) {
          throw new Error('Open-Meteo returned incomplete current weather.');
        }
        return {
          weatherCode,
          temperatureF,
          apparentTemperatureF: Number.isFinite(Number(current.apparent_temperature))
            ? Number(current.apparent_temperature) : null,
          humidity: Number.isFinite(Number(current.relative_humidity_2m))
            ? Number(current.relative_humidity_2m) : null,
          windMph: Number.isFinite(Number(current.wind_speed_10m))
            ? Number(current.wind_speed_10m) : null,
          cloudCoverPercent: Number.isFinite(Number(current.cloud_cover))
            ? Number(current.cloud_cover) : null,
          precipitationMm: Number.isFinite(Number(current.precipitation))
            ? Number(current.precipitation) : null,
          rainMm: Number.isFinite(Number(current.rain))
            ? Number(current.rain) : null,
          showersMm: Number.isFinite(Number(current.showers))
            ? Number(current.showers) : null,
          snowfallCm: Number.isFinite(Number(current.snowfall))
            ? Number(current.snowfall) : null,
          isDay: Number(current.is_day) === 1,
          condition: describeStocktonWeather(weatherCode),
        };
      } catch (error) {
        logger.warn('[web] Stockton weather lookup failed: ' + String(error?.message || error).slice(0, 150));
        return null;
      }
    })().then((value) => {
      stocktonWeatherCache = { value, fetchedAt: Date.now(), pending: null };
      return value;
    }).catch((error) => {
      stocktonWeatherCache = { value: null, fetchedAt: Date.now(), pending: null };
      throw error;
    });
    return stocktonWeatherCache.pending;
  }

  async function getBotAvatarUrl() {
    if (!config.botToken) return '';
    if (Date.now() - botAvatarCache.fetchedAt < 60 * 60 * 1000) return botAvatarCache.url;
    if (botAvatarCache.pending) return botAvatarCache.pending;
    botAvatarCache.pending = (async () => {
      try {
        const application = await discordFetch('https://discord.com/api/v10/applications/@me', {
          headers: { Authorization: 'Bot ' + config.botToken },
        }, fetchImpl);
        if (String(application.id || '') !== config.clientId) {
          throw new Error('The configured Discord bot token belongs to a different application.');
        }
        const iconFormat = String(application.icon || '').startsWith('a_') ? 'gif' : 'png';
        const url = application.id && application.icon
          ? 'https://cdn.discordapp.com/app-icons/' + encodeURIComponent(application.id) + '/' +
            encodeURIComponent(application.icon) + '.' + iconFormat + '?size=128'
          : '';
        botAvatarCache = { url, fetchedAt: Date.now(), pending: null };
        return url;
      } catch (error) {
        logger.warn('[web] Could not load the HSoCrack Discord app icon: ' + String(error?.message || error).slice(0, 160));
        botAvatarCache = { url: '', fetchedAt: Date.now(), pending: null };
        return '';
      }
    })();
    return botAvatarCache.pending;
  }

  async function getFaviconImage() {
    const cacheLifetimeMs = 60 * 60 * 1000;
    if (faviconCache.fetchedAt && Date.now() - faviconCache.fetchedAt < cacheLifetimeMs) {
      return faviconCache.image;
    }
    if (faviconCache.pending) return faviconCache.pending;

    faviconCache.pending = (async () => {
      const iconUrl = await getBotAvatarUrl();
      if (!iconUrl) throw new Error('The Discord application has no configured icon.');
      const upstream = await fetchImpl(iconUrl, {
        headers: { Accept: 'image/png,image/gif,image/jpeg,image/webp' },
        signal: AbortSignal.timeout(8000),
      });
      if (!upstream.ok) throw new Error('Discord application icon returned HTTP ' + upstream.status + '.');
      const imageType = String(upstream.headers.get('content-type') || '')
        .split(';', 1)[0].trim().toLowerCase();
      if (!['image/png', 'image/gif', 'image/jpeg', 'image/webp'].includes(imageType)) {
        throw new Error('Discord application icon returned an unsupported image type.');
      }
      const imageBytes = Buffer.from(await upstream.arrayBuffer());
      if (!imageBytes.length || imageBytes.length > 2 * 1024 * 1024) {
        throw new Error('Discord application icon is empty or too large.');
      }
      return { bytes: imageBytes, contentType: imageType };
    })().then((image) => {
      faviconCache = { image, fetchedAt: Date.now(), pending: null };
      return image;
    }).catch((error) => {
      logger.warn?.('[web] Discord application icon unavailable; no substitute favicon will be served: ' +
        String(error?.message || error).slice(0, 150));
      faviconCache = { image: null, fetchedAt: Date.now(), pending: null };
      return null;
    });
    return faviconCache.pending;
  }

  const server = createServer({ maxHeaderSize: 16 * 1024 }, async (request, response) => {
    try {
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('X-Frame-Options', 'DENY');
    response.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive, nosnippet');
    response.setHeader('X-Download-Options', 'noopen');
    response.setHeader('Referrer-Policy', 'no-referrer');
    response.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=()');
    response.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    response.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
    response.setHeader('X-DNS-Prefetch-Control', 'off');
    response.setHeader('Origin-Agent-Cluster', '?1');
    response.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    response.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    response.setHeader('Content-Security-Policy', "default-src 'none'; script-src 'self' 'wasm-unsafe-eval' https://cdn.jsdelivr.net https://static.cloudflareinsights.com https://js-cdn.music.apple.com; worker-src 'self' blob: https://cdn.jsdelivr.net; connect-src 'self' https://cdn.jsdelivr.net https://cdn.discordapp.net https://tessdata.projectnaptha.com https://huggingface.co https://*.huggingface.co https://*.hf.co https://font-cdn-hoster-mus-api.vercel.app https://api.music.apple.com https://www.googleapis.com https://oauth2.googleapis.com; media-src 'self' blob: https:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; img-src 'self' data: blob: https://cdn.discordapp.net https://discord.com https://image.tmdb.org https://*.media-amazon.com https://images-na.ssl-images-amazon.com https://i.scdn.co https://*.mzstatic.com https://yt3.ggpht.com https://i.ytimg.com; font-src 'self' data: https://fonts.gstatic.com https://font-cdn-hoster-mus-api.vercel.app; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self' https://discord.com https://accounts.google.com");
    const requestTarget = String(request.url || '/');
    if (Buffer.byteLength(requestTarget, 'utf8') > MAX_REQUEST_TARGET_BYTES) {
      response.writeHead(414, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
      response.end('URI too long');
      return;
    }
    let requestUrl;
    try {
      requestUrl = new URL(requestTarget, 'http://localhost');
    } catch {
      response.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
      response.end('Bad request');
      return;
    }
    const pathname = requestUrl.pathname;
    const requestOrigin = String(request.headers.origin || '').trim();
    const allowFrontendOrigin = Boolean(requestOrigin && config.frontendOrigins.has(requestOrigin));
    if (allowFrontendOrigin) {
      response.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
      response.setHeader('Access-Control-Allow-Origin', requestOrigin);
      response.setHeader('Access-Control-Allow-Credentials', 'true');
      response.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, POST, PUT, DELETE, OPTIONS');
      response.setHeader('Access-Control-Allow-Headers', 'Accept, Content-Type, Authorization');
      response.setHeader('Access-Control-Max-Age', '600');
      response.setHeader('Vary', 'Origin');
    }
    if (request.method === 'OPTIONS') {
      if (!allowFrontendOrigin) {
        response.writeHead(403, { 'Cache-Control': 'no-store' });
        response.end();
        return;
      }
      response.writeHead(204, { 'Cache-Control': 'no-store' });
      response.end();
      return;
    }
    const isRootOAuthCallback = pathname === '/' && ['code', 'state', 'error'].some((key) => requestUrl.searchParams.has(key));
    const isLoginAttemptPath = pathname === '/auth/discord' ||
      pathname === '/auth/discord/callback' || pathname.startsWith('/auth/music/') || isRootOAuthCallback ||
      pathname === '/auth/password' || pathname === '/auth/password/totp' ||
      pathname === '/auth/passkey/options' || pathname === '/auth/passkey/verify' ||
      pathname === '/auth/session/activate';
    // Let Discord OAuth reach the identity, membership, and Xbox checks.
    // Dashboard access is still granted only after the server role/original
    // account check succeeds; existing browser/network bans do not skip those checks.
    const isDiscordOAuthEntry = pathname === '/auth/discord' ||
      pathname === '/auth/discord/callback' || isRootOAuthCallback;
    if (isLoginAttemptPath && !isDiscordOAuthEntry && await store.isAccessBanned(
      accessBanKeys(request, config.trustProxy, config.cloudflareProxySecret)
    )) {
      const message = 'Access from this browser or network has been blocked. You can close this site.';
      if (pathname === '/auth/discord' || pathname === '/auth/discord/callback' || isRootOAuthCallback) {
        sendHtml(response, 403, page(null, false, message), { 'Cache-Control': 'no-store' });
      } else {
        sendJson(response, 403, { ok: false, error: 'ACCESS_BLOCKED' });
      }
      return;
    }

    if (pathname === '/auth/music/spotify/start' || pathname === '/auth/music/spotify/callback' ||
        pathname === '/api/music/spotify/device/start' || pathname === '/api/music/spotify/device/poll' ||
        pathname === '/api/music/spotify/token' || pathname === '/api/music/spotify/search' ||
        pathname === '/api/music/spotify/recently-played' || pathname === '/api/music/spotify/artist') {
      sendJson(response, 410, { ok: false, error: 'SPOTIFY_LIBRARY_ONLY' });
      return;
    }

    const musicAuthSegments = pathname.split('/');
    const musicAuthMatch = musicAuthSegments.length === 5 &&
      musicAuthSegments[1] === 'auth' && musicAuthSegments[2] === 'music' &&
      ['youtube'].includes(musicAuthSegments[3]) &&
      ['start', 'callback'].includes(musicAuthSegments[4])
      ? [null, musicAuthSegments[3], musicAuthSegments[4]] : null;
    if (musicAuthMatch) {
      if (request.method !== 'GET') {
        sendJson(response, 405, { ok: false, error: 'METHOD_NOT_ALLOWED' }, { Allow: 'GET' });
        return;
      }
      const provider = musicAuthMatch[1];
      const action = musicAuthMatch[2];
      const user = await currentUser(request);
      if (!user) {
        response.writeHead(302, { Location: '/', 'Cache-Control': 'no-store' });
        response.end();
        return;
      }
      const eligibility = await getLoginEligibility(user);
      if (!eligibility.allowed || isMoneyJarQrGenerator(user)) {
        sendHtml(response, eligibility.unavailable ? 503 : 403,
          page(null, false, eligibility.unavailable
            ? 'Discord membership verification is temporarily unavailable. Try again.'
            : 'Music connections are available only to approved HSoCrack members.'));
        return;
      }
      const oauth = musicOAuthConfig(provider);
      if (!oauth?.ready) {
        sendHtml(response, 503, page(null, false,
          provider === 'spotify'
            ? 'Spotify linking is not configured yet. The server needs its Spotify Client ID and registered callback URL.'
            : 'YouTube linking is not configured yet. The server needs its Google OAuth Client ID, Client Secret, and registered callback URL.'));
        return;
      }

      if (action === 'start') {
        const state = randomBytes(32).toString('base64url');
        const verifier = randomBytes(48).toString('base64url');
        const challenge = createHash('sha256').update(verifier).digest('base64url');
        const pending = {
          state,
          verifier,
          redirectUri: oauth.redirectUri,
          expiresAtMs: Date.now() + 10 * 60_000,
          startedAtMs: Date.now(),
        };
        await store.saveUser({
          discordId: user.discordId,
          providerOAuthPending: {
            ...(user.providerOAuthPending || {}),
            [provider]: pending,
          },
        });
        const authorize = new URL(oauth.authorizeUrl);
        authorize.searchParams.set('client_id', oauth.clientId);
        authorize.searchParams.set('response_type', 'code');
        authorize.searchParams.set('redirect_uri', oauth.redirectUri);
        authorize.searchParams.set('scope', oauth.scopes.join(' '));
        authorize.searchParams.set('state', state);
        authorize.searchParams.set('code_challenge_method', 'S256');
        authorize.searchParams.set('code_challenge', challenge);
        if (provider === 'spotify') {
          authorize.searchParams.set('show_dialog', 'true');
        } else {
          authorize.searchParams.set('access_type', 'offline');
          authorize.searchParams.set('prompt', 'consent');
          authorize.searchParams.set('include_granted_scopes', 'true');
        }
        response.writeHead(302, {
          Location: authorize.toString(),
          'Cache-Control': 'no-store',
          'Referrer-Policy': 'no-referrer',
        });
        response.end();
        return;
      }

      const state = String(requestUrl.searchParams.get('state') || '');
      const code = String(requestUrl.searchParams.get('code') || '');
      const providerError = String(requestUrl.searchParams.get('error') || '');
      const pending = user.providerOAuthPending?.[provider];
      const pendingValid = pending &&
        Number(pending.expiresAtMs) > Date.now() &&
        equalSecret(state, pending.state) &&
        equalSecret(String(pending.redirectUri || ''), oauth.redirectUri);
      const clearPending = async () => {
        const remaining = { ...(user.providerOAuthPending || {}) };
        delete remaining[provider];
        await store.saveUser({ discordId: user.discordId, providerOAuthPending: remaining });
      };
      const finish = (result) => {
        let destination;
        if (config.frontendUrl) {
          const frontendBase = new URL(config.frontendUrl);
          if (!frontendBase.pathname.endsWith('/')) frontendBase.pathname += '/';
          destination = new URL('dashboard.html', frontendBase);
        } else {
          destination = new URL('/dashboard.html', requestUrl.origin);
        }
        destination.searchParams.set('music_connection', result);
        destination.searchParams.set('provider', provider);
        destination.hash = 'music';
        response.writeHead(302, {
          Location: destination.toString(),
          'Cache-Control': 'no-store',
          'Referrer-Policy': 'no-referrer',
        });
        response.end();
      };
      if (!pendingValid || providerError || !code) {
        await clearPending();
        finish(providerError ? 'cancelled' : 'invalid');
        return;
      }

      try {
        const form = new URLSearchParams({
          grant_type: 'authorization_code',
          code,
          redirect_uri: oauth.redirectUri,
          client_id: oauth.clientId,
          code_verifier: String(pending.verifier),
        });
        if (provider === 'youtube') form.set('client_secret', oauth.clientSecret);
        const tokenResponse = await fetchImpl(oauth.tokenUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
          body: form,
          signal: AbortSignal.timeout(12000),
        });
        const tokenData = await tokenResponse.json().catch(() => ({}));
        if (!tokenResponse.ok || !tokenData.access_token) {
          throw new Error('MUSIC_PROVIDER_TOKEN_EXCHANGE_FAILED');
        }

        let profile = {};
        const profileUrl = provider === 'spotify'
          ? 'https://api.spotify.com/v1/me'
          : 'https://openidconnect.googleapis.com/v1/userinfo';
        try {
          const profileResponse = await fetchImpl(profileUrl, {
            headers: { Authorization: 'Bearer ' + String(tokenData.access_token), Accept: 'application/json' },
            signal: AbortSignal.timeout(9000),
          });
          if (profileResponse.ok) profile = await profileResponse.json().catch(() => ({}));
        } catch { /* Account linking does not depend on optional profile metadata. */ }

        const now = Date.now();
        const existing = user.musicConnections?.[provider] || {};
        const connection = {
          accessToken: String(tokenData.access_token),
          refreshToken: String(tokenData.refresh_token || existing.refreshToken || ''),
          tokenType: String(tokenData.token_type || 'Bearer'),
          scope: String(tokenData.scope || oauth.scopes.join(' ')),
          expiresAtMs: now + Math.max(60, Number(tokenData.expires_in) || 3600) * 1000,
          displayName: String(profile.display_name || profile.name || profile.given_name || '').slice(0, 120),
          email: String(profile.email || '').slice(0, 254),
          providerUserId: String(profile.id || profile.sub || '').slice(0, 128),
          linkedAtMs: existing.linkedAtMs || now,
          lastAuthorizedAtMs: now,
          needsAuthorization: false,
        };
        await store.saveUser({
          discordId: user.discordId,
          musicConnections: {
            ...(user.musicConnections || {}),
            [provider]: connection,
          },
          providerOAuthPending: (() => {
            const next = { ...(user.providerOAuthPending || {}) };
            delete next[provider];
            return next;
          })(),
        });
        finish('connected');
      } catch (error) {
        await clearPending();
        logger.warn?.('[music] ' + provider + ' authorization failed: ' + String(error?.message || error).slice(0, 120));
        finish('failed');
      }
      return;
    }

    if (pathname === '/healthz') {
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        response.writeHead(405, { Allow: 'GET, HEAD', 'Content-Type': 'text/plain; charset=utf-8' });
        response.end('Method not allowed');
        return;
      }
      response.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      const buildSha = String(env.HSO_BACKEND_BUILD_SHA || env.VERCEL_GIT_COMMIT_SHA || '').trim();
      response.end(request.method === 'HEAD' ? undefined : JSON.stringify({
        ok: true,
        service: 'hsocrack-web',
        ...(buildSha ? { buildSha } : {}),
      }));
      return;
    }

    if (pathname === '/minecraft/links') {
      if (request.method !== 'GET') {
        sendJson(response, 405, { ok: false, error: 'METHOD_NOT_ALLOWED' }, { Allow: 'GET' });
        return;
      }
      const expectedToken = String(env.MINECRAFT_SYNC_TOKEN || '').trim();
      const authorization = String(request.headers.authorization || '');
      const suppliedToken = authorization.slice(0, 7).toLowerCase() === 'bearer '
        ? authorization.slice(7).trim() : '';
      if (expectedToken.length < 32) {
        sendJson(response, 503, { ok: false, error: 'MINECRAFT_SYNC_NOT_CONFIGURED' });
        return;
      }
      if (!suppliedToken || !equalSecret(suppliedToken, expectedToken)) {
        sendJson(response, 401, { ok: false, error: 'UNAUTHORIZED' });
        return;
      }
      if (typeof store.listUsers !== 'function') {
        sendJson(response, 503, { ok: false, error: 'MINECRAFT_LINK_STORE_UNAVAILABLE' });
        return;
      }
      try {
        const users = await store.listUsers();
        const links = [];
        for (const user of users) {
          if (!user?.minecraftOAuthTokens?.accessToken) continue;
          const connection = await refreshMinecraftXboxConnection(user);
          if (!connection || connection.verified !== true || connection.revoked === true) continue;
          const gamertag = String(connection.name || '').trim();
          if (!gamertag) continue;
          links.push({
            discordId: String(user.discordId),
            gamertag,
            xboxConnectionId: String(connection.id || ''),
            verified: true,
            checkedAtMs: Date.now(),
          });
        }
        sendJson(response, 200, { ok: true, links });
      } catch (error) {
        logger.warn?.('[mc-whitelist] Private link feed failed: ' + String(error?.message || error).slice(0, 160));
        sendJson(response, 503, { ok: false, error: 'MINECRAFT_LINK_FEED_UNAVAILABLE' });
      }
      return;
    }

    if (pathname === '/minecraft/agent/manifest') {
      if (request.method !== 'GET') {
        sendJson(response, 405, { ok: false, error: 'METHOD_NOT_ALLOWED' }, { Allow: 'GET' });
        return;
      }
      const expectedToken = String(env.MINECRAFT_AGENT_TOKEN || '').trim();
      const authorization = String(request.headers.authorization || '');
      const suppliedToken = authorization.slice(0, 7).toLowerCase() === 'bearer '
        ? authorization.slice(7).trim() : '';
      if (expectedToken.length < 40 || expectedToken.length > 256) {
        sendJson(response, 503, { ok: false, error: 'MINECRAFT_AGENT_NOT_CONFIGURED' });
        return;
      }
      if (!suppliedToken || !equalSecret(suppliedToken, expectedToken)) {
        sendJson(response, 401, { ok: false, error: 'UNAUTHORIZED' });
        return;
      }
      if (!config.ready || typeof store.listUsers !== 'function') {
        sendJson(response, 503, { ok: false, error: 'MINECRAFT_AGENT_BACKEND_UNAVAILABLE' });
        return;
      }

      const cachedAt = Number(minecraftAgentManifestCache?.generatedAtMs || 0);
      if (minecraftAgentManifestCache && Date.now() >= cachedAt &&
          Date.now() - cachedAt < 45_000) {
        sendJson(response, 200, minecraftAgentManifestCache);
        return;
      }

      if (!minecraftAgentManifestPending) {
        minecraftAgentManifestPending = (async () => {
          const users = await store.listUsers();
          return buildMinecraftAgentManifest({
            users,
            getGuildMember,
            refreshXboxConnection: refreshMinecraftXboxConnection,
            fetchImpl,
            now: Date.now,
          });
        })();
      }

      try {
        const manifest = await minecraftAgentManifestPending;
        minecraftAgentManifestCache = manifest;
        sendJson(response, 200, manifest);
      } catch (error) {
        const safeError = String(error?.message || error)
          .split(String.fromCharCode(13)).join(' ')
          .split(String.fromCharCode(10)).join(' ')
          .split(String.fromCharCode(9)).join(' ')
          .slice(0, 180);
        logger.warn?.('[mc-agent] Could not build a complete whitelist manifest: ' + safeError);
        sendJson(response, 503, {
          ok: false,
          error: 'MINECRAFT_AGENT_MANIFEST_UNAVAILABLE',
        });
      } finally {
        minecraftAgentManifestPending = null;
      }
      return;
    }

    const isDiscordAuthFlow = pathname.startsWith('/auth/') || isRootOAuthCallback;
    if (!isDiscordAuthFlow) {
      const accessKeys = accessBanKeys(request, config.trustProxy, config.cloudflareProxySecret);
      const sessionUser = await currentUser(request);
      if (await store.isAccessBanned(accessKeys)) {
        if (pathname === '/' && (request.method === 'GET' || request.method === 'HEAD')) {
          sendHtml(response, 200, page(null, config.ready,
            'Sign in with Discord to verify your HSoCrack server membership and Xbox connection.'),
            { 'Cache-Control': 'no-store' });
          return;
        }
        if (pathname.startsWith('/api/')) sendJson(response, 403, { ok: false, error: 'ACCESS_BLOCKED' });
        else sendHtml(response, 403, page(null, false,
          'Access from this browser or network has been blocked. You can close this site.'));
        return;
      }
      if (config.ready && sessionUser && !isSiteEntryApproved(sessionUser)) {
        const membership = await getGuildMember(sessionUser.discordId);
        if (!membership.ok) {
          const message = 'Discord role verification is temporarily unavailable. Please try again.';
          if (pathname.startsWith('/api/')) sendJson(response, 503, { ok: false, error: 'ROLE_VERIFICATION_UNAVAILABLE' });
          else sendHtml(response, 503, page(null, config.ready, message));
          return;
        }
        const roles = Array.isArray(membership.member?.roles) ? membership.member.roles : [];
        const roleStillPresent = membership.member && membership.member.pending !== true && roles.includes(config.accessRoleId);
        if (!roleStillPresent) {
          await store.revokeSessions(sessionUser.discordId);
          await store.addAccessBan({ ...accessKeys, discordId: sessionUser.discordId, reason: 'access_role_missing' });
          if (pathname.startsWith('/api/')) sendJson(response, 403, { ok: false, error: 'SITE_ACCESS_NOT_APPROVED' });
          else sendHtml(response, 403, page(null, config.ready,
            'Your approved Discord role is no longer present. Access has been blocked.'), {
            'Set-Cookie': clearCookie(SESSION_COOKIE),
          });
          return;
        }
      }
    }


    const securityFactorRoutes = new Set([
      '/auth/password',
      '/auth/password/totp',
      '/auth/passkey/options',
      '/auth/passkey/verify',
      '/api/security/password',
      '/api/security/passkeys/register/options',
      '/api/security/passkeys/register/verify',
      '/api/security/passkeys',
      '/api/security/totp/setup',
      '/api/security/totp/confirm',
      '/api/security/totp/disable',
    ]);
    if (securityFactorRoutes.has(pathname) && !securityFeaturesAvailable(response)) return;

    if (pathname === '/auth/password') {
      if (request.method !== 'POST') {
        sendJson(response, 405, { ok: false, error: 'METHOD_NOT_ALLOWED' }, { Allow: 'POST' });
        return;
      }
      if (!sameOriginRequest(request, config.frontendOrigins)) {
        sendJson(response, 403, { ok: false, error: 'SAME_ORIGIN_REQUIRED' });
        return;
      }
      if (!securityFeaturesAvailable(response)) return;
      const ip = getRequestClientIp(request, config.trustProxy, config.cloudflareProxySecret);
      const limitKey = 'password-login:' + ip;
      if (!consumeRateLimit(limitKey, 6, 15 * 60_000)) {
        sendJson(response, 429, { ok: false, error: 'RATE_LIMITED' }, { 'Retry-After': '900' });
        return;
      }
      try {
        const body = await readSecurityJson(request, 4096);
        const user = await store.getUserByLoginIdentifier(body.identifier);
        if (!user) {
          recordFailedAttempt(ip);
          sendJson(response, 401, { ok: false, error: 'INVALID_IDENTIFIER' });
          return;
        }
        if (!user.passwordCredential) {
          recordFailedAttempt(ip);
          sendJson(response, 401, { ok: false, error: 'PASSWORD_SIGN_IN_UNAVAILABLE' });
          return;
        }
        const verified = await verifyPasswordCredential(body.password, user.passwordCredential);
        if (!verified) {
          recordFailedAttempt(ip);
          sendJson(response, 401, { ok: false, error: 'INVALID_PASSWORD' });
          return;
        }
        const eligibility = await getLoginEligibility(user);
        if (!eligibility.allowed) {
          if (!eligibility.unavailable) {
            await banLoginAttempt(request, user, eligibility.reason);
            recordFailedAttempt(ip);
          }
          sendJson(response, eligibility.unavailable ? 503 : 403, {
            ok: false,
            error: eligibility.unavailable ? 'ROLE_VERIFICATION_UNAVAILABLE' : 'ACCESS_BLOCKED',
          });
          return;
        }
        const xboxCheck = await checkMinecraftXboxForLogin(user);
        if (xboxCheck.unavailable) {
          sendJson(response, 503, { ok: false, error: 'MINECRAFT_XBOX_CHECK_UNAVAILABLE' });
          return;
        }
        if (!xboxCheck.verified) {
          sendJson(response, 403, { ok: false, error: 'MINECRAFT_XBOX_LINK_REQUIRED' });
          return;
        }
        failedAttempts.delete(ip);
        if (user.totp?.enabled) {
          const challengeId = randomBytes(24).toString('hex');
          await store.createAuthChallenge({
            challengeId,
            challenge: randomBytes(32).toString('base64url'),
            discordId: user.discordId,
            purpose: 'password_totp',
            context: {},
            expiresAtMs: Date.now() + 5 * 60_000,
          });
          sendJson(response, 200, { ok: true, requiresTotp: true, challengeId });
          return;
        }
        const updated = await store.updateUser(user.discordId, (current) => ({
          ...current,
          lastPasswordLoginAt: Date.now(),
          lastLoginAt: Date.now(),
        }));
        await sendSecurityLogin(updated, response);
      } catch (error) {
        if (error?.message === 'JSON_REQUIRED') {
          sendJson(response, 415, { ok: false, error: 'JSON_REQUIRED' });
        } else if (error?.message === 'SUPABASE_WEB_STORE_REQUEST_FAILED' || error?.status >= 500) {
          sendJson(response, 503, { ok: false, error: 'SECURITY_STORAGE_UNAVAILABLE' });
        } else {
          logger.warn('[web] Password sign-in failed: ' + String(error?.name || 'Error').slice(0, 80));
          sendJson(response, 401, { ok: false, error: 'INVALID_CREDENTIALS' });
        }
      }
      return;
    }

    if (pathname === '/auth/password/totp') {
      if (request.method !== 'POST') {
        sendJson(response, 405, { ok: false, error: 'METHOD_NOT_ALLOWED' }, { Allow: 'POST' });
        return;
      }
      if (!sameOriginRequest(request, config.frontendOrigins)) {
        sendJson(response, 403, { ok: false, error: 'SAME_ORIGIN_REQUIRED' });
        return;
      }
      if (!securityFeaturesAvailable(response)) return;
      const ip = getRequestClientIp(request, config.trustProxy, config.cloudflareProxySecret);
      if (!consumeRateLimit('password-totp:' + ip, 6, 5 * 60_000)) {
        sendJson(response, 429, { ok: false, error: 'RATE_LIMITED' }, { 'Retry-After': '300' });
        return;
      }
      try {
        const body = await readSecurityJson(request, 2048);
        const challenge = await store.takeAuthChallenge(body.challengeId, 'password_totp');
        if (!challenge) {
          sendJson(response, 400, { ok: false, error: 'AUTH_CHALLENGE_EXPIRED' });
          return;
        }
        const challengeUser = await store.getUser(challenge.discordId);
        if (!challengeUser) {
          sendJson(response, 401, { ok: false, error: 'INVALID_TOTP' });
          return;
        }
        const eligibility = await getLoginEligibility(challengeUser);
        if (!eligibility.allowed) {
          if (!eligibility.unavailable) {
            await banLoginAttempt(request, challengeUser, eligibility.reason);
          }
          sendJson(response, eligibility.unavailable ? 503 : 403, {
            ok: false, error: eligibility.unavailable ? 'ROLE_VERIFICATION_UNAVAILABLE' : 'ACCESS_BLOCKED',
          });
          return;
        }
        const xboxCheck = await checkMinecraftXboxForLogin(challengeUser);
        if (xboxCheck.unavailable) {
          sendJson(response, 503, { ok: false, error: 'MINECRAFT_XBOX_CHECK_UNAVAILABLE' });
          return;
        }
        if (!xboxCheck.verified) {
          sendJson(response, 403, { ok: false, error: 'MINECRAFT_XBOX_LINK_REQUIRED' });
          return;
        }
        const code = String(body.code || '');
        let updated;
        try {
          updated = await store.updateUser(challenge.discordId, (current) => {
            if (!current.totp?.enabled) throw new Error('INVALID_TOTP');
            const acceptedStep = verifyTotpCode(
              current.totp.secret, code, Number(current.totp.lastAcceptedStep ?? -1),
            );
            if (acceptedStep !== null) {
              return {
                ...current,
                totp: { ...current.totp, lastAcceptedStep: acceptedStep },
                lastPasswordLoginAt: Date.now(),
                lastLoginAt: Date.now(),
              };
            }
            const remainingCodes = consumeRecoveryCode(current.recoveryCodeHashes, code);
            if (!remainingCodes) throw new Error('INVALID_TOTP');
            return {
              ...current,
              recoveryCodeHashes: remainingCodes,
              lastPasswordLoginAt: Date.now(),
              lastLoginAt: Date.now(),
            };
          });
        } catch {
          recordFailedAttempt(ip);
          sendJson(response, 401, { ok: false, error: 'INVALID_TOTP' });
          return;
        }
        failedAttempts.delete(ip);
        await sendSecurityLogin(updated, response);
      } catch (error) {
        sendJson(response, error?.message === 'JSON_REQUIRED' ? 415 : 400, {
          ok: false, error: error?.message === 'JSON_REQUIRED' ? 'JSON_REQUIRED' : 'INVALID_REQUEST',
        });
      }
      return;
    }

    if (pathname === '/auth/passkey/options') {
      if (request.method !== 'POST') {
        sendJson(response, 405, { ok: false, error: 'METHOD_NOT_ALLOWED' }, { Allow: 'POST' });
        return;
      }
      if (!sameOriginRequest(request, config.frontendOrigins)) {
        sendJson(response, 403, { ok: false, error: 'SAME_ORIGIN_REQUIRED' });
        return;
      }
      if (!securityFeaturesAvailable(response)) return;
      const context = getWebAuthnContext(request);
      if (!context) {
        sendJson(response, 403, { ok: false, error: 'WEBAUTHN_ORIGIN_NOT_ALLOWED' });
        return;
      }
      const passkeyOptionsIp = getRequestClientIp(request, config.trustProxy, config.cloudflareProxySecret);
      if (!consumeRateLimit('passkey-options:' + passkeyOptionsIp, 10, 5 * 60_000)) {
        sendJson(response, 429, { ok: false, error: 'RATE_LIMITED' }, { 'Retry-After': '300' });
        return;
      }
      try {
        const body = await readSecurityJson(request, 4096);
        const identifier = String(body.identifier || '').trim();
        const user = identifier ? await store.getUserByLoginIdentifier(identifier) : null;
        const passkeys = Array.isArray(user?.passkeys) ? user.passkeys : [];
        if (identifier && (!user || !passkeys.length)) {
          sendJson(response, 404, { ok: false, error: 'PASSKEY_SIGN_IN_UNAVAILABLE' });
          return;
        }
        if (user) {
          const eligibility = await getLoginEligibility(user);
          if (!eligibility.allowed) {
            if (!eligibility.unavailable) {
              await banLoginAttempt(request, user, eligibility.reason);
            }
            sendJson(response, eligibility.unavailable ? 503 : 403, {
              ok: false, error: eligibility.unavailable ? 'ROLE_VERIFICATION_UNAVAILABLE' : 'ACCESS_BLOCKED',
            });
            return;
          }
          const xboxCheck = await checkMinecraftXboxForLogin(user);
          if (xboxCheck.unavailable) {
            sendJson(response, 503, { ok: false, error: 'MINECRAFT_XBOX_CHECK_UNAVAILABLE' });
            return;
          }
          if (!xboxCheck.verified) {
            sendJson(response, 403, { ok: false, error: 'MINECRAFT_XBOX_LINK_REQUIRED' });
            return;
          }
        }
        const authenticationOptions = {
          rpID: context.rpId,
          userVerification: 'required',
          timeout: 60_000,
        };
        if (user) {
          authenticationOptions.allowCredentials = passkeys.map((item) => ({
            id: item.id,
            transports: item.transports || [],
          }));
        }
        const options = await generateAuthenticationOptions(authenticationOptions);
        const challengeId = randomBytes(24).toString('hex');
        await store.createAuthChallenge({
          challengeId,
          challenge: options.challenge,
          discordId: user?.discordId || '',
          purpose: 'passkey_authentication',
          context,
          expiresAtMs: Date.now() + 5 * 60_000,
        });
        sendJson(response, 200, { ok: true, challengeId, options });
      } catch (error) {
        logger.warn('[web] Passkey authentication options failed: ' + String(error?.name || 'Error').slice(0, 80));
        sendJson(response, error?.message === 'JSON_REQUIRED' ? 415 : 503, {
          ok: false, error: error?.message === 'JSON_REQUIRED' ? 'JSON_REQUIRED' : 'PASSKEY_SERVICE_UNAVAILABLE',
        });
      }
      return;
    }

    if (pathname === '/auth/passkey/verify') {
      if (request.method !== 'POST') {
        sendJson(response, 405, { ok: false, error: 'METHOD_NOT_ALLOWED' }, { Allow: 'POST' });
        return;
      }
      if (!sameOriginRequest(request, config.frontendOrigins)) {
        sendJson(response, 403, { ok: false, error: 'SAME_ORIGIN_REQUIRED' });
        return;
      }
      if (!securityFeaturesAvailable(response)) return;
      const passkeyVerifyIp = getRequestClientIp(request, config.trustProxy, config.cloudflareProxySecret);
      if (!consumeRateLimit('passkey-verify:' + passkeyVerifyIp, 10, 5 * 60_000)) {
        sendJson(response, 429, { ok: false, error: 'RATE_LIMITED' }, { 'Retry-After': '300' });
        return;
      }
      try {
        const body = await readSecurityJson(request, 16 * 1024);
        const challenge = await store.takeAuthChallenge(body.challengeId, 'passkey_authentication');
        if (!challenge) {
          sendJson(response, 400, { ok: false, error: 'AUTH_CHALLENGE_EXPIRED' });
          return;
        }
        const responseBody = body.response || {};
        const challengeAccountId = String(challenge.discordId || '');
        let user = challengeAccountId ? await store.getUser(challengeAccountId) : null;
        if (!challengeAccountId) {
          const userHandle = String(responseBody.response?.userHandle || '');
          const userHandleDiscordId = Buffer.from(userHandle, 'base64url').toString('utf8');
          const canonicalUserHandle = Buffer.from(userHandleDiscordId, 'utf8').toString('base64url');
          if (/^\d{15,25}$/.test(userHandleDiscordId) && canonicalUserHandle === userHandle) {
            user = await store.getUser(userHandleDiscordId);
          }
        }
        const passkey = Array.isArray(user?.passkeys)
          ? user.passkeys.find((item) => item.id === String(responseBody.id || ''))
          : null;
        if (!user || !passkey) {
          sendJson(response, 401, { ok: false, error: 'PASSKEY_NOT_FOUND' });
          return;
        }
        const eligibility = await getLoginEligibility(user);
        if (!eligibility.allowed) {
          if (!eligibility.unavailable) {
            await banLoginAttempt(request, user, eligibility.reason);
          }
          sendJson(response, eligibility.unavailable ? 503 : 403, {
            ok: false, error: eligibility.unavailable ? 'ROLE_VERIFICATION_UNAVAILABLE' : 'ACCESS_BLOCKED',
          });
          return;
        }
        const xboxCheck = await checkMinecraftXboxForLogin(user);
        if (xboxCheck.unavailable) {
          sendJson(response, 503, { ok: false, error: 'MINECRAFT_XBOX_CHECK_UNAVAILABLE' });
          return;
        }
        if (!xboxCheck.verified) {
          sendJson(response, 403, { ok: false, error: 'MINECRAFT_XBOX_LINK_REQUIRED' });
          return;
        }
        let verification;
        try {
          verification = await verifyAuthenticationResponse({
            response: responseBody,
            expectedChallenge: (received) => digest(received) === challenge.challengeHash,
            expectedOrigin: challenge.context.origin,
            expectedRPID: challenge.context.rpId,
            requireUserVerification: true,
            credential: {
              id: passkey.id,
              publicKey: new Uint8Array(Buffer.from(passkey.publicKey, 'base64url')),
              counter: Number(passkey.counter || 0),
              transports: passkey.transports || [],
            },
          });
        } catch {
          sendJson(response, 401, { ok: false, error: 'PASSKEY_VERIFICATION_FAILED' });
          return;
        }
        if (!verification?.verified) {
          sendJson(response, 401, { ok: false, error: 'PASSKEY_VERIFICATION_FAILED' });
          return;
        }
        const updated = await store.updateUser(user.discordId, (current) => ({
          ...current,
          passkeys: (Array.isArray(current.passkeys) ? current.passkeys : []).map((item) =>
            item.id === passkey.id
              ? { ...item, counter: Number(verification.authenticationInfo.newCounter || 0) }
              : item
          ),
          lastPasskeyLoginAt: Date.now(),
          lastLoginAt: Date.now(),
        }));
        await sendSecurityLogin(updated, response);
      } catch (error) {
        logger.warn('[web] Passkey verification failed: ' + String(error?.name || 'Error').slice(0, 80));
        sendJson(response, error?.message === 'JSON_REQUIRED' ? 415 : 400, {
          ok: false, error: error?.message === 'JSON_REQUIRED' ? 'JSON_REQUIRED' : 'INVALID_REQUEST',
        });
      }
      return;
    }

    if (pathname === '/api/security/password/passkey/options') {
      const user = await currentUser(request);
      if (!user) {
        sendJson(response, 401, { ok: false, error: 'UNAUTHORIZED' });
        return;
      }
      if (request.method !== 'POST') {
        sendJson(response, 405, { ok: false, error: 'METHOD_NOT_ALLOWED' }, { Allow: 'POST' });
        return;
      }
      if (!sameOriginRequest(request, config.frontendOrigins)) {
        sendJson(response, 403, { ok: false, error: 'SAME_ORIGIN_REQUIRED' });
        return;
      }
      if (!securityFeaturesAvailable(response)) return;
      const context = getWebAuthnContext(request);
      if (!context) {
        sendJson(response, 403, { ok: false, error: 'WEBAUTHN_ORIGIN_NOT_ALLOWED' });
        return;
      }
      const passkeys = Array.isArray(user.passkeys) ? user.passkeys : [];
      if (!passkeys.length) {
        sendJson(response, 404, { ok: false, error: 'PASSKEY_REQUIRED' });
        return;
      }
      const rateKey = 'password-passkey-options:' + user.discordId + ':' +
        getRequestClientIp(request, config.trustProxy, config.cloudflareProxySecret);
      if (!consumeRateLimit(rateKey, 8, 5 * 60_000)) {
        sendJson(response, 429, { ok: false, error: 'RATE_LIMITED' }, { 'Retry-After': '300' });
        return;
      }
      try {
        await readSecurityJson(request, 2048);
        const options = await generateAuthenticationOptions({
          rpID: context.rpId,
          allowCredentials: passkeys.map((item) => ({ id: item.id, transports: item.transports || [] })),
          userVerification: 'required',
          timeout: 60_000,
        });
        const challengeId = randomBytes(24).toString('hex');
        await store.createAuthChallenge({
          challengeId,
          challenge: options.challenge,
          discordId: user.discordId,
          purpose: 'passkey_authentication',
          context,
          expiresAtMs: Date.now() + 5 * 60_000,
        });
        sendJson(response, 200, { ok: true, challengeId, options });
      } catch (error) {
        logger.warn('[web] Password-change passkey options failed: ' + String(error?.name || 'Error').slice(0, 80));
        sendJson(response, error?.message === 'JSON_REQUIRED' ? 415 : 503, {
          ok: false, error: error?.message === 'JSON_REQUIRED' ? 'JSON_REQUIRED' : 'PASSKEY_SERVICE_UNAVAILABLE',
        });
      }
      return;
    }

    if (pathname === '/api/security/password/passkey/verify') {
      const user = await currentUser(request);
      if (!user) {
        sendJson(response, 401, { ok: false, error: 'UNAUTHORIZED' });
        return;
      }
      if (request.method !== 'POST') {
        sendJson(response, 405, { ok: false, error: 'METHOD_NOT_ALLOWED' }, { Allow: 'POST' });
        return;
      }
      if (!sameOriginRequest(request, config.frontendOrigins)) {
        sendJson(response, 403, { ok: false, error: 'SAME_ORIGIN_REQUIRED' });
        return;
      }
      if (!securityFeaturesAvailable(response)) return;
      const rateKey = 'password-passkey-verify:' + user.discordId + ':' +
        getRequestClientIp(request, config.trustProxy, config.cloudflareProxySecret);
      if (!consumeRateLimit(rateKey, 8, 5 * 60_000)) {
        sendJson(response, 429, { ok: false, error: 'RATE_LIMITED' }, { 'Retry-After': '300' });
        return;
      }
      try {
        const body = await readSecurityJson(request, 16 * 1024);
        const challenge = await store.takeAuthChallenge(body.challengeId, 'passkey_authentication');
        if (!challenge || String(challenge.discordId || '') !== String(user.discordId)) {
          sendJson(response, 400, { ok: false, error: 'AUTH_CHALLENGE_EXPIRED' });
          return;
        }
        const responseBody = body.response || {};
        const passkey = (Array.isArray(user.passkeys) ? user.passkeys : [])
          .find((item) => item.id === String(responseBody.id || ''));
        if (!passkey) {
          sendJson(response, 401, { ok: false, error: 'PASSKEY_NOT_FOUND' });
          return;
        }
        let verification;
        try {
          verification = await verifyAuthenticationResponse({
            response: responseBody,
            expectedChallenge: (received) => digest(received) === challenge.challengeHash,
            expectedOrigin: challenge.context.origin,
            expectedRPID: challenge.context.rpId,
            requireUserVerification: true,
            credential: {
              id: passkey.id,
              publicKey: new Uint8Array(Buffer.from(passkey.publicKey, 'base64url')),
              counter: Number(passkey.counter || 0),
              transports: passkey.transports || [],
            },
          });
        } catch {
          sendJson(response, 401, { ok: false, error: 'PASSKEY_VERIFICATION_FAILED' });
          return;
        }
        if (!verification?.verified) {
          sendJson(response, 401, { ok: false, error: 'PASSKEY_VERIFICATION_FAILED' });
          return;
        }
        await store.updateUser(user.discordId, (current) => ({
          ...current,
          passkeys: (Array.isArray(current.passkeys) ? current.passkeys : []).map((item) =>
            item.id === passkey.id
              ? { ...item, counter: Number(verification.authenticationInfo.newCounter || 0) }
              : item
          ),
          lastPasskeyLoginAt: Date.now(),
          passwordChangePasskeyAt: Date.now(),
        }));
        sendJson(response, 200, { ok: true, verified: true });
      } catch (error) {
        logger.warn('[web] Password-change passkey verification failed: ' + String(error?.name || 'Error').slice(0, 80));
        sendJson(response, error?.message === 'JSON_REQUIRED' ? 415 : 503, {
          ok: false, error: error?.message === 'JSON_REQUIRED' ? 'JSON_REQUIRED' : 'PASSKEY_VERIFICATION_FAILED',
        });
      }
      return;
    }

    if (pathname === '/api/security/password') {
      const user = await currentUser(request);
      if (!user) {
        sendJson(response, 401, { ok: false, error: 'UNAUTHORIZED' });
        return;
      }
      if (request.method !== 'PUT') {
        sendJson(response, 405, { ok: false, error: 'METHOD_NOT_ALLOWED' }, { Allow: 'PUT' });
        return;
      }
      if (!sameOriginRequest(request, config.frontendOrigins)) {
        sendJson(response, 403, { ok: false, error: 'SAME_ORIGIN_REQUIRED' });
        return;
      }
      if (!securityFeaturesAvailable(response)) return;
      const passwordRateKey = 'security-password:' + user.discordId + ':' +
        getRequestClientIp(request, config.trustProxy, config.cloudflareProxySecret);
      if (!consumeRateLimit(passwordRateKey, 5, 5 * 60_000)) {
        sendJson(response, 429, { ok: false, error: 'RATE_LIMITED' }, { 'Retry-After': '300' });
        return;
      }
      try {
        const body = await readSecurityJson(request, 4096);
        const newCredential = await createPasswordCredential(body.password);
        const result = await store.updateUser(user.discordId, async (current) => {
          const recentStrongAuth = hasRecentStrongAuth(current);
          if (current.passwordCredential?.hash) {
            const currentValid = await verifyPasswordCredential(body.currentPassword, current.passwordCredential);
            if (!currentValid) throw new Error('CURRENT_PASSWORD_INVALID');
          } else if (!recentStrongAuth) {
            throw new Error('RECENT_AUTH_REQUIRED');
          }
          const passkeyVerifiedAt = Number(current.passwordChangePasskeyAt || 0);
          const passkeyVerified = passkeyVerifiedAt > 0 &&
            Date.now() - passkeyVerifiedAt >= 0 && Date.now() - passkeyVerifiedAt <= 2 * 60_000;
          let totp = current.totp;
          if (current.totp?.enabled && !passkeyVerified) {
            const acceptedStep = verifyTotpCode(
              current.totp.secret,
              body.totpCode,
              Number(current.totp.lastAcceptedStep ?? -1),
            );
            if (acceptedStep === null) throw new Error('TOTP_REQUIRED');
            totp = { ...current.totp, lastAcceptedStep: acceptedStep };
          } else if (!current.totp?.enabled && Array.isArray(current.passkeys) &&
              current.passkeys.length && !passkeyVerified) {
            throw new Error('PASSKEY_REQUIRED');
          }
          return {
            ...current,
            passwordCredential: newCredential,
            ...(totp ? { totp } : {}),
            passwordChangePasskeyAt: 0,
          };
        });
        sendJson(response, 200, {
          ok: true, message: 'Password saved. Discord sign-in remains available for account recovery.',
          security: securitySummary(result),
        });
      } catch (error) {
        const status = error?.message === 'PASSWORD_POLICY' ? 400
          : error?.message === 'CURRENT_PASSWORD_INVALID' || error?.message === 'RECENT_AUTH_REQUIRED' ||
            error?.message === 'TOTP_REQUIRED' || error?.message === 'PASSKEY_REQUIRED' ? 403
            : error?.message === 'JSON_REQUIRED' ? 415 : 503;
        const code = error?.message === 'PASSWORD_POLICY' ? 'PASSWORD_POLICY'
          : error?.message === 'CURRENT_PASSWORD_INVALID' ? 'CURRENT_PASSWORD_INVALID'
            : error?.message === 'RECENT_AUTH_REQUIRED' ? 'RECENT_AUTH_REQUIRED'
              : error?.message === 'TOTP_REQUIRED' ? 'TOTP_REQUIRED'
                : error?.message === 'PASSKEY_REQUIRED' ? 'PASSKEY_REQUIRED'
                  : error?.message === 'JSON_REQUIRED' ? 'JSON_REQUIRED' : 'SECURITY_STORAGE_UNAVAILABLE';
        sendJson(response, status, { ok: false, error: code });
      }
      return;
    }

    if (pathname === '/api/security/passkeys/register/options') {
      const user = await currentUser(request);
      if (!user) {
        sendJson(response, 401, { ok: false, error: 'UNAUTHORIZED' });
        return;
      }
      if (request.method !== 'POST') {
        sendJson(response, 405, { ok: false, error: 'METHOD_NOT_ALLOWED' }, { Allow: 'POST' });
        return;
      }
      if (!sameOriginRequest(request, config.frontendOrigins)) {
        sendJson(response, 403, { ok: false, error: 'SAME_ORIGIN_REQUIRED' });
        return;
      }
      if (!securityFeaturesAvailable(response)) return;
      const context = getWebAuthnContext(request);
      if (!context) {
        sendJson(response, 403, { ok: false, error: 'WEBAUTHN_ORIGIN_NOT_ALLOWED' });
        return;
      }
      if (!hasRecentStrongAuth(user)) {
        sendJson(response, 403, { ok: false, error: 'RECENT_AUTH_REQUIRED' });
        return;
      }
      try {
        const body = await readSecurityJson(request, 2048);
        const passkeys = Array.isArray(user.passkeys) ? user.passkeys : [];
        if (passkeys.length >= 5) {
          sendJson(response, 409, { ok: false, error: 'PASSKEY_LIMIT_REACHED' });
          return;
        }
        const options = await generateRegistrationOptions({
          rpName: 'HSoCrack',
          rpID: context.rpId,
          userName: String(user.username || 'member'),
          userDisplayName: String(user.globalName || user.username || 'HSoCrack member'),
          userID: Buffer.from(String(user.discordId), 'utf8'),
          attestationType: 'none',
          timeout: 60_000,
          authenticatorSelection: {
            residentKey: 'required',
            userVerification: 'required',
          },
          excludeCredentials: passkeys.map((item) => ({ id: item.id, transports: item.transports || [] })),
        });
        const challengeId = randomBytes(24).toString('hex');
        await store.createAuthChallenge({
          challengeId,
          challenge: options.challenge,
          discordId: user.discordId,
          purpose: 'passkey_registration',
          context,
          expiresAtMs: Date.now() + 5 * 60_000,
        });
        sendJson(response, 200, { ok: true, challengeId, options, maxPasskeys: 5 });
      } catch (error) {
        logger.warn('[web] Passkey registration options failed: ' + String(error?.name || 'Error').slice(0, 80));
        sendJson(response, error?.message === 'JSON_REQUIRED' ? 415 : 503, {
          ok: false, error: error?.message === 'JSON_REQUIRED' ? 'JSON_REQUIRED' : 'PASSKEY_SERVICE_UNAVAILABLE',
        });
      }
      return;
    }

    if (pathname === '/api/security/passkeys/register/verify') {
      const user = await currentUser(request);
      if (!user) {
        sendJson(response, 401, { ok: false, error: 'UNAUTHORIZED' });
        return;
      }
      if (request.method !== 'POST') {
        sendJson(response, 405, { ok: false, error: 'METHOD_NOT_ALLOWED' }, { Allow: 'POST' });
        return;
      }
      if (!sameOriginRequest(request, config.frontendOrigins)) {
        sendJson(response, 403, { ok: false, error: 'SAME_ORIGIN_REQUIRED' });
        return;
      }
      if (!securityFeaturesAvailable(response)) return;
      try {
        const body = await readSecurityJson(request, 16 * 1024);
        const challenge = await store.takeAuthChallenge(body.challengeId, 'passkey_registration');
        if (!challenge || challenge.discordId !== user.discordId) {
          sendJson(response, 400, { ok: false, error: 'AUTH_CHALLENGE_EXPIRED' });
          return;
        }
        const context = getWebAuthnContext(request);
        if (!context || context.origin !== challenge.context.origin || context.rpId !== challenge.context.rpId) {
          sendJson(response, 403, { ok: false, error: 'WEBAUTHN_ORIGIN_NOT_ALLOWED' });
          return;
        }
        let verification;
        try {
          verification = await verifyRegistrationResponse({
            response: body.response,
            expectedChallenge: (received) => digest(received) === challenge.challengeHash,
            expectedOrigin: challenge.context.origin,
            expectedRPID: challenge.context.rpId,
            requireUserVerification: true,
          });
        } catch {
          sendJson(response, 400, { ok: false, error: 'PASSKEY_VERIFICATION_FAILED' });
          return;
        }
        if (!verification?.verified || !verification.registrationInfo?.credential) {
          sendJson(response, 400, { ok: false, error: 'PASSKEY_VERIFICATION_FAILED' });
          return;
        }
        const info = verification.registrationInfo;
        const credential = info.credential;
        const name = String(body.name || 'My passkey').trim().slice(0, 40) || 'My passkey';
        try {
          const updated = await store.updateUser(user.discordId, (current) => {
            const currentPasskeys = Array.isArray(current.passkeys) ? current.passkeys : [];
            if (currentPasskeys.length >= 5) throw new Error('PASSKEY_LIMIT_REACHED');
            if (currentPasskeys.some((item) => item.id === credential.id)) throw new Error('PASSKEY_ALREADY_REGISTERED');
            return {
              ...current,
              passkeys: [...currentPasskeys, {
                id: credential.id,
                publicKey: Buffer.from(credential.publicKey).toString('base64url'),
                counter: Number(credential.counter || 0),
                transports: credential.transports || [],
                deviceType: info.credentialDeviceType || 'singleDevice',
                backedUp: Boolean(info.credentialBackedUp),
                name,
                createdAt: Date.now(),
              }],
            };
          });
          sendJson(response, 200, { ok: true, security: securitySummary(updated) });
        } catch (error) {
          sendJson(response, error?.message === 'PASSKEY_LIMIT_REACHED' ? 409 : 400, {
            ok: false,
            error: error?.message === 'PASSKEY_LIMIT_REACHED' ? 'PASSKEY_LIMIT_REACHED' : 'PASSKEY_ALREADY_REGISTERED',
          });
        }
      } catch (error) {
        logger.warn('[web] Passkey registration verification failed: ' + String(error?.name || 'Error').slice(0, 80));
        sendJson(response, error?.message === 'JSON_REQUIRED' ? 415 : 400, {
          ok: false, error: error?.message === 'JSON_REQUIRED' ? 'JSON_REQUIRED' : 'INVALID_REQUEST',
        });
      }
      return;
    }

    if (pathname === '/api/security/passkeys') {
      const user = await currentUser(request);
      if (!user) {
        sendJson(response, 401, { ok: false, error: 'UNAUTHORIZED' });
        return;
      }
      if (request.method !== 'DELETE') {
        sendJson(response, 405, { ok: false, error: 'METHOD_NOT_ALLOWED' }, { Allow: 'DELETE' });
        return;
      }
      if (!sameOriginRequest(request, config.frontendOrigins)) {
        sendJson(response, 403, { ok: false, error: 'SAME_ORIGIN_REQUIRED' });
        return;
      }
      if (!securityFeaturesAvailable(response)) return;
      if (!hasRecentStrongAuth(user)) {
        sendJson(response, 403, { ok: false, error: 'RECENT_AUTH_REQUIRED' });
        return;
      }
      try {
        const body = await readSecurityJson(request, 2048);
        const id = String(body.id || '');
        if (!id || id.length > 1024) {
          sendJson(response, 400, { ok: false, error: 'INVALID_PASSKEY_ID' });
          return;
        }
        const updated = await store.updateUser(user.discordId, (current) => ({
          ...current,
          passkeys: (Array.isArray(current.passkeys) ? current.passkeys : []).filter((item) => item.id !== id),
        }));
        sendJson(response, 200, { ok: true, security: securitySummary(updated) });
      } catch (error) {
        sendJson(response, error?.message === 'JSON_REQUIRED' ? 415 : 503, {
          ok: false, error: error?.message === 'JSON_REQUIRED' ? 'JSON_REQUIRED' : 'SECURITY_STORAGE_UNAVAILABLE',
        });
      }
      return;
    }

    if (pathname === '/api/security/totp/setup') {
      const user = await currentUser(request);
      if (!user) {
        sendJson(response, 401, { ok: false, error: 'UNAUTHORIZED' });
        return;
      }
      if (request.method !== 'POST') {
        sendJson(response, 405, { ok: false, error: 'METHOD_NOT_ALLOWED' }, { Allow: 'POST' });
        return;
      }
      if (!sameOriginRequest(request, config.frontendOrigins)) {
        sendJson(response, 403, { ok: false, error: 'SAME_ORIGIN_REQUIRED' });
        return;
      }
      if (!securityFeaturesAvailable(response)) return;
      if (!hasRecentStrongAuth(user)) {
        sendJson(response, 403, { ok: false, error: 'RECENT_AUTH_REQUIRED' });
        return;
      }
      const totpSetupIp = getRequestClientIp(request, config.trustProxy, config.cloudflareProxySecret);
      if (!consumeRateLimit('totp-setup:' + user.discordId + ':' + totpSetupIp, 3, 10 * 60_000)) {
        sendJson(response, 429, { ok: false, error: 'RATE_LIMITED' }, { 'Retry-After': '600' });
        return;
      }
      if (user.totp?.enabled) {
        sendJson(response, 409, { ok: false, error: 'TOTP_ALREADY_ENABLED' });
        return;
      }
      const secret = generateTotpSecret();
      const expiresAt = Date.now() + 10 * 60_000;
      await store.saveUser({
        discordId: user.discordId,
        pendingTotp: { secret, createdAt: Date.now(), expiresAt },
      });
      const label = encodeURIComponent('HSoCrack:' + String(user.username || user.discordId));
      const issuer = encodeURIComponent('HSoCrack');
      const otpauthUrl = 'otpauth://totp/' + label +
        '?secret=' + encodeURIComponent(secret) + '&issuer=' + issuer +
        '&algorithm=SHA1&digits=6&period=30';
      let qrDataUrl = '';
      try {
        const module = await import('qrcode');
        const qrcode = module.default || module;
        qrDataUrl = await qrcode.toDataURL(otpauthUrl, { errorCorrectionLevel: 'M', margin: 2, width: 220 });
      } catch {
        // Manual secret entry remains available when the optional QR renderer is unavailable.
      }
      sendJson(response, 200, { ok: true, secret, otpauthUrl, qrDataUrl, expiresAt });
      return;
    }

    if (pathname === '/api/security/totp/confirm') {
      const user = await currentUser(request);
      if (!user) {
        sendJson(response, 401, { ok: false, error: 'UNAUTHORIZED' });
        return;
      }
      if (request.method !== 'POST') {
        sendJson(response, 405, { ok: false, error: 'METHOD_NOT_ALLOWED' }, { Allow: 'POST' });
        return;
      }
      if (!sameOriginRequest(request, config.frontendOrigins)) {
        sendJson(response, 403, { ok: false, error: 'SAME_ORIGIN_REQUIRED' });
        return;
      }
      if (!securityFeaturesAvailable(response)) return;
      const totpConfirmRateKey = 'totp-confirm:' + user.discordId + ':' +
        getRequestClientIp(request, config.trustProxy, config.cloudflareProxySecret);
      if (!consumeRateLimit(totpConfirmRateKey, 8, 5 * 60_000)) {
        sendJson(response, 429, { ok: false, error: 'RATE_LIMITED' }, { 'Retry-After': '300' });
        return;
      }
      try {
        const body = await readSecurityJson(request, 2048);
        const recovery = makeRecoveryCodes(10);
        let acceptedStep = null;
        const updated = await store.updateUser(user.discordId, (current) => {
          const pending = current.pendingTotp;
          if (!pending?.secret || Number(pending.expiresAt) <= Date.now()) throw new Error('TOTP_SETUP_EXPIRED');
          acceptedStep = verifyTotpCode(pending.secret, body.code, -1);
          if (acceptedStep === null) throw new Error('INVALID_TOTP');
          return {
            ...current,
            pendingTotp: null,
            totp: { secret: pending.secret, enabled: true, enabledAt: Date.now(), lastAcceptedStep: acceptedStep },
            recoveryCodeHashes: recovery.hashes,
          };
        });
        sendJson(response, 200, {
          ok: true,
          recoveryCodes: recovery.codes,
          security: securitySummary(updated),
        });
      } catch (error) {
        const status = error?.message === 'JSON_REQUIRED' ? 415
          : error?.message === 'INVALID_TOTP' ? 400
            : error?.message === 'TOTP_SETUP_EXPIRED' ? 410 : 503;
        const code = error?.message === 'JSON_REQUIRED' ? 'JSON_REQUIRED'
          : error?.message === 'INVALID_TOTP' ? 'INVALID_TOTP'
            : error?.message === 'TOTP_SETUP_EXPIRED' ? 'TOTP_SETUP_EXPIRED' : 'SECURITY_STORAGE_UNAVAILABLE';
        sendJson(response, status, { ok: false, error: code });
      }
      return;
    }

    if (pathname === '/api/security/totp/disable') {
      const user = await currentUser(request);
      if (!user) {
        sendJson(response, 401, { ok: false, error: 'UNAUTHORIZED' });
        return;
      }
      if (request.method !== 'POST') {
        sendJson(response, 405, { ok: false, error: 'METHOD_NOT_ALLOWED' }, { Allow: 'POST' });
        return;
      }
      if (!sameOriginRequest(request, config.frontendOrigins)) {
        sendJson(response, 403, { ok: false, error: 'SAME_ORIGIN_REQUIRED' });
        return;
      }
      if (!securityFeaturesAvailable(response)) return;
      const totpDisableRateKey = 'totp-disable:' + user.discordId + ':' +
        getRequestClientIp(request, config.trustProxy, config.cloudflareProxySecret);
      if (!consumeRateLimit(totpDisableRateKey, 8, 5 * 60_000)) {
        sendJson(response, 429, { ok: false, error: 'RATE_LIMITED' }, { 'Retry-After': '300' });
        return;
      }
      try {
        const body = await readSecurityJson(request, 2048);
        const updated = await store.updateUser(user.discordId, (current) => {
          if (!current.totp?.enabled) throw new Error('TOTP_NOT_ENABLED');
          const acceptedStep = verifyTotpCode(
            current.totp.secret, body.code, Number(current.totp.lastAcceptedStep ?? -1),
          );
          if (acceptedStep !== null) {
            return { ...current, totp: null, recoveryCodeHashes: [], pendingTotp: null };
          }
          const remainingCodes = consumeRecoveryCode(current.recoveryCodeHashes, body.code);
          if (!remainingCodes) throw new Error('INVALID_TOTP');
          return { ...current, totp: null, recoveryCodeHashes: [], pendingTotp: null };
        });
        sendJson(response, 200, { ok: true, security: securitySummary(updated) });
      } catch (error) {
        const code = error?.message === 'JSON_REQUIRED' ? 'JSON_REQUIRED'
          : error?.message === 'TOTP_NOT_ENABLED' ? 'TOTP_NOT_ENABLED' : 'INVALID_TOTP';
        sendJson(response, error?.message === 'JSON_REQUIRED' ? 415 : 403, { ok: false, error: code });
      }
      return;
    }

    if (pathname === '/api/money-jar' ||
        pathname === '/api/money-jar/qr' ||
        pathname === '/api/money-jar/preview' ||
        pathname === '/api/money-jar/approve') {
      const isRead = pathname === '/api/money-jar';
      const method = isRead ? 'GET' : 'POST';
      if (request.method !== method) {
        sendJson(response, 405, { ok: false, error: 'METHOD_NOT_ALLOWED' }, { Allow: method });
        return;
      }
      const user = await currentUser(request);
      if (!user) {
        sendJson(response, 401, { ok: false, error: 'UNAUTHORIZED' });
        return;
      }
      const contributor = isMoneyJarContributor(user);
      const qrGenerator = isMoneyJarQrGenerator(user);
      if (!contributor && !qrGenerator) {
        sendJson(response, 403, { ok: false, error: 'MONEY_JAR_ACCESS_DENIED' });
        return;
      }
      if (store.moneyJarFeaturesReady === false ||
          typeof store.getMoneyJarSummary !== 'function' ||
          typeof store.createMoneyJarChallenge !== 'function' ||
          typeof store.previewMoneyJarChallenge !== 'function' ||
          typeof store.approveMoneyJarChallenge !== 'function') {
        sendJson(response, 503, { ok: false, error: 'MONEY_JAR_NOT_READY' });
        return;
      }
      if (isRead) {
        const summary = await store.getMoneyJarSummary();
        const ids = config.userIds.size ? [...config.userIds].map((discordId) => ({ discordId: String(discordId) }))
          : [...config.usernames].map((username) => ({ username: String(username) }));
        const totals = new Map((summary.memberTotals || []).map((item) => [String(item.discordId), Number(item.amountCents || 0)]));
        const members = await Promise.all(ids.map(async (identity) => {
          let profile = null;
          try {
            profile = identity.discordId
              ? await store.getUser(identity.discordId)
              : await store.getUserByUsername?.(identity.username);
          } catch (error) {
            logger.warn?.('[web] Money Jar member profile unavailable: ' + String(error?.message || error).slice(0, 100));
          }

          const id = String(profile?.discordId || identity.discordId || '');
          let guildMember = null;
          if (id) {
            const result = await getGuildMember(id);
            if (result.ok) guildMember = result.member;
          }
          const discordUser = guildMember?.user && typeof guildMember.user === 'object'
            ? guildMember.user
            : {};
          const fallbackName = String(
            config.greetingNames.get(normalizeUsername(profile?.username || identity.username)) ||
            guildMember?.nick || discordUser.global_name || discordUser.username ||
            identity.username || 'Member'
          ).trim();
          const accountName = String(
            profile?.firstName ||
            config.greetingNames.get(normalizeUsername(profile?.username || identity.username)) ||
            guildMember?.nick || discordUser.global_name || discordUser.username ||
            identity.username || 'Member'
          ).trim();
          const firstName = accountName.split(/\s+/)[0] || 'Member';
          const displayName = String(
            profile?.globalName || guildMember?.nick || discordUser.global_name ||
            discordUser.username || identity.username || fallbackName
          );
          const stored = String(profile?.avatarUrl || '').trim();
          const hash = String(profile?.discordAvatarHash || discordUser.avatar || '').trim();
          const guildHash = String(guildMember?.avatar || '').trim();
          let avatarUrl = /^https:\/\/(?:cdn\.discordapp\.com|media\.discordapp\.net)\//i.test(stored) ? stored : '';

          if (!avatarUrl && /^\d{15,25}$/.test(id) &&
              /^\d{15,25}$/.test(config.guildId) &&
              /^(?:a_)?[a-f0-9]{20,64}$/i.test(guildHash)) {
            const extension = guildHash.startsWith('a_') ? 'gif' : 'png';
            avatarUrl = 'https://cdn.discordapp.com/guilds/' + encodeURIComponent(config.guildId) +
              '/users/' + encodeURIComponent(id) + '/avatars/' + encodeURIComponent(guildHash) +
              '.' + extension + '?size=128';
          }
          if (!avatarUrl && /^\d{15,25}$/.test(id) && /^(?:a_)?[a-f0-9]{20,64}$/i.test(hash)) {
            const extension = hash.startsWith('a_') ? 'gif' : 'png';
            avatarUrl = 'https://cdn.discordapp.com/avatars/' + encodeURIComponent(id) + '/' +
              encodeURIComponent(hash) + '.' + extension + '?size=128';
          }
          if (!avatarUrl && /^\d{15,25}$/.test(id)) {
            const defaultAvatar = Number((BigInt(id) >> 22n) % 6n);
            avatarUrl = 'https://cdn.discordapp.com/embed/avatars/' + defaultAvatar + '.png';
          }
          return {
            discordId: id,
            displayName,
            firstName,
            initial: firstName.slice(0, 1).toUpperCase(),
            avatarUrl,
            amountCents: totals.get(id) || 0,
          };
        }));
        const initialsOrder = new Map(['R', 'S', 'Z', 'K'].map((letter, index) => [letter, index]));
        members.sort((a, b) => (initialsOrder.get(a.initial) ?? 99) - (initialsOrder.get(b.initial) ?? 99));
        summary.members = members.slice(0, 4);
        sendJson(response, 200, { ok: true, role: qrGenerator ? 'qr-generator' : 'contributor', summary });
        return;
      }
      if (!sameOriginRequest(request, config.frontendOrigins)) {
        sendJson(response, 403, { ok: false, error: 'SAME_ORIGIN_REQUIRED' });
        return;
      }
      const ip = getRequestClientIp(request, config.trustProxy, config.cloudflareProxySecret);
      const rateKey = 'money-jar:' + user.discordId + ':' + ip;
      const limit = pathname === '/api/money-jar/qr' ? 6 : 20;
      if (!consumeRateLimit(rateKey, limit, 60_000)) {
        sendJson(response, 429, { ok: false, error: 'RATE_LIMITED' }, { 'Retry-After': '60' });
        return;
      }
      let body;
      try {
        body = await readActivityJsonBody(request, 4096);
      } catch {
        sendJson(response, 400, { ok: false, error: 'INVALID_REQUEST' });
        return;
      }

      if (pathname === '/api/money-jar/qr') {
        if (!qrGenerator || contributor) {
          sendJson(response, 403, { ok: false, error: 'QR_GENERATOR_ONLY' });
          return;
        }
        const amountText = String(body.amount || '').trim();
        if (!/^(?:0|[1-9]\d{0,13})(?:\.\d{1,2})?$/.test(amountText)) {
          sendJson(response, 400, { ok: false, error: 'INVALID_AMOUNT' });
          return;
        }
        const amountNumber = Number(amountText);
        const amountCents = Math.round(amountNumber * 100);
        if (!Number.isSafeInteger(amountCents) || amountCents < 1 || amountCents > Number.MAX_SAFE_INTEGER) {
          sendJson(response, 400, { ok: false, error: 'INVALID_AMOUNT' });
          return;
        }
        const token = randomBytes(32).toString('base64url');
        const challengeId = randomBytes(24).toString('hex');
        const createdAtMs = Date.now();
        const expiresAtMs = createdAtMs + 5 * 60_000;
        let qrSvg;
        try {
          const qrModule = await import('qrcode');
          const qrCode = qrModule.default || qrModule;
          qrSvg = await qrCode.toString(token, {
            type: 'svg', errorCorrectionLevel: 'Q', margin: 2, width: 300,
          });
        } catch (error) {
          logger.warn?.('[web] Money Jar QR renderer is unavailable.');
          sendJson(response, 503, { ok: false, error: 'QR_RENDERER_UNAVAILABLE' });
          return;
        }
        await store.createMoneyJarChallenge({
          challengeId,
          tokenHash: digest(token),
          generatorDiscordId: String(user.discordId),
          generatorUsername: String(user.username || '').slice(0, 64),
          generatorDisplayName: String(user.globalName || user.username || 'Member').slice(0, 96),
          amountCents,
          createdAtMs,
          expiresAtMs,
        });
        sendJson(response, 200, {
          ok: true,
          qrSvg,
          manualCode: token,
          amountCents,
          expiresAtMs,
        });
        return;
      }

      const token = String(body.token || body.code || '').trim();
      if (!/^[A-Za-z0-9_-]{40,64}$/.test(token)) {
        sendJson(response, 400, { ok: false, error: 'INVALID_QR_CODE' });
        return;
      }
      const tokenHash = digest(token);
      if (pathname === '/api/money-jar/preview') {
        if (!contributor || qrGenerator) {
          sendJson(response, 403, { ok: false, error: 'CONTRIBUTOR_CONFIRMATION_ONLY' });
          return;
        }
        const preview = await store.previewMoneyJarChallenge(tokenHash);
        if (!preview) {
          sendJson(response, 404, { ok: false, error: 'MONEY_JAR_CODE_EXPIRED_OR_INVALID' });
          return;
        }
        sendJson(response, 200, { ok: true, preview });
        return;
      }
      if (!contributor || qrGenerator) {
        sendJson(response, 403, { ok: false, error: 'CONTRIBUTOR_CONFIRMATION_ONLY' });
        return;
      }
      try {
        const entry = await store.approveMoneyJarChallenge({
          tokenHash,
          approverDiscordId: String(user.discordId),
          approverUsername: String(user.username || '').slice(0, 64),
          approverDisplayName: String(user.globalName || user.username || 'Member').slice(0, 96),
          now: Date.now(),
        });
        const summary = await store.getMoneyJarSummary();
        sendJson(response, 200, { ok: true, entry, summary });
      } catch (error) {
        const message = String(error?.message || '') + ' ' + String(error?.details || '');
        const invalid = message.includes('INVALID_OR_EXPIRED') ||
          message.includes('invalid_or_expired') || message.includes('CHALLENGE_INVALID');
        sendJson(response, invalid ? 404 : 400, {
          ok: false,
          error: invalid ? 'MONEY_JAR_CODE_EXPIRED_OR_INVALID'
            : message.includes('SELF_APPROVAL') ? 'SELF_APPROVAL_NOT_ALLOWED' : 'CONTRIBUTION_NOT_CONFIRMED',
        });
      }
      return;
    }

    if (pathname === '/api/session') {
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        sendJson(response, 405, { ok: false, error: 'METHOD_NOT_ALLOWED' }, { Allow: 'GET, HEAD' });
        return;
      }
      let user = await currentUser(request);
      if (!user) {
        sendJson(response, 401, { ok: false, error: 'UNAUTHORIZED' });
        return;
      }
      // The static Pages dashboard loads /api/session instead of requesting the
      // backend root route. Refresh decoration metadata for older saved sessions
      // whose OAuth profile predates avatar-decoration storage.
      if (!user.discordAvatarDecorationAsset && config.guildId && config.botToken) {
        const lastCheckAt = Number(user.discordAvatarDecorationCheckedAtMs || 0);
        if (!lastCheckAt || Date.now() - lastCheckAt >= 15 * 60_000) {
          const membership = await getGuildMember(user.discordId);
          if (membership.ok && membership.member?.user &&
              typeof membership.member.user === 'object') {
            const memberUser = membership.member.user;
            const hasDecorationMetadata =
              Object.prototype.hasOwnProperty.call(memberUser, 'avatar_decoration_data') ||
              Object.prototype.hasOwnProperty.call(memberUser, 'avatar_decoration');
            const checkedAt = Date.now();
            const patch = { discordId: user.discordId, discordAvatarDecorationCheckedAtMs: checkedAt };
            if (hasDecorationMetadata) {
              const decorationAsset = parseAvatarDecorationAsset(memberUser);
              patch.discordAvatarDecorationAsset = decorationAsset;
              user = { ...user, discordAvatarDecorationAsset: decorationAsset };
            }
            await store.saveUser(patch);
            user = { ...user, discordAvatarDecorationCheckedAtMs: checkedAt };
          }
        }
      }
      const qrGenerator = isMoneyJarQrGenerator(user);
      const jupiterStatus = qrGenerator ? { connected: false } : await getJupiterAutomation().status(user.discordId);
      const minecraftWhitelistEligible = Boolean(
        user.minecraftXboxConnection?.verified === true &&
        user.minecraftXboxConnection?.revoked !== true &&
        user.minecraftOAuthTokens?.accessToken &&
        user.minecraftOAuthTokens?.needsAuthorization !== true
      );
      let minecraftWhitelistNotification = false;
      if (minecraftWhitelistEligible && !Number(user.minecraftWhitelistNoticeShownAtMs) &&
          typeof store.updateUser === 'function') {
        let notificationClaimed = false;
        try {
          await store.updateUser(user.discordId, (current) => {
            notificationClaimed = !Number(current.minecraftWhitelistNoticeShownAtMs);
            return notificationClaimed
              ? { ...current, minecraftWhitelistNoticeShownAtMs: Date.now() }
              : current;
          });
          minecraftWhitelistNotification = notificationClaimed;
        } catch (error) {
          logger.warn?.('[web] Could not save the one-time Minecraft whitelist notice: ' +
            String(error?.message || error).slice(0, 120));
        }
      }
      sendJson(response, 200, {
        ok: true,
        minecraftWhitelistNotification,
        user: {
          globalName: String(user.globalName || user.username || 'Member'),
          username: String(user.username || ''),
          email: String(user.email || ''),
          emailVerified: Boolean(user.emailVerified && user.email),
          avatarUrl: (user.avatarUrl || user.discordAvatarHash) ? '/api/account/avatar' : '',
          avatarDecorationUrl: avatarDecorationImageUrl(user.discordAvatarDecorationAsset),
          moneyJarQrGenerator: qrGenerator,
        },
        approvedName: config.greetingNames.get(normalizeUsername(user.username)) || user.globalName || user.username || 'Member',
        jupiterStatus: { connected: Boolean(jupiterStatus?.connected) },
        security: { ...securitySummary(user), featuresReady: store.securityFeaturesReady !== false },
        appIconUrl: '/favicon.svg',
      });
      return;
    }

    if (pathname === '/api/account/avatar') {
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        sendJson(response, 405, { ok: false, error: 'METHOD_NOT_ALLOWED' }, { Allow: 'GET, HEAD' });
        return;
      }

      const user = await currentUser(request);
      if (!user) {
        sendJson(response, 401, { ok: false, error: 'UNAUTHORIZED' });
        return;
      }

      const discordId = String(user.discordId || '');
      let avatarHash = String(user.discordAvatarHash || '');
      if (!/^\d{15,25}$/.test(discordId) || !/^[A-Za-z0-9_-]{1,128}$/.test(avatarHash)) {
        // Existing accounts may still have the original Discord CDN URL stored.
        // Accept only that user's exact avatar path; never proxy an arbitrary URL.
        try {
          const legacyUrl = new URL(String(user.avatarUrl || ''));
          const match = legacyUrl.pathname.match(/^\/avatars\/(\d{15,25})\/([A-Za-z0-9_-]{1,128})\.(?:png|gif)$/);
          if (legacyUrl.origin === 'https://cdn.discordapp.com' &&
              match?.[1] === discordId && legacyUrl.searchParams.get('size') === '128') {
            avatarHash = match[2];
          }
        } catch {}
      }

      if (!/^\d{15,25}$/.test(discordId) || !/^[A-Za-z0-9_-]{1,128}$/.test(avatarHash)) {
        response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
        response.end(request.method === 'HEAD' ? undefined : 'Avatar unavailable');
        return;
      }

      const extension = avatarHash.startsWith('a_') ? 'gif' : 'png';
      const avatarUrl = 'https://cdn.discordapp.com/avatars/' + encodeURIComponent(discordId) + '/' +
        encodeURIComponent(avatarHash) + '.' + extension + '?size=128';
      try {
        const upstream = await fetchImpl(avatarUrl, {
          headers: { Accept: 'image/avif,image/webp,image/png,image/gif,image/jpeg' },
          signal: AbortSignal.timeout(10000),
        });
        if (!upstream.ok) {
          try { await upstream.body?.cancel(); } catch {}
          response.writeHead(upstream.status === 404 ? 404 : 502, {
            'Content-Type': 'text/plain; charset=utf-8',
            'Cache-Control': 'no-store',
          });
          response.end(request.method === 'HEAD' ? undefined : 'Avatar unavailable');
          return;
        }

        const imageType = String(upstream.headers.get('content-type') || '')
          .split(';', 1)[0].trim().toLowerCase();
        if (!/^image\/(?:avif|gif|jpe?g|png|webp)$/.test(imageType)) {
          try { await upstream.body?.cancel(); } catch {}
          sendJson(response, 502, { ok: false, error: 'AVATAR_UNAVAILABLE' });
          return;
        }
        const advertisedLength = Number(upstream.headers.get('content-length') || 0);
        if (Number.isFinite(advertisedLength) && advertisedLength > 512 * 1024) {
          try { await upstream.body?.cancel(); } catch {}
          sendJson(response, 502, { ok: false, error: 'AVATAR_UNAVAILABLE' });
          return;
        }
        const imageBytes = Buffer.from(await upstream.arrayBuffer());
        if (!imageBytes.length || imageBytes.length > 512 * 1024) {
          sendJson(response, 502, { ok: false, error: 'AVATAR_UNAVAILABLE' });
          return;
        }

        response.writeHead(200, {
          'Content-Type': imageType,
          'Content-Length': imageBytes.length,
          'Cache-Control': 'private, max-age=300, stale-while-revalidate=60',
          'Cross-Origin-Resource-Policy': 'cross-origin',
          'X-Content-Type-Options': 'nosniff',
        });
        response.end(request.method === 'HEAD' ? undefined : imageBytes);
      } catch (error) {
        logger.warn('[web] Discord account avatar proxy failed: ' + String(error?.message || error).slice(0, 120));
        sendJson(response, 502, { ok: false, error: 'AVATAR_UNAVAILABLE' });
      }
      return;
    }

    if (pathname === '/api/jupiter/connection') {
      const user = await currentUser(request);
      if (!user) {
        sendJson(response, 401, { ok: false, error: 'UNAUTHORIZED' });
        return;
      }
      if (isMoneyJarQrGenerator(user)) {
        sendJson(response, 403, { ok: false, error: 'FEATURE_NOT_AVAILABLE_FOR_QR_GENERATOR' });
        return;
      }
      const rateKey = 'jupiter:' + user.discordId + ':' + getRequestClientIp(request, config.trustProxy, config.cloudflareProxySecret);
      if (request.method === 'GET' || request.method === 'HEAD') {
        const status = await getJupiterAutomation().status(user.discordId);
        sendJson(response, 200, {
          ok: true,
          ...status,
          vaultConfigured: Boolean(credentialVault),
        });
        return;
      }
      if (request.method !== 'PUT' && request.method !== 'DELETE') {
        sendJson(response, 405, { ok: false, error: 'METHOD_NOT_ALLOWED' }, { Allow: 'GET, HEAD, PUT, DELETE' });
        return;
      }
      if (!sameOriginRequest(request, config.frontendOrigins)) {
        sendJson(response, 403, { ok: false, error: 'SAME_ORIGIN_REQUIRED' });
        return;
      }
      if (!consumeRateLimit(rateKey, request.method === 'PUT' ? 5 : 10, 60_000)) {
        sendJson(response, 429, { ok: false, error: 'RATE_LIMITED' }, { 'Retry-After': '60' });
        return;
      }
      if (request.method === 'DELETE') {
        await store.saveUser({
          discordId: user.discordId,
          jupiterCredentials: null,
          jupiterConnectedAt: null,
        });
        sendJson(response, 200, { ok: true, connected: false, deleted: true });
        return;
      }
      if (!credentialVault) {
        sendJson(response, 503, { ok: false, error: 'CREDENTIAL_VAULT_NOT_CONFIGURED' });
        return;
      }
      if (!/^application\/json(?:\s*;|$)/i.test(String(request.headers['content-type'] || ''))) {
        sendJson(response, 415, { ok: false, error: 'JSON_REQUIRED' });
        return;
      }
      try {
        const body = await readActivityJsonBody(request, 4096);
        const username = String(body.username || '').trim();
        const password = String(body.password || '');
        const school = String(body.school || '').trim();
        const city = String(body.city || '').trim();
        const state = String(body.state || '').trim().toLowerCase();
        const encrypted = credentialVault.encrypt(user.discordId, { username, password, school, city, state });
        const connectedAt = new Date().toISOString();
        await store.saveUser({
          discordId: user.discordId,
          jupiterCredentials: encrypted,
          jupiterConnectedAt: connectedAt,
        });
        sendJson(response, 200, {
          ok: true,
          ...await getJupiterAutomation().status(user.discordId),
          vaultConfigured: true,
        });
      } catch (error) {
        const tooLarge = error.message === 'REQUEST_BODY_TOO_LARGE';
        const code = tooLarge
          ? 'REQUEST_BODY_TOO_LARGE'
          : error.message === 'JUPITER_CREDENTIALS_INVALID'
            ? 'INVALID_CREDENTIALS'
            : 'INVALID_REQUEST';
        sendJson(response, tooLarge ? 413 : 400, { ok: false, error: code });
      }
      return;
    }

    if (pathname === '/api/jupiter/check') {
      const user = await currentUser(request);
      if (!user) {
        sendJson(response, 401, { ok: false, error: 'UNAUTHORIZED' });
        return;
      }
      if (isMoneyJarQrGenerator(user)) {
        sendJson(response, 403, { ok: false, error: 'FEATURE_NOT_AVAILABLE_FOR_QR_GENERATOR' });
        return;
      }
      if (request.method !== 'POST') {
        sendJson(response, 405, { ok: false, error: 'METHOD_NOT_ALLOWED' }, { Allow: 'POST' });
        return;
      }
      if (!sameOriginRequest(request, config.frontendOrigins)) {
        sendJson(response, 403, { ok: false, error: 'SAME_ORIGIN_REQUIRED' });
        return;
      }
      const rateKey = 'jupiter-check:' + user.discordId + ':' + getRequestClientIp(request, config.trustProxy, config.cloudflareProxySecret);
      if (!consumeRateLimit(rateKey, 3, 5 * 60_000)) {
        sendJson(response, 429, { ok: false, error: 'RATE_LIMITED' }, { 'Retry-After': '300' });
        return;
      }
      const result = await getJupiterAutomation().check(user.discordId);
      if (result.ok) {
        sendJson(response, 200, result);
        return;
      }
      const statusCode = result.status === 'browser_unavailable' ? 503
        : result.status === 'timeout' ? 504
          : result.status === 'busy' ? 409
            : result.status === 'not_connected' || result.status === 'needs_school_details' ||
              result.status === 'verification_required' || result.status === 'insufficient_courses' ? 409
                : result.status === 'login_failed' || result.status === 'credentials_unavailable' ? 401
                  : 422;
      sendJson(response, statusCode, { ok: false, error: String(result.status || 'browser_error') });
      return;
    }

    if (pathname === '/api/games/catalog') {
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        sendJson(response, 405, { ok: false, error: 'METHOD_NOT_ALLOWED' }, { Allow: 'GET, HEAD' });
        return;
      }
      const user = await currentUser(request);
      if (!user) {
        sendJson(response, 401, { ok: false, error: 'UNAUTHORIZED' });
        return;
      }
      if (isMoneyJarQrGenerator(user)) {
        sendJson(response, 403, { ok: false, error: 'FEATURE_NOT_AVAILABLE_FOR_QR_GENERATOR' });
        return;
      }
      try {
        const catalogueCandidates = [
          path.resolve(process.cwd(), 'games', 'catalog.json'),
          path.resolve(process.cwd(), 'public', 'games', 'catalog.json'),
        ];
        const catalogueFile = catalogueCandidates.find((candidate) => fs.existsSync(candidate));
        if (!catalogueFile) throw new Error('GAME_CATALOG_NOT_FOUND');
        const raw = fs.readFileSync(catalogueFile, 'utf8');
        if (Buffer.byteLength(raw, 'utf8') > 256 * 1024) throw new Error('GAME_CATALOG_TOO_LARGE');
        const payload = JSON.parse(raw);
        const rows = Array.isArray(payload) ? payload : payload.games;
        if (!Array.isArray(rows)) throw new Error('GAME_CATALOG_INVALID');
        const games = rows.slice(0, 120).filter((item) => item && typeof item === 'object' &&
          /^[a-z0-9][a-z0-9_-]{0,63}$/i.test(String(item.id || '')) &&
          typeof item.entry === 'string').map((item) => ({
          id: String(item.id),
          title: String(item.title || item.name || 'Untitled game').slice(0, 100),
          genre: String(item.genre || 'Uncategorized').slice(0, 80),
          icon: String(item.icon || '').slice(0, 220),
          entry: String(item.entry || '').slice(0, 220),
        }));
        sendJson(response, 200, { ok: true, games });
      } catch (error) {
        logger.warn('[games] Catalogue could not be loaded: ' + String(error?.message || error).slice(0, 120));
        sendJson(response, 503, { ok: false, error: 'GAME_CATALOG_UNAVAILABLE' });
      }
      return;
    }

    if (pathname === '/api/music/spotify/device/start') {
      if (request.method !== 'GET') { sendJson(response, 405, { ok: false, error: 'METHOD_NOT_ALLOWED' }, { Allow: 'GET' }); return; }
      const user = await currentUser(request);
      if (!user) { sendJson(response, 401, { ok: false, error: 'UNAUTHORIZED' }); return; }
      const eligibility = await getLoginEligibility(user);
      if (!eligibility.allowed || isMoneyJarQrGenerator(user)) {
        sendJson(response, eligibility.unavailable ? 503 : 403, { ok: false, error: eligibility.unavailable ? 'MEMBERSHIP_CHECK_UNAVAILABLE' : 'MUSIC_NOT_AVAILABLE' });
        return;
      }
      const oauth = musicOAuthConfig('spotify');
      try {
        const upstream = await fetchImpl('https://accounts.spotify.com/oauth2/device/authorize', {
          method: 'POST',
          headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' },
          body: new URLSearchParams({ client_id: oauth.clientId, scope: oauth.scopes.join(' ') }),
          signal: AbortSignal.timeout(12000),
        });
        const payload = await upstream.json().catch(() => ({}));
        if (!upstream.ok || !payload.device_code || !payload.user_code) {
          sendJson(response, 502, { ok: false, error: 'SPOTIFY_DEVICE_AUTH_UNAVAILABLE' }); return;
        }
        const pending = {
          deviceCode: String(payload.device_code),
          userCode: String(payload.user_code).slice(0, 32),
          verificationUri: String(payload.verification_uri || 'https://spotify.com/pair'),
          verificationUriComplete: String(payload.verification_uri_complete || ''),
          expiresAtMs: Date.now() + Math.max(30, Number(payload.expires_in) || 300) * 1000,
          intervalSeconds: Math.max(3, Number(payload.interval) || 5),
          startedAtMs: Date.now(),
        };
        await store.saveUser({ discordId: user.discordId, providerOAuthPending: { ...(user.providerOAuthPending || {}), spotifyDevice: pending } });
        sendJson(response, 200, {
          ok: true, userCode: pending.userCode, verificationUri: pending.verificationUri,
          verificationUriComplete: pending.verificationUriComplete,
          expiresIn: Math.max(30, Number(payload.expires_in) || 300), interval: pending.intervalSeconds,
        });
      } catch (error) {
        logger.warn?.('[music] Spotify device authorization could not start: ' + String(error?.message || error).slice(0, 100));
        sendJson(response, 502, { ok: false, error: 'SPOTIFY_DEVICE_AUTH_UNAVAILABLE' });
      }
      return;
    }

    if (pathname === '/api/music/spotify/device/poll') {
      if (request.method !== 'POST') { sendJson(response, 405, { ok: false, error: 'METHOD_NOT_ALLOWED' }, { Allow: 'POST' }); return; }
      if (!sameOriginRequest(request, config.frontendOrigins)) { sendJson(response, 403, { ok: false, error: 'SAME_ORIGIN_REQUIRED' }); return; }
      const user = await currentUser(request);
      if (!user) { sendJson(response, 401, { ok: false, error: 'UNAUTHORIZED' }); return; }
      if (isMoneyJarQrGenerator(user)) { sendJson(response, 403, { ok: false, error: 'MUSIC_NOT_AVAILABLE' }); return; }
      const pending = user.providerOAuthPending?.spotifyDevice;
      if (!pending?.deviceCode || Number(pending.expiresAtMs) <= Date.now()) {
        const remaining = { ...(user.providerOAuthPending || {}) };
        delete remaining.spotifyDevice;
        await store.saveUser({ discordId: user.discordId, providerOAuthPending: remaining });
        sendJson(response, 410, { ok: false, error: 'SPOTIFY_DEVICE_CODE_EXPIRED' }); return;
      }
      const oauth = musicOAuthConfig('spotify');
      let tokenResponse;
      try {
        tokenResponse = await fetchImpl(oauth.tokenUrl, {
          method: 'POST',
          headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' },
          body: new URLSearchParams({
            client_id: oauth.clientId, device_code: String(pending.deviceCode),
            grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
          }),
          signal: AbortSignal.timeout(12000),
        });
      } catch {
        sendJson(response, 502, { ok: false, error: 'SPOTIFY_DEVICE_POLL_UNAVAILABLE' }); return;
      }
      const tokenData = await tokenResponse.json().catch(() => ({}));
      if (!tokenResponse.ok || !tokenData.access_token) {
        const code = String(tokenData.error || '');
        if (code === 'authorization_pending' || code === 'slow_down') {
          const intervalSeconds = code === 'slow_down' ? Math.min(30, Math.max(3, Number(pending.intervalSeconds) || 5) + 5) : Math.max(3, Number(pending.intervalSeconds) || 5);
          if (code === 'slow_down') await store.saveUser({ discordId: user.discordId, providerOAuthPending: { ...(user.providerOAuthPending || {}), spotifyDevice: { ...pending, intervalSeconds } } });
          sendJson(response, 202, { ok: true, pending: true, interval: intervalSeconds }); return;
        }
        if (code === 'access_denied' || code === 'expired_token' || tokenResponse.status === 401) {
          const remaining = { ...(user.providerOAuthPending || {}) };
          delete remaining.spotifyDevice;
          await store.saveUser({ discordId: user.discordId, providerOAuthPending: remaining });
          sendJson(response, code === 'access_denied' ? 403 : 410, { ok: false, error: code === 'access_denied' ? 'SPOTIFY_DEVICE_ACCESS_DENIED' : 'SPOTIFY_DEVICE_CODE_EXPIRED' });
          return;
        }
        sendJson(response, 502, { ok: false, error: 'SPOTIFY_DEVICE_TOKEN_UNAVAILABLE' }); return;
      }
      try {
        const profileResponse = await fetchImpl('https://api.spotify.com/v1/me', {
          headers: { authorization: 'Bearer ' + String(tokenData.access_token), accept: 'application/json' },
          signal: AbortSignal.timeout(10000),
        });
        const profile = await profileResponse.json().catch(() => ({}));
        if (!profileResponse.ok || !profile.id) { sendJson(response, 502, { ok: false, error: 'SPOTIFY_ACCOUNT_PROFILE_UNAVAILABLE' }); return; }
        const now = Date.now();
        const connection = {
          accessToken: String(tokenData.access_token),
          refreshToken: String(tokenData.refresh_token || ''),
          expiresAtMs: now + Math.max(60, Number(tokenData.expires_in) || 3600) * 1000,
          scope: String(tokenData.scope || pending.scope || ''),
          tokenType: String(tokenData.token_type || 'Bearer'),
          providerUserId: String(profile.id),
          displayName: String(profile.display_name || profile.id).slice(0, 120),
          linkedAtMs: Number(user.musicConnections?.spotify?.linkedAtMs) || now,
          lastAuthorizedAtMs: now,
          needsAuthorization: false,
        };
        const connections = { ...(user.musicConnections || {}), spotify: connection };
        const remaining = { ...(user.providerOAuthPending || {}) };
        delete remaining.spotifyDevice;
        await store.saveUser({ discordId: user.discordId, musicConnections: connections, providerOAuthPending: remaining });
        sendJson(response, 200, { ok: true, connected: true, accountName: connection.displayName });
      } catch (error) {
        logger.warn?.('[music] Spotify device profile could not be loaded: ' + String(error?.message || error).slice(0, 100));
        sendJson(response, 502, { ok: false, error: 'SPOTIFY_ACCOUNT_PROFILE_UNAVAILABLE' });
      }
      return;
    }

    if (pathname === '/api/music/connections') {
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        sendJson(response, 405, { ok: false, error: 'METHOD_NOT_ALLOWED' }, { Allow: 'GET, HEAD' });
        return;
      }
      const user = await currentUser(request);
      if (!user) { sendJson(response, 401, { ok: false, error: 'UNAUTHORIZED' }); return; }
      if (isMoneyJarQrGenerator(user)) {
        sendJson(response, 403, { ok: false, error: 'FEATURE_NOT_AVAILABLE_FOR_QR_GENERATOR' });
        return;
      }
      const setup = musicProviderSetupStatus();
      const connections = user.musicConnections || {};
      sendJson(response, 200, {
        ok: true,
        providers: {
          youtube: {
            ...setup.youtube,
            configured: setup.youtube.configured || Boolean(connections.youtube?.cookieHeader),
            connected: Boolean(connections.youtube?.accessToken || connections.youtube?.cookieHeader),
            accountName: String(connections.youtube?.displayName || ''),
          },
          spotify: {
            ...setup.spotify,
            connected: Boolean(connections.spotify?.spDc),
            accountName: String(connections.spotify?.displayName || ''),
          },
          apple: {
            ...setup.apple,
            connected: Boolean(connections.apple?.musicUserToken),
            accountName: String(connections.apple?.displayName || ''),
            authorization: 'MusicKit authorizes this browser; the account token is encrypted in HSoCrack.',
          },
        },
      });
      return;
    }

    const musicDisconnectSegments = pathname.split('/');
    const musicDisconnectMatch = musicDisconnectSegments.length === 5 &&
      musicDisconnectSegments[1] === 'api' && musicDisconnectSegments[2] === 'music' &&
      musicDisconnectSegments[3] === 'connections' &&
      ['spotify', 'youtube', 'apple'].includes(musicDisconnectSegments[4])
      ? [null, musicDisconnectSegments[4]] : null;
    if (musicDisconnectMatch) {
      if (request.method !== 'DELETE') {
        sendJson(response, 405, { ok: false, error: 'METHOD_NOT_ALLOWED' }, { Allow: 'DELETE' });
        return;
      }
      if (!sameOriginRequest(request, config.frontendOrigins)) {
        sendJson(response, 403, { ok: false, error: 'SAME_ORIGIN_REQUIRED' });
        return;
      }
      const user = await currentUser(request);
      if (!user) { sendJson(response, 401, { ok: false, error: 'UNAUTHORIZED' }); return; }
      const provider = musicDisconnectMatch[1];
      const connections = { ...(user.musicConnections || {}) };
      delete connections[provider];
      if (provider === 'spotify') spotifySessionTokenCache.delete(user.discordId);
      const pending = { ...(user.providerOAuthPending || {}) };
      delete pending[provider];
      await store.saveUser({
        discordId: user.discordId,
        musicConnections: connections,
        providerOAuthPending: pending,
      });
      sendJson(response, 200, { ok: true, disconnected: provider });
      return;
    }

    if (pathname === '/api/music/apple/connection') {
      if (request.method !== 'POST') {
        sendJson(response, 405, { ok: false, error: 'METHOD_NOT_ALLOWED' }, { Allow: 'POST' });
        return;
      }
      const user = await currentUser(request);
      if (!user) { sendJson(response, 401, { ok: false, error: 'UNAUTHORIZED' }); return; }
      if (isMoneyJarQrGenerator(user)) {
        sendJson(response, 403, { ok: false, error: 'FEATURE_NOT_AVAILABLE_FOR_QR_GENERATOR' });
        return;
      }
      if (!sameOriginRequest(request, config.frontendOrigins)) {
        sendJson(response, 403, { ok: false, error: 'SAME_ORIGIN_REQUIRED' });
        return;
      }
      if (!String(request.headers['content-type'] || '').toLowerCase().startsWith('application/json')) {
        sendJson(response, 415, { ok: false, error: 'JSON_REQUIRED' });
        return;
      }
      let body;
      try { body = await readActivityJsonBody(request, 8192); } catch (error) {
        sendJson(response, error.message === 'REQUEST_BODY_TOO_LARGE' ? 413 : 400, {
          ok: false, error: error.message === 'REQUEST_BODY_TOO_LARGE' ? 'REQUEST_BODY_TOO_LARGE' : 'INVALID_JSON',
        });
        return;
      }
      const musicUserToken = String(body.musicUserToken || body.mediaUserToken || '').trim();
      if (musicUserToken.length < 16 || musicUserToken.length > 4096) {
        sendJson(response, 400, { ok: false, error: 'INVALID_APPLE_MUSIC_USER_TOKEN' });
        return;
      }
      const connections = { ...(user.musicConnections || {}) };
      const existing = connections.apple || {};
      connections.apple = {
        musicUserToken,
        linkedAtMs: Number(existing.linkedAtMs) || Date.now(),
        lastAuthorizedAtMs: Date.now(),
        displayName: String(existing.displayName || '').slice(0, 120),
      };
      await store.saveUser({ discordId: user.discordId, musicConnections: connections });
      sendJson(response, 200, { ok: true, connected: true });
      return;
    }
    if (pathname === '/api/music/apple/private-playback') {
      const method = String(request.method || '').toUpperCase();
      if (method !== 'GET' && method !== 'POST') {
        sendJson(response, 405, { ok: false, error: 'METHOD_NOT_ALLOWED' }, { Allow: 'GET, POST' });
        return;
      }
      const user = await currentUser(request);
      if (!user) { sendJson(response, 401, { ok: false, error: 'UNAUTHORIZED' }); return; }
      const musicUserToken = String(user.musicConnections?.apple?.musicUserToken || '');
      if (!musicUserToken) {
        sendJson(response, 409, { ok: false, error: 'APPLE_MUSIC_SESSION_REQUIRED' });
        return;
      }
      let body = {};
      let action = String(requestUrl.searchParams.get('action') || '').toLowerCase();
      if (method === 'POST') {
        if (!sameOriginRequest(request, config.frontendOrigins)) {
          sendJson(response, 403, { ok: false, error: 'SAME_ORIGIN_REQUIRED' });
          return;
        }
        if (!String(request.headers['content-type'] || '').toLowerCase().startsWith('application/json')) {
          sendJson(response, 415, { ok: false, error: 'JSON_REQUIRED' });
          return;
        }
        try { body = await readActivityJsonBody(request, 768 * 1024); } catch (error) {
          sendJson(response, error.message === 'REQUEST_BODY_TOO_LARGE' ? 413 : 400, {
            ok: false, error: error.message === 'REQUEST_BODY_TOO_LARGE' ? 'REQUEST_BODY_TOO_LARGE' : 'INVALID_JSON',
          });
          return;
        }
        action = String(body.action || action).toLowerCase();
      }
      try {
        const result = await applePrivatePlayback(fetchImpl, musicUserToken, action, body);
        sendJson(response, result.status, result.body);
      } catch (error) {
        logger.warn?.('[music] Apple private playback request failed: ' + String(error?.message || error).slice(0, 120));
        sendJson(response, 502, { ok: false, error: 'APPLE_PRIVATE_PLAYBACK_UNAVAILABLE' });
      }
      return;
    }

    if (pathname === '/api/music/apple/search') {
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        sendJson(response, 405, { ok: false, error: 'METHOD_NOT_ALLOWED' }, { Allow: 'GET, HEAD' });
        return;
      }
      const user = await currentUser(request);
      if (!user) { sendJson(response, 401, { ok: false, error: 'UNAUTHORIZED' }); return; }
      const query = String(requestUrl.searchParams.get('q') || '').trim().slice(0, 100);
      try {
        const result = await searchAppleMusic(fetchImpl, String(user.musicConnections?.apple?.musicUserToken || ''), query);
        sendJson(response, result.status, result.body);
      } catch (error) {
        logger.warn?.('[music] Apple catalogue search failed: ' + String(error?.message || error).slice(0, 100));
        sendJson(response, 502, { ok: false, error: 'APPLE_MUSIC_SEARCH_UNAVAILABLE' });
      }
      return;
    }

    if (pathname === '/api/music/apple/library') {
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        sendJson(response, 405, { ok: false, error: 'METHOD_NOT_ALLOWED' }, { Allow: 'GET, HEAD' });
        return;
      }
      const user = await currentUser(request);
      if (!user) { sendJson(response, 401, { ok: false, error: 'UNAUTHORIZED' }); return; }
      const musicUserToken = String(user.musicConnections?.apple?.musicUserToken || '');
      if (!musicUserToken) {
        sendJson(response, 409, { ok: false, error: 'APPLE_MUSIC_SESSION_REQUIRED' });
        return;
      }
      const view = String(requestUrl.searchParams.get('view') || '').trim().slice(0, 40);
      const id = String(requestUrl.searchParams.get('id') || '').trim().slice(0, 128);
      const limit = Math.max(1, Math.min(100, Number(requestUrl.searchParams.get('limit')) || 50));
      const offset = Math.max(0, Math.min(5000, Number(requestUrl.searchParams.get('offset')) || 0));
      const rateKey = 'music-apple-library:' + user.discordId + ':' +
        getRequestClientIp(request, config.trustProxy, config.cloudflareProxySecret);
      if (!consumeRateLimit(rateKey, 12, 60_000)) {
        sendJson(response, 429, { ok: false, error: 'RATE_LIMITED' }, { 'Retry-After': '60' });
        return;
      }
      try {
        const result = await fetchAppleMusicLibrary(fetchImpl, musicUserToken, view, { id, limit, offset });
        sendJson(response, result.status, result.body);
      } catch (error) {
        logger.warn?.('[music] Apple Music personal library request failed: ' + String(error?.message || error).slice(0, 120));
        sendJson(response, 502, { ok: false, error: 'APPLE_MUSIC_LIBRARY_UNAVAILABLE' });
      }
      return;
    }

    if (pathname === '/api/music/apple/developer-token') {
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        sendJson(response, 405, { ok: false, error: 'METHOD_NOT_ALLOWED' }, { Allow: 'GET, HEAD' });
        return;
      }
      const user = await currentUser(request);
      if (!user) { sendJson(response, 401, { ok: false, error: 'UNAUTHORIZED' }); return; }
      if (isMoneyJarQrGenerator(user)) {
        sendJson(response, 403, { ok: false, error: 'FEATURE_NOT_AVAILABLE_FOR_QR_GENERATOR' });
        return;
      }
      try {
        const token = createAppleMusicDeveloperToken(env);
        if (!token) {
          sendJson(response, 503, { ok: false, error: 'APPLE_MUSIC_NOT_CONFIGURED' });
          return;
        }
        sendJson(response, 200, { ok: true, developerToken: token, expiresIn: 3600 });
      } catch (error) {
        logger.warn?.('[music] Apple Music developer token could not be signed: ' + String(error?.message || error).slice(0, 100));
        sendJson(response, 503, { ok: false, error: 'APPLE_MUSIC_TOKEN_UNAVAILABLE' });
      }
      return;
    }

    if (pathname === '/api/music/spotify/connection') {
      if (request.method !== 'POST') {
        sendJson(response, 405, { ok: false, error: 'METHOD_NOT_ALLOWED' }, { Allow: 'POST' });
        return;
      }
      if (!sameOriginRequest(request, config.frontendOrigins)) {
        sendJson(response, 403, { ok: false, error: 'SAME_ORIGIN_REQUIRED' });
        return;
      }
      const user = await currentUser(request);
      if (!user) { sendJson(response, 401, { ok: false, error: 'UNAUTHORIZED' }); return; }
      if (isMoneyJarQrGenerator(user)) {
        sendJson(response, 403, { ok: false, error: 'MUSIC_NOT_AVAILABLE' });
        return;
      }
      if (!String(request.headers['content-type'] || '').toLowerCase().startsWith('application/json')) {
        sendJson(response, 415, { ok: false, error: 'JSON_REQUIRED' });
        return;
      }
      if (!consumeRateLimit('music-spotify-connect:' + user.discordId, 5, 15 * 60_000)) {
        sendJson(response, 429, { ok: false, error: 'RATE_LIMITED' }, { 'Retry-After': '900' });
        return;
      }
      let body;
      try { body = await readActivityJsonBody(request, 12 * 1024); } catch (error) {
        sendJson(response, error.message === 'REQUEST_BODY_TOO_LARGE' ? 413 : 400, {
          ok: false, error: error.message === 'REQUEST_BODY_TOO_LARGE' ? 'REQUEST_BODY_TOO_LARGE' : 'INVALID_JSON',
        });
        return;
      }
      const spDc = normalizeSpotifySpDc(body.spDc || body.sp_dc || '');
      if (!spDc) {
        sendJson(response, 400, { ok: false, error: 'INVALID_SPOTIFY_SESSION_COOKIE' });
        return;
      }
      try {
        const session = await requestSpotifySessionAccessToken(spDc);
        if (!session) {
          sendJson(response, 401, { ok: false, error: 'SPOTIFY_SESSION_INVALID_OR_EXPIRED' });
          return;
        }
        const profileResponse = await fetchImpl('https://api.spotify.com/v1/me', {
          headers: { Authorization: 'Bearer ' + session.accessToken, Accept: 'application/json' },
          cache: 'no-store',
          signal: AbortSignal.timeout(10000),
        });
        const profile = await profileResponse.json().catch(() => ({}));
        if (!profileResponse.ok || !profile.id) {
          sendJson(response, profileResponse.status === 401 ? 401 : 502, {
            ok: false,
            error: profileResponse.status === 401 ? 'SPOTIFY_SESSION_INVALID_OR_EXPIRED' : 'SPOTIFY_PROFILE_UNAVAILABLE',
          });
          return;
        }
        const now = Date.now();
        const existing = user.musicConnections?.spotify || {};
        const connection = {
          spDc,
          providerUserId: String(profile.id).slice(0, 120),
          displayName: String(profile.display_name || profile.id).slice(0, 120),
          linkedAtMs: Number(existing.linkedAtMs) || now,
          lastAuthorizedAtMs: now,
        };
        const pending = { ...(user.providerOAuthPending || {}) };
        delete pending.spotify;
        delete pending.spotifyDevice;
        await store.saveUser({
          discordId: user.discordId,
          musicConnections: { ...(user.musicConnections || {}), spotify: connection },
          providerOAuthPending: pending,
        });
        spotifySessionTokenCache.set(user.discordId, session);
        sendJson(response, 200, { ok: true, connected: true, accountName: connection.displayName });
      } catch {
        sendJson(response, 502, { ok: false, error: 'SPOTIFY_SESSION_VALIDATION_UNAVAILABLE' });
      }
      return;
    }

    if (pathname === '/api/music/addons/search' || pathname === '/api/music/addons/stream') {
      if (request.method !== 'POST') {
        sendJson(response, 405, { ok: false, error: 'METHOD_NOT_ALLOWED' }, { Allow: 'POST' });
        return;
      }
      if (!sameOriginRequest(request, config.frontendOrigins)) {
        sendJson(response, 403, { ok: false, error: 'SAME_ORIGIN_REQUIRED' });
        return;
      }
      const user = await currentUser(request);
      if (!user) { sendJson(response, 401, { ok: false, error: 'UNAUTHORIZED' }); return; }
      if (isMoneyJarQrGenerator(user)) {
        sendJson(response, 403, { ok: false, error: 'MUSIC_NOT_AVAILABLE' });
        return;
      }
      if (!String(request.headers['content-type'] || '').toLowerCase().startsWith('application/json')) {
        sendJson(response, 415, { ok: false, error: 'JSON_REQUIRED' });
        return;
      }
      let body;
      try { body = await readActivityJsonBody(request, 12 * 1024); } catch (error) {
        sendJson(response, error.message === 'REQUEST_BODY_TOO_LARGE' ? 413 : 400, {
          ok: false, error: error.message === 'REQUEST_BODY_TOO_LARGE' ? 'REQUEST_BODY_TOO_LARGE' : 'INVALID_JSON',
        });
        return;
      }
      const action = pathname.endsWith('/search') ? 'search' : 'stream';
      if (!consumeRateLimit('music-addons:' + action + ':' + user.discordId, action === 'search' ? 20 : 30, 60_000)) {
        sendJson(response, 429, { ok: false, error: 'RATE_LIMITED' }, { 'Retry-After': '60' });
        return;
      }
      let chain;
      try { chain = getMusicAddonChain(); } catch {
        sendJson(response, 503, { ok: false, error: 'MUSIC_AUDIO_SOURCES_UNAVAILABLE' });
        return;
      }
      if (!chain) {
        sendJson(response, 503, { ok: false, error: 'MUSIC_AUDIO_SOURCES_NOT_CONFIGURED' });
        return;
      }
      try {
        if (action === 'search') {
          const query = String(body.query || '').trim().slice(0, 180);
          if (query.length < 2) {
            sendJson(response, 200, { ok: true, tracks: [] });
            return;
          }
          const tracks = await chain.search(query, 10);
          const safeTracks = tracks.slice(0, 10).map((track) => ({
            id: String(track.id || '').slice(0, 220),
            title: String(track.title || 'Unknown title').slice(0, 180),
            artist: String(track.artist || 'Unknown artist').slice(0, 180),
            album: String(track.album || '').slice(0, 180),
            duration: Number.isFinite(Number(track.duration)) ? Number(track.duration) : null,
            artwork: String(track.artwork || track.cover || '').slice(0, 1000),
            sourceIndex: Number.isInteger(track._addonIndex) ? track._addonIndex : 0,
            catalogProvider: String(track._catalogProvider || ''),
            isrc: String(track.isrc || '').slice(0, 32),
          })).filter((track) => track.id);
          sendJson(response, 200, { ok: true, tracks: safeTracks });
          return;
        }
        const track = {
          id: String(body.id || '').slice(0, 220),
          title: String(body.title || '').slice(0, 180),
          artist: String(body.artist || '').slice(0, 180),
          duration: Number(body.duration) || null,
          _addonIndex: Number.isInteger(Number(body.sourceIndex)) ? Number(body.sourceIndex) : 0,
          _catalogProvider: ['jamendo', 'audius'].includes(String(body.catalogProvider || ''))
            ? String(body.catalogProvider) : undefined,
        };
        if (!track.id || !track.title) {
          sendJson(response, 400, { ok: false, error: 'INVALID_ADDON_TRACK' });
          return;
        }
        if (!track._catalogProvider && (track._addonIndex < 0 || track._addonIndex >= chain.clients.length)) {
          sendJson(response, 400, { ok: false, error: 'INVALID_ADDON_SOURCE' });
          return;
        }
        const stream = await chain.stream(track);
        const streamUrl = String(stream?.url || '');
        const details = stream?.details && typeof stream.details === 'object' ? stream.details : {};
        let parsedStreamUrl;
        try { parsedStreamUrl = new URL(streamUrl); } catch { parsedStreamUrl = null; }
        const transport = String(stream?.transport || details.transport || details.protocol || '').toLowerCase();
        const contentType = String(stream?.mimeType || details.mimeType || details.contentType || '').toLowerCase();
        const format = String(stream?.format || details.format || details.container || details.codec || '');
        const manifestPath = parsedStreamUrl ? /\.(?:m3u8|mpd)$/i.test(parsedStreamUrl.pathname) : true;
        const encryptedValue = details.encrypted;
        const encryptedLabel = String(encryptedValue ?? '').trim().toLowerCase();
        const isEncrypted = encryptedValue === true || Boolean(
          encryptedLabel && !['false', 'none', 'no', 'off', '0'].includes(encryptedLabel),
        );
        const protectedStream = Boolean(isEncrypted || details.isEncrypted === true || details.drm ||
          details.drmProtected || details.licenseUrl || details.manifestXml || details.manifestUrl);
        const manifestMime = /mpegurl|dash\+xml/.test(contentType);
        if (!parsedStreamUrl || parsedStreamUrl.protocol !== 'https:' ||
            !parsedStreamUrl.hostname || parsedStreamUrl.username || parsedStreamUrl.password ||
            manifestPath || ['hls', 'dash'].includes(transport) || manifestMime || protectedStream) {
          sendJson(response, 502, { ok: false, error: 'ADDON_DIRECT_AUDIO_UNAVAILABLE' });
          return;
        }
        sendJson(response, 200, {
          ok: true,
          streamUrl,
          format,
          mimeType: contentType.startsWith('audio/') ? contentType : '',
          quality: String(stream?.audioQuality || stream?.quality || details.audioQuality || details.quality || ''),
        });
      } catch (error) {
        logger.warn?.('[music] Audio addon playback failed: ' + String(error?.message || error).slice(0, 120));
        sendJson(response, 502, { ok: false, error: 'MUSIC_AUDIO_ADDON_PLAYBACK_UNAVAILABLE' });
      }
      return;
    }

    if (pathname === '/api/music/youtube/session') {
      if (request.method !== 'POST') {
        sendJson(response, 405, { ok: false, error: 'METHOD_NOT_ALLOWED' }, { Allow: 'POST' });
        return;
      }
      if (!sameOriginRequest(request, config.frontendOrigins)) {
        sendJson(response, 403, { ok: false, error: 'SAME_ORIGIN_REQUIRED' });
        return;
      }
      const user = await currentUser(request);
      if (!user) { sendJson(response, 401, { ok: false, error: 'UNAUTHORIZED' }); return; }
      if (isMoneyJarQrGenerator(user)) {
        sendJson(response, 403, { ok: false, error: 'MUSIC_NOT_AVAILABLE' });
        return;
      }
      if (!String(request.headers['content-type'] || '').toLowerCase().startsWith('application/json')) {
        sendJson(response, 415, { ok: false, error: 'JSON_REQUIRED' });
        return;
      }
      let body;
      try { body = await readActivityJsonBody(request, 32 * 1024); } catch (error) {
        sendJson(response, error.message === 'REQUEST_BODY_TOO_LARGE' ? 413 : 400, {
          ok: false, error: error.message === 'REQUEST_BODY_TOO_LARGE' ? 'REQUEST_BODY_TOO_LARGE' : 'INVALID_JSON',
        });
        return;
      }
      const cookieHeader = validateYtmCookieHeader(body.cookieHeader || body.cookies || '');
      if (!cookieHeader) {
        sendJson(response, 400, { ok: false, error: 'YOUTUBE_MUSIC_SESSION_COOKIE_REQUIRED' });
        return;
      }
      const previous = user.musicConnections?.youtube || {};
      await store.saveUser({
        discordId: user.discordId,
        musicConnections: {
          ...(user.musicConnections || {}),
          youtube: {
            ...previous,
            cookieHeader,
            displayName: String(body.displayName || previous.displayName || 'YouTube Music account').slice(0, 120),
            linkedAtMs: Number(previous.linkedAtMs) || Date.now(),
            lastAuthorizedAtMs: Date.now(),
          },
        },
      });
      sendJson(response, 200, { ok: true, connected: true });
      return;
    }

    if (pathname === '/api/music/spotify/token') {
      if (request.method !== 'GET') {
        sendJson(response, 405, { ok: false, error: 'METHOD_NOT_ALLOWED' }, { Allow: 'GET' });
        return;
      }
      const user = await currentUser(request);
      if (!user) { sendJson(response, 401, { ok: false, error: 'UNAUTHORIZED' }); return; }
      const token = await getSpotifySessionAccessToken(user);
      if (!token) {
        sendJson(response, 409, { ok: false, error: 'SPOTIFY_REAUTHORIZE_REQUIRED' });
        return;
      }
      // The short-lived bearer token is returned only to the authenticated browser
      // so the official Spotify Web Playback SDK can initialize its local player.
      sendJson(response, 200, { ok: true, accessToken: token, expiresAtMs: Number(store.getUser(user.discordId)?.musicConnections?.spotify?.expiresAtMs || 0) });
      return;
    }

    if (pathname === '/api/music/spotify/search') {
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        sendJson(response, 405, { ok: false, error: 'METHOD_NOT_ALLOWED' }, { Allow: 'GET, HEAD' });
        return;
      }
      const user = await currentUser(request);
      if (!user) { sendJson(response, 401, { ok: false, error: 'UNAUTHORIZED' }); return; }
      const query = String(requestUrl.searchParams.get('q') || '').trim().slice(0, 100);
      if (query.length < 2) { sendJson(response, 200, { ok: true, results: [] }); return; }
      const token = await getSpotifySessionAccessToken(user);
      if (!token) { sendJson(response, 409, { ok: false, error: 'SPOTIFY_REAUTHORIZE_REQUIRED' }); return; }
      const rateKey = 'music-search:spotify:' + user.discordId + ':' + getRequestClientIp(request, config.trustProxy, config.cloudflareProxySecret);
      if (!consumeRateLimit(rateKey, 20, 60_000)) {
        sendJson(response, 429, { ok: false, error: 'RATE_LIMITED' }, { 'Retry-After': '60' });
        return;
      }
      try {
        const url = new URL('https://api.spotify.com/v1/search');
        url.searchParams.set('q', query);
        url.searchParams.set('type', 'track,album,artist,playlist');
        url.searchParams.set('limit', '10');
        url.searchParams.set('market', 'US');
        const upstream = await fetchImpl(url, {
          headers: { Authorization: 'Bearer ' + token, Accept: 'application/json' },
          signal: AbortSignal.timeout(12000),
        });
        const payload = await upstream.json().catch(() => ({}));
        if (!upstream.ok) {
          sendJson(response, upstream.status === 401 ? 409 : 502, {
            ok: false, error: upstream.status === 401 ? 'SPOTIFY_REAUTHORIZE_REQUIRED' : 'SPOTIFY_SEARCH_UNAVAILABLE',
          });
          return;
        }
        const results = [];
        for (const track of Array.isArray(payload.tracks?.items) ? payload.tracks.items : []) {
          if (!track?.id) continue;
          const artists = Array.isArray(track.artists) ? track.artists : [];
          results.push({
            id: String(track.id), type: 'track', provider: 'spotify',
            title: String(track.name || 'Untitled track').slice(0, 200),
            artist: String(artists[0]?.name || 'Unknown artist').slice(0, 120),
            artists: artists.map((artist) => ({ name: String(artist?.name || '').slice(0, 120), id: String(artist?.id || '') })).filter((artist) => artist.name),
            featuredArtists: artists.slice(1).map((artist) => String(artist?.name || '')).filter(Boolean),
            artworkUrl: String(track.album?.images?.[0]?.url || ''),
            durationSeconds: Math.max(0, Math.floor((Number(track.duration_ms) || 0) / 1000)),
            popular: Number(track.popularity) >= 70,
            uri: String(track.uri || ''),
            externalUrl: String(track.external_urls?.spotify || ''),
          });
        }
        for (const album of Array.isArray(payload.albums?.items) ? payload.albums.items : []) {
          if (!album?.id) continue;
          results.push({
            id: String(album.id), type: 'album', provider: 'spotify',
            title: String(album.name || 'Untitled album').slice(0, 200),
            artist: String(album.artists?.[0]?.name || 'Unknown artist').slice(0, 120),
            artists: Array.isArray(album.artists) ? album.artists.map((artist) => ({ name: String(artist?.name || ''), id: String(artist?.id || '') })).filter((artist) => artist.name) : [],
            artworkUrl: String(album.images?.[0]?.url || ''),
            releaseDate: String(album.release_date || ''),
            trackCount: Math.max(0, Number(album.total_tracks) || 0),
            externalUrl: String(album.external_urls?.spotify || ''),
          });
        }
        for (const playlist of Array.isArray(payload.playlists?.items) ? payload.playlists.items : []) {
          if (!playlist?.id) continue;
          results.push({
            id: String(playlist.id), type: 'playlist', provider: 'spotify',
            title: String(playlist.name || 'Untitled playlist').slice(0, 200),
            artist: String(playlist.owner?.display_name || 'Spotify user').slice(0, 120),
            artworkUrl: String(playlist.images?.[0]?.url || ''),
            trackCount: Math.max(0, Number(playlist.tracks?.total) || 0),
            externalUrl: String(playlist.external_urls?.spotify || ''),
          });
        }
        for (const artist of Array.isArray(payload.artists?.items) ? payload.artists.items : []) {
          if (!artist?.id) continue;
          results.push({
            id: String(artist.id), type: 'artist', provider: 'spotify',
            title: String(artist.name || 'Unknown artist').slice(0, 200),
            artist: String(artist.name || 'Unknown artist').slice(0, 200),
            artworkUrl: String(artist.images?.[0]?.url || ''),
            externalUrl: String(artist.external_urls?.spotify || ''),
          });
        }
        sendJson(response, 200, { ok: true, provider: 'spotify', results: results.slice(0, 60) });
      } catch (error) {
        logger.warn?.('[music] Spotify search failed: ' + String(error?.message || error).slice(0, 100));
        sendJson(response, 502, { ok: false, error: 'SPOTIFY_SEARCH_UNAVAILABLE' });
      }
      return;
    }

    if (pathname === '/api/music/spotify/album') {
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        sendJson(response, 405, { ok: false, error: 'METHOD_NOT_ALLOWED' }, { Allow: 'GET, HEAD' });
        return;
      }
      const user = await currentUser(request);
      if (!user) { sendJson(response, 401, { ok: false, error: 'UNAUTHORIZED' }); return; }
      const albumId = String(requestUrl.searchParams.get('id') || '').trim();
      if (!/^[A-Za-z0-9]{10,40}$/.test(albumId)) {
        sendJson(response, 400, { ok: false, error: 'INVALID_ALBUM_ID' });
        return;
      }
      const token = await getSpotifySessionAccessToken(user);
      if (!token) { sendJson(response, 409, { ok: false, error: 'SPOTIFY_SESSION_REQUIRED' }); return; }
      try {
        const savedAlbumsResponse = await fetchImpl('https://api.spotify.com/v1/me/albums?limit=50&offset=0', {
          headers: { Authorization: 'Bearer ' + token, Accept: 'application/json' },
          cache: 'no-store',
          signal: AbortSignal.timeout(10000),
        });
        const savedAlbums = await savedAlbumsResponse.json().catch(() => ({}));
        if (!savedAlbumsResponse.ok || !Array.isArray(savedAlbums.items)) {
          sendJson(response, savedAlbumsResponse.status === 401 ? 409 : 502, {
            ok: false,
            error: savedAlbumsResponse.status === 401 ? 'SPOTIFY_SESSION_REQUIRED' : 'SPOTIFY_LIBRARY_UNAVAILABLE',
          });
          return;
        }
        if (!savedAlbums.items.some((entry) => String(entry?.album?.id || entry?.item?.id || '') === albumId)) {
          sendJson(response, 403, { ok: false, error: 'SPOTIFY_ALBUM_NOT_IN_LIBRARY' });
          return;
        }
        const upstream = await fetchImpl('https://api.spotify.com/v1/albums/' + encodeURIComponent(albumId) + '?market=US', {
          headers: { Authorization: 'Bearer ' + token, Accept: 'application/json' },
          signal: AbortSignal.timeout(12000),
        });
        const album = await upstream.json().catch(() => ({}));
        if (!upstream.ok || !album?.id || !Array.isArray(album.tracks?.items)) {
          sendJson(response, upstream.status === 401 ? 409 : 502, {
            ok: false, error: upstream.status === 401 ? 'SPOTIFY_REAUTHORIZE_REQUIRED' : 'SPOTIFY_ALBUM_UNAVAILABLE',
          });
          return;
        }
        const artists = Array.isArray(album.artists) ? album.artists : [];
        let artistAvatar = '';
        const leadArtistId = String(artists[0]?.id || '');
        if (leadArtistId) {
          try {
            const artistResponse = await fetchImpl('https://api.spotify.com/v1/artists/' + encodeURIComponent(leadArtistId), {
              headers: { Authorization: 'Bearer ' + token, Accept: 'application/json' },
              signal: AbortSignal.timeout(8000),
            });
            if (artistResponse.ok) {
              const artistProfile = await artistResponse.json().catch(() => ({}));
              artistAvatar = String(artistProfile.images?.[0]?.url || '');
            }
          } catch { /* Artist artwork is optional; the album artwork remains available. */ }
        }
        const tracks = album.tracks.items.filter((track) => track?.id).map((track, index) => {
          const trackArtists = Array.isArray(track.artists) ? track.artists : artists;
          return {
            id: String(track.id),
            title: String(track.name || 'Untitled track').slice(0, 200),
            artist: String(trackArtists[0]?.name || 'Unknown artist').slice(0, 120),
            artists: trackArtists.map((artist) => ({ name: String(artist?.name || ''), id: String(artist?.id || '') })).filter((artist) => artist.name),
            featuredArtists: trackArtists.slice(1).map((artist) => String(artist?.name || '')).filter(Boolean),
            artworkUrl: String(album.images?.[0]?.url || ''),
            durationSeconds: Math.max(0, Math.floor((Number(track.duration_ms) || 0) / 1000)),
            popular: Number(track.popularity) >= 70,
            trackNumber: Number(track.track_number) || index + 1,
            uri: String(track.uri || ''),
            externalUrl: String(track.external_urls?.spotify || ''),
            provider: 'spotify',
          };
        });
        await enrichSpotifyLibraryFlags(token, tracks);
        sendJson(response, 200, {
          ok: true,
          collection: {
            id: String(album.id),
            type: String(album.album_type || 'album') === 'single' ? 'ep' : 'album',
            title: String(album.name || 'Album').slice(0, 200),
            artist: String(artists[0]?.name || 'Unknown artist').slice(0, 120),
            artistId: leadArtistId,
            artistAvatar,
            artists: artists.map((artist) => ({ name: String(artist?.name || ''), id: String(artist?.id || '') })).filter((artist) => artist.name),
            artworkUrl: String(album.images?.[0]?.url || ''),
            releaseDate: String(album.release_date || ''),
            labels: album.label ? [String(album.label)] : [],
            externalUrl: String(album.external_urls?.spotify || ''),
            tracks,
            provider: 'spotify',
          },
        });
      } catch (error) {
        logger.warn?.('[music] Spotify album details failed: ' + String(error?.message || error).slice(0, 100));
        sendJson(response, 502, { ok: false, error: 'SPOTIFY_ALBUM_UNAVAILABLE' });
      }
      return;
    }

    if (pathname === '/api/music/spotify/artist') {
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        sendJson(response, 405, { ok: false, error: 'METHOD_NOT_ALLOWED' }, { Allow: 'GET, HEAD' });
        return;
      }
      const user = await currentUser(request);
      if (!user) { sendJson(response, 401, { ok: false, error: 'UNAUTHORIZED' }); return; }
      const artistId = String(requestUrl.searchParams.get('id') || '').trim();
      if (!/^[A-Za-z0-9]{10,40}$/.test(artistId)) {
        sendJson(response, 400, { ok: false, error: 'INVALID_ARTIST_ID' });
        return;
      }
      const token = await getSpotifySessionAccessToken(user);
      if (!token) { sendJson(response, 409, { ok: false, error: 'SPOTIFY_REAUTHORIZE_REQUIRED' }); return; }
      try {
        const [artistResponse, albumsResponse] = await Promise.all([
          fetchImpl('https://api.spotify.com/v1/artists/' + encodeURIComponent(artistId), {
            headers: { Authorization: 'Bearer ' + token, Accept: 'application/json' },
            signal: AbortSignal.timeout(12000),
          }),
          fetchImpl('https://api.spotify.com/v1/artists/' + encodeURIComponent(artistId) + '/albums?include_groups=album,single&limit=20&market=US', {
            headers: { Authorization: 'Bearer ' + token, Accept: 'application/json' },
            signal: AbortSignal.timeout(12000),
          }),
        ]);
        const [artist, albums] = await Promise.all([
          artistResponse.json().catch(() => ({})),
          albumsResponse.json().catch(() => ({})),
        ]);
        if (!artistResponse.ok || !albumsResponse.ok || !artist?.id) {
          const authFailure = [artistResponse.status, albumsResponse.status].includes(401);
          sendJson(response, authFailure ? 409 : 502, {
            ok: false, error: authFailure ? 'SPOTIFY_REAUTHORIZE_REQUIRED' : 'SPOTIFY_ARTIST_UNAVAILABLE',
          });
          return;
        }
        // Spotify retired the artist top-tracks route in February 2026.
        // Search the artist's catalogue instead of calling the removed endpoint.
        const topSearchUrl = new URL('https://api.spotify.com/v1/search');
        topSearchUrl.searchParams.set('q', 'artist:' + String(artist.name || '').slice(0, 100));
        topSearchUrl.searchParams.set('type', 'track');
        topSearchUrl.searchParams.set('limit', '10');
        topSearchUrl.searchParams.set('market', 'US');
        const topResponse = await fetchImpl(topSearchUrl, {
          headers: { Authorization: 'Bearer ' + token, Accept: 'application/json' },
          signal: AbortSignal.timeout(10000),
        });
        const top = await topResponse.json().catch(() => ({}));
        const topTracks = (topResponse.ok && Array.isArray(top.tracks?.items) ? top.tracks.items : [])
          .filter((track) => track?.id)
          .map((track) => {
            const trackArtists = Array.isArray(track.artists) ? track.artists : [];
            return {
              id: String(track.id),
              title: String(track.name || 'Untitled track').slice(0, 200),
              artist: String(trackArtists[0]?.name || artist.name || 'Unknown artist').slice(0, 120),
              artists: trackArtists.map((item) => ({ name: String(item?.name || ''), id: String(item?.id || '') })).filter((item) => item.name),
              featuredArtists: trackArtists.slice(1).map((item) => String(item?.name || '')).filter(Boolean),
              artworkUrl: String(track.album?.images?.[0]?.url || artist.images?.[0]?.url || ''),
              durationSeconds: Math.max(0, Math.floor((Number(track.duration_ms) || 0) / 1000)),
              uri: String(track.uri || ''),
              externalUrl: String(track.external_urls?.spotify || ''),
              provider: 'spotify',
            };
          });
        const artistAlbums = (Array.isArray(albums.items) ? albums.items : []).filter((album) => album?.id).map((album) => ({
          id: String(album.id),
          title: String(album.name || 'Album').slice(0, 200),
          type: String(album.album_type || 'album') === 'single' ? 'ep' : 'album',
          artworkUrl: String(album.images?.[0]?.url || ''),
          releaseDate: String(album.release_date || ''),
          externalUrl: String(album.external_urls?.spotify || ''),
          provider: 'spotify',
        }));
        sendJson(response, 200, {
          ok: true,
          artist: {
            id: String(artist.id),
            name: String(artist.name || 'Unknown artist').slice(0, 200),
            image: String(artist.images?.[0]?.url || ''),
            description: '',
            externalUrl: String(artist.external_urls?.spotify || ''),
            provider: 'spotify',
            topTracks,
            albums: artistAlbums,
          },
        });
      } catch (error) {
        logger.warn?.('[music] Spotify artist details failed: ' + String(error?.message || error).slice(0, 100));
        sendJson(response, 502, { ok: false, error: 'SPOTIFY_ARTIST_UNAVAILABLE' });
      }
      return;
    }

    if (pathname === '/api/music/youtube/resolve') {
      if (request.method !== 'POST') {
        sendJson(response, 405, { ok: false, error: 'METHOD_NOT_ALLOWED' }, { Allow: 'POST' });
        return;
      }
      if (!sameOriginRequest(request, config.frontendOrigins)) {
        sendJson(response, 403, { ok: false, error: 'SAME_ORIGIN_REQUIRED' });
        return;
      }
      const user = await currentUser(request);
      if (!user) { sendJson(response, 401, { ok: false, error: 'UNAUTHORIZED' }); return; }
      if (isMoneyJarQrGenerator(user)) {
        sendJson(response, 403, { ok: false, error: 'MUSIC_NOT_AVAILABLE' });
        return;
      }
      if (!String(request.headers['content-type'] || '').toLowerCase().startsWith('application/json')) {
        sendJson(response, 415, { ok: false, error: 'JSON_REQUIRED' });
        return;
      }
      let body;
      try { body = await readActivityJsonBody(request, 4096); } catch (error) {
        sendJson(response, error.message === 'REQUEST_BODY_TOO_LARGE' ? 413 : 400, {
          ok: false, error: error.message === 'REQUEST_BODY_TOO_LARGE' ? 'REQUEST_BODY_TOO_LARGE' : 'INVALID_JSON',
        });
        return;
      }
      const videoId = String(body.videoId || '').trim();
      if (!/^[A-Za-z0-9_-]{11}$/.test(videoId)) {
        sendJson(response, 400, { ok: false, error: 'INVALID_YOUTUBE_VIDEO_ID' });
        return;
      }
      const clientIp = getRequestClientIp(request, config.trustProxy, config.cloudflareProxySecret);
      if (!consumeRateLimit('music-playback:youtube:' + user.discordId + ':' + clientIp, 20, 60_000)) {
        sendJson(response, 429, { ok: false, error: 'RATE_LIMITED' }, { 'Retry-After': '60' });
        return;
      }
      const savedCookieHeader = String(user.musicConnections?.youtube?.cookieHeader || '');
      if (!savedCookieHeader) {
        sendJson(response, 409, { ok: false, error: 'YOUTUBE_MUSIC_SESSION_REQUIRED' });
        return;
      }
      try {
        const result = await resolveYtmAudio(videoId, savedCookieHeader, fetchImpl);
        sendJson(response, result.status, result.body, { 'Cache-Control': 'no-store' });
      } catch (error) {
        logger.warn?.('[music] YouTube Music audio resolution failed: ' + String(error?.message || error).slice(0, 100));
        sendJson(response, 502, { ok: false, error: 'YOUTUBE_MUSIC_PLAYBACK_UNAVAILABLE' }, { 'Cache-Control': 'no-store' });
      }
      return;
    }

    if (pathname === '/api/music/youtube/search') {
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        sendJson(response, 405, { ok: false, error: 'METHOD_NOT_ALLOWED' }, { Allow: 'GET, HEAD' });
        return;
      }
      const user = await currentUser(request);
      if (!user) { sendJson(response, 401, { ok: false, error: 'UNAUTHORIZED' }); return; }
      const query = String(requestUrl.searchParams.get('q') || '').trim().slice(0, 100);
      if (query.length < 2) { sendJson(response, 200, { ok: true, results: [] }); return; }
      const rateKey = 'music-search:youtube:' + user.discordId + ':' + getRequestClientIp(request, config.trustProxy, config.cloudflareProxySecret);
      if (!consumeRateLimit(rateKey, 3, 60_000) ||
          !consumeRateLimit('music-search:youtube:daily:' + user.discordId + ':' + getRequestClientIp(request, config.trustProxy, config.cloudflareProxySecret), 20, 24 * 60 * 60_000)) {
        sendJson(response, 429, { ok: false, error: 'RATE_LIMITED' }, { 'Retry-After': '60' });
        return;
      }
      const savedCookieHeader = String(user.musicConnections?.youtube?.cookieHeader || '');
      if (savedCookieHeader) {
        try {
          const result = await searchYtmMusic(query, savedCookieHeader, fetchImpl);
          sendJson(response, result.status, result.body);
        } catch (error) {
          logger.warn?.('[music] YouTube Music session search failed: ' + String(error?.message || error).slice(0, 100));
          sendJson(response, 502, { ok: false, error: 'YOUTUBE_MUSIC_SEARCH_UNAVAILABLE' });
        }
        return;
      }
      const token = await getMusicProviderAccessToken(user, 'youtube');
      if (!token) { sendJson(response, 409, { ok: false, error: 'YOUTUBE_REAUTHORIZE_REQUIRED' }); return; }
      try {
        const url = new URL('https://www.googleapis.com/youtube/v3/search');
        url.searchParams.set('part', 'snippet');
        url.searchParams.set('type', 'video');
        url.searchParams.set('videoCategoryId', '10');
        url.searchParams.set('maxResults', '25');
        url.searchParams.set('q', query);
        const upstream = await fetchImpl(url, {
          headers: { Authorization: 'Bearer ' + token, Accept: 'application/json' },
          signal: AbortSignal.timeout(12000),
        });
        const payload = await upstream.json().catch(() => ({}));
        if (!upstream.ok || !Array.isArray(payload.items)) {
          sendJson(response, upstream.status === 401 ? 409 : 502, {
            ok: false, error: upstream.status === 401 ? 'YOUTUBE_REAUTHORIZE_REQUIRED' : 'YOUTUBE_SEARCH_UNAVAILABLE',
          });
          return;
        }
        const results = payload.items.filter((item) => item?.id?.videoId).map((item) => ({
          id: String(item.id.videoId),
          videoId: String(item.id.videoId),
          type: 'track',
          provider: 'youtube',
          title: String(item.snippet?.title || 'Untitled video').slice(0, 200),
          artist: String(item.snippet?.channelTitle || 'YouTube creator').slice(0, 120),
          artworkUrl: String(item.snippet?.thumbnails?.high?.url || item.snippet?.thumbnails?.medium?.url || ''),
          externalUrl: 'https://www.youtube.com/watch?v=' + encodeURIComponent(String(item.id.videoId)),
        }));
        sendJson(response, 200, { ok: true, provider: 'youtube', results });
      } catch (error) {
        logger.warn?.('[music] YouTube search failed: ' + String(error?.message || error).slice(0, 100));
        sendJson(response, 502, { ok: false, error: 'YOUTUBE_SEARCH_UNAVAILABLE' });
      }
      return;
    }

    if (pathname === '/api/music/spotify/top-tracks') {
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        sendJson(response, 405, { ok: false, error: 'METHOD_NOT_ALLOWED' }, { Allow: 'GET, HEAD' });
        return;
      }
      const user = await currentUser(request);
      if (!user) { sendJson(response, 401, { ok: false, error: 'UNAUTHORIZED' }); return; }
      const token = await getSpotifySessionAccessToken(user);
      if (!token) { sendJson(response, 409, { ok: false, error: 'SPOTIFY_REAUTHORIZE_REQUIRED' }); return; }
      try {
        const url = new URL('https://api.spotify.com/v1/me/top/tracks');
        url.searchParams.set('limit', '12');
        url.searchParams.set('time_range', 'medium_term');
        const upstream = await fetchImpl(url, {
          headers: { Authorization: 'Bearer ' + token, Accept: 'application/json' },
          signal: AbortSignal.timeout(10000),
        });
        const payload = await upstream.json().catch(() => ({}));
        if (!upstream.ok || !Array.isArray(payload.items)) {
          sendJson(response, upstream.status === 401 ? 409 : 502, {
            ok: false, error: upstream.status === 401 ? 'SPOTIFY_REAUTHORIZE_REQUIRED' : 'SPOTIFY_TOP_TRACKS_UNAVAILABLE',
          });
          return;
        }
        const tracks = payload.items.filter((track) => track?.id).map((track) => {
          const artists = Array.isArray(track.artists) ? track.artists : [];
          return {
            id: String(track.id),
            title: String(track.name || 'Untitled track').slice(0, 200),
            artist: String(artists[0]?.name || 'Unknown artist').slice(0, 120),
            artists: artists.map((artist) => ({ name: String(artist?.name || ''), id: String(artist?.id || '') })).filter((artist) => artist.name),
            featuredArtists: artists.slice(1).map((artist) => String(artist?.name || '')).filter(Boolean),
            artworkUrl: String(track.album?.images?.[0]?.url || ''),
            durationSeconds: Math.max(0, Math.floor((Number(track.duration_ms) || 0) / 1000)),
            uri: String(track.uri || ''),
            externalUrl: String(track.external_urls?.spotify || ''),
            provider: 'spotify',
          };
        });
        sendJson(response, 200, { ok: true, provider: 'spotify', tracks, timeRange: 'medium_term' });
      } catch (error) {
        logger.warn?.('[music] Spotify top tracks failed: ' + String(error?.message || error).slice(0, 100));
        sendJson(response, 502, { ok: false, error: 'SPOTIFY_TOP_TRACKS_UNAVAILABLE' });
      }
      return;
    }

    if (pathname === '/api/music/spotify/playlists') {
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        sendJson(response, 405, { ok: false, error: 'METHOD_NOT_ALLOWED' }, { Allow: 'GET, HEAD' });
        return;
      }
      const user = await currentUser(request);
      if (!user) { sendJson(response, 401, { ok: false, error: 'UNAUTHORIZED' }); return; }
      const token = await getSpotifySessionAccessToken(user);
      if (!token) { sendJson(response, 409, { ok: false, error: 'SPOTIFY_REAUTHORIZE_REQUIRED' }); return; }
      try {
        const upstream = await fetchImpl('https://api.spotify.com/v1/me/playlists?limit=50&offset=0', {
          headers: { Authorization: 'Bearer ' + token, Accept: 'application/json' },
          signal: AbortSignal.timeout(10000),
        });
        const payload = await upstream.json().catch(() => ({}));
        if (!upstream.ok || !Array.isArray(payload.items)) {
          sendJson(response, upstream.status === 401 ? 409 : 502, {
            ok: false, error: upstream.status === 401 ? 'SPOTIFY_REAUTHORIZE_REQUIRED' : 'SPOTIFY_PLAYLISTS_UNAVAILABLE',
          });
          return;
        }
        const playlists = payload.items.slice(0, 50).filter((item) => item && item.id).map((item) => ({
          id: String(item.id),
          title: String(item.name || 'Untitled playlist').slice(0, 200),
          artist: String(item.owner?.display_name || item.owner?.id || 'Spotify user').slice(0, 120),
          artworkUrl: String(item.images?.[0]?.url || ''),
          trackCount: Math.max(0, Number(item.tracks?.total) || 0),
          externalUrl: String(item.external_urls?.spotify || ''),
          provider: 'spotify',
          type: 'playlist',
        }));
        sendJson(response, 200, { ok: true, provider: 'spotify', playlists });
      } catch (error) {
        logger.warn?.('[music] Spotify playlist request failed: ' + String(error?.message || error).slice(0, 100));
        sendJson(response, 502, { ok: false, error: 'SPOTIFY_PLAYLISTS_UNAVAILABLE' });
      }
      return;
    }

    if (pathname === '/api/music/spotify/recently-played') {
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        sendJson(response, 405, { ok: false, error: 'METHOD_NOT_ALLOWED' }, { Allow: 'GET, HEAD' });
        return;
      }
      const user = await currentUser(request);
      if (!user) { sendJson(response, 401, { ok: false, error: 'UNAUTHORIZED' }); return; }
      const token = await getSpotifySessionAccessToken(user);
      if (!token) { sendJson(response, 409, { ok: false, error: 'SPOTIFY_REAUTHORIZE_REQUIRED' }); return; }
      try {
        const upstream = await fetchImpl('https://api.spotify.com/v1/me/player/recently-played?limit=50', {
          headers: { Authorization: 'Bearer ' + token, Accept: 'application/json' },
          signal: AbortSignal.timeout(10000),
        });
        const payload = await upstream.json().catch(() => ({}));
        if (!upstream.ok || !Array.isArray(payload.items)) {
          sendJson(response, upstream.status === 401 ? 409 : 502, {
            ok: false, error: upstream.status === 401 ? 'SPOTIFY_REAUTHORIZE_REQUIRED' : 'SPOTIFY_RECENTS_UNAVAILABLE',
          });
          return;
        }
        const tracks = payload.items.map((entry) => {
          const track = entry?.track;
          if (!track?.id) return null;
          const artists = Array.isArray(track.artists) ? track.artists : [];
          return {
            id: String(track.id),
            title: String(track.name || 'Untitled track'),
            artist: String(artists[0]?.name || 'Unknown artist'),
            artists: artists.map((artist) => ({ name: String(artist?.name || ''), id: String(artist?.id || '') })).filter((artist) => artist.name),
            featuredArtists: artists.slice(1).map((artist) => String(artist?.name || '')).filter(Boolean),
            artworkUrl: String(track.album?.images?.[0]?.url || ''),
            durationSeconds: Math.max(0, Math.floor((Number(track.duration_ms) || 0) / 1000)),
            uri: String(track.uri || ''),
            externalUrl: String(track.external_urls?.spotify || ''),
            provider: 'spotify',
            playedAt: String(entry.played_at || ''),
          };
        }).filter(Boolean);
        sendJson(response, 200, { ok: true, provider: 'spotify', tracks });
      } catch (error) {
        logger.warn?.('[music] Spotify recent tracks request failed: ' + String(error?.message || error).slice(0, 100));
        sendJson(response, 502, { ok: false, error: 'SPOTIFY_RECENTS_UNAVAILABLE' });
      }
      return;
    }

    if (pathname === '/api/music/spotify/library') {
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        sendJson(response, 405, { ok: false, error: 'SPOTIFY_LIBRARY_IS_READ_ONLY' }, { Allow: 'GET, HEAD' });
        return;
      }
      const user = await currentUser(request);
      if (!user) { sendJson(response, 401, { ok: false, error: 'UNAUTHORIZED' }); return; }
      const view = String(requestUrl.searchParams.get('view') || 'tracks').toLowerCase();
      if (!['tracks', 'albums'].includes(view)) {
        sendJson(response, 400, { ok: false, error: 'INVALID_SPOTIFY_LIBRARY_VIEW' });
        return;
      }
      const token = await getSpotifySessionAccessToken(user);
      if (!token) { sendJson(response, 409, { ok: false, error: 'SPOTIFY_SESSION_REQUIRED' }); return; }
      try {
        const upstreamUrl = new URL('https://api.spotify.com/v1/me/' + view);
        upstreamUrl.searchParams.set('limit', '50');
        upstreamUrl.searchParams.set('offset', '0');
        if (view === 'tracks') upstreamUrl.searchParams.set('market', 'US');
        const upstream = await fetchImpl(upstreamUrl, {
          headers: { Authorization: 'Bearer ' + token, Accept: 'application/json' },
          cache: 'no-store',
          signal: AbortSignal.timeout(12000),
        });
        const payload = await upstream.json().catch(() => ({}));
        if (!upstream.ok || !Array.isArray(payload.items)) {
          sendJson(response, upstream.status === 401 ? 409 : 502, {
            ok: false,
            error: upstream.status === 401 ? 'SPOTIFY_SESSION_REQUIRED' : 'SPOTIFY_LIBRARY_UNAVAILABLE',
          });
          return;
        }
        const items = payload.items.map((entry) => {
          const item = view === 'tracks' ? (entry?.track || entry?.item || entry) : (entry?.album || entry?.item || entry);
          if (!item?.id) return null;
          const artists = Array.isArray(item.artists) ? item.artists : [];
          if (view === 'albums') {
            return {
              id: String(item.id),
              type: 'album',
              provider: 'spotify',
              title: String(item.name || 'Untitled album').slice(0, 200),
              artist: String(artists[0]?.name || 'Unknown artist').slice(0, 120),
              artworkUrl: String(item.images?.[0]?.url || ''),
              releaseDate: String(item.release_date || '').slice(0, 32),
              trackCount: Math.max(0, Number(item.total_tracks) || 0),
              externalUrl: String(item.external_urls?.spotify || ''),
              inLibrary: true,
            };
          }
          return {
            id: String(item.id),
            type: 'track',
            provider: 'spotify',
            title: String(item.name || 'Untitled track').slice(0, 200),
            artist: String(artists[0]?.name || 'Unknown artist').slice(0, 120),
            artists: artists.map((artist) => ({ name: String(artist?.name || '').slice(0, 120), id: String(artist?.id || '') })).filter((artist) => artist.name),
            featuredArtists: artists.slice(1).map((artist) => String(artist?.name || '').slice(0, 120)).filter(Boolean),
            artworkUrl: String(item.album?.images?.[0]?.url || ''),
            albumName: String(item.album?.name || '').slice(0, 180),
            durationSeconds: Math.max(0, Math.floor((Number(item.duration_ms) || 0) / 1000)),
            uri: String(item.uri || ''),
            externalUrl: String(item.external_urls?.spotify || ''),
            inLibrary: true,
          };
        }).filter(Boolean);
        sendJson(response, 200, { ok: true, provider: 'spotify', view, items, next: payload.next || null });
      } catch {
        sendJson(response, 502, { ok: false, error: 'SPOTIFY_LIBRARY_UNAVAILABLE' });
      }
      return;
    }

    if (pathname === '/api/music/spotify/playlist') {
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        sendJson(response, 405, { ok: false, error: 'SPOTIFY_LIBRARY_IS_READ_ONLY' }, { Allow: 'GET, HEAD' });
        return;
      }
      const user = await currentUser(request);
      if (!user) { sendJson(response, 401, { ok: false, error: 'UNAUTHORIZED' }); return; }
      const playlistId = String(requestUrl.searchParams.get('id') || '').trim();
      if (!/^[A-Za-z0-9]{10,40}$/.test(playlistId)) {
        sendJson(response, 400, { ok: false, error: 'INVALID_PLAYLIST_ID' });
        return;
      }
      if (request.method === 'PUT') {
        if (!sameOriginRequest(request, config.frontendOrigins)) {
          sendJson(response, 403, { ok: false, error: 'SAME_ORIGIN_REQUIRED' });
          return;
        }
      if (!String(request.headers['content-type'] || '').toLowerCase().startsWith('application/json')) {
          sendJson(response, 415, { ok: false, error: 'JSON_REQUIRED' });
          return;
        }
        let body;
        try { body = await readActivityJsonBody(request, 4096); } catch (error) {
          sendJson(response, error.message === 'REQUEST_BODY_TOO_LARGE' ? 413 : 400, {
            ok: false, error: error.message === 'REQUEST_BODY_TOO_LARGE' ? 'REQUEST_BODY_TOO_LARGE' : 'INVALID_JSON',
          });
          return;
        }
        const name = String(body.name || '').trim();
        if (!name || name.length > 100) {
          sendJson(response, 400, { ok: false, error: 'INVALID_PLAYLIST_NAME' });
          return;
        }
        const token = await getSpotifySessionAccessToken(user);
        if (!token) { sendJson(response, 409, { ok: false, error: 'SPOTIFY_REAUTHORIZE_REQUIRED' }); return; }
        try {
          const upstream = await fetchImpl('https://api.spotify.com/v1/playlists/' + encodeURIComponent(playlistId), {
            method: 'PUT',
            headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json', Accept: 'application/json' },
            body: JSON.stringify({ name }),
            signal: AbortSignal.timeout(10000),
          });
          if (!upstream.ok && upstream.status !== 204) {
            sendJson(response, upstream.status === 401 ? 409 : upstream.status === 403 ? 403 : 502, {
              ok: false,
              error: upstream.status === 401 ? 'SPOTIFY_REAUTHORIZE_REQUIRED' :
                upstream.status === 403 ? 'SPOTIFY_PLAYLIST_EDIT_FORBIDDEN' : 'SPOTIFY_PLAYLIST_UPDATE_FAILED',
            });
            return;
          }
          sendJson(response, 200, { ok: true, id: playlistId, name });
        } catch (error) {
          logger.warn?.('[music] Spotify playlist update failed: ' + String(error?.message || error).slice(0, 100));
          sendJson(response, 502, { ok: false, error: 'SPOTIFY_PLAYLIST_UPDATE_FAILED' });
        }
        return;
      }
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        sendJson(response, 405, { ok: false, error: 'METHOD_NOT_ALLOWED' }, { Allow: 'GET, HEAD, PUT' });
        return;
      }
      const token = await getSpotifySessionAccessToken(user);
      if (!token) { sendJson(response, 409, { ok: false, error: 'SPOTIFY_SESSION_REQUIRED' }); return; }
      try {
        const memberPlaylistsResponse = await fetchImpl('https://api.spotify.com/v1/me/playlists?limit=50&offset=0', {
          headers: { Authorization: 'Bearer ' + token, Accept: 'application/json' },
          cache: 'no-store',
          signal: AbortSignal.timeout(10000),
        });
        const memberPlaylists = await memberPlaylistsResponse.json().catch(() => ({}));
        if (!memberPlaylistsResponse.ok || !Array.isArray(memberPlaylists.items)) {
          sendJson(response, memberPlaylistsResponse.status === 401 ? 409 : 502, {
            ok: false,
            error: memberPlaylistsResponse.status === 401 ? 'SPOTIFY_SESSION_REQUIRED' : 'SPOTIFY_PLAYLISTS_UNAVAILABLE',
          });
          return;
        }
        if (!memberPlaylists.items.some((item) => String(item?.id || '') === playlistId)) {
          sendJson(response, 403, { ok: false, error: 'SPOTIFY_PLAYLIST_NOT_IN_LIBRARY' });
          return;
        }
        const [playlistResponse, itemsResponse] = await Promise.all([
          fetchImpl('https://api.spotify.com/v1/playlists/' + encodeURIComponent(playlistId), {
            headers: { Authorization: 'Bearer ' + token, Accept: 'application/json' },
            signal: AbortSignal.timeout(10000),
          }),
          fetchImpl('https://api.spotify.com/v1/playlists/' + encodeURIComponent(playlistId) + '/items?limit=100&offset=0', {
            headers: { Authorization: 'Bearer ' + token, Accept: 'application/json' },
            signal: AbortSignal.timeout(10000),
          }),
        ]);
        const [playlist, items] = await Promise.all([
          playlistResponse.json().catch(() => ({})),
          itemsResponse.json().catch(() => ({})),
        ]);
        if (!playlistResponse.ok || !itemsResponse.ok || !Array.isArray(items.items)) {
          const status = playlistResponse.status === 401 || itemsResponse.status === 401 ? 409 : 502;
          sendJson(response, status, { ok: false, error: status === 409 ? 'SPOTIFY_REAUTHORIZE_REQUIRED' : 'SPOTIFY_PLAYLIST_UNAVAILABLE' });
          return;
        }
        const tracks = items.items.map((entry, index) => {
          const track = entry?.item || entry?.track;
          if (!track || track.type !== 'track' || !track.id) return null;
          const artists = Array.isArray(track.artists) ? track.artists : [];
          return {
            id: String(track.id),
            title: String(track.name || 'Untitled track'),
            artist: String(artists[0]?.name || 'Unknown artist'),
            artists: artists.map((artist) => ({ name: String(artist?.name || '') })).filter((artist) => artist.name),
            featuredArtists: artists.slice(1).map((artist) => String(artist?.name || '')).filter(Boolean),
            artworkUrl: String(track.album?.images?.[0]?.url || playlist.images?.[0]?.url || ''),
            durationSeconds: Math.max(0, Math.floor((Number(track.duration_ms) || 0) / 1000)),
            popular: Number(track.popularity) >= 70,
            trackNumber: Number(track.track_number) || index + 1,
            uri: String(track.uri || ''),
            externalUrl: String(track.external_urls?.spotify || ''),
            provider: 'spotify',
          };
        }).filter(Boolean);
        for (const track of tracks) track.playlists = [{ title: String(playlist.name || 'Playlist') }];
        await enrichSpotifyLibraryFlags(token, tracks);
        sendJson(response, 200, {
          ok: true,
          collection: {
            id: String(playlist.id || playlistId),
            type: 'playlist',
            title: String(playlist.name || 'Playlist').slice(0, 200),
            artist: String(playlist.owner?.display_name || playlist.owner?.id || 'Spotify user').slice(0, 120),
            artworkUrl: String(playlist.images?.[0]?.url || ''),
            externalUrl: String(playlist.external_urls?.spotify || ''),
            description: String(playlist.description || '').slice(0, 1000),
            tracks,
            trackCount: Math.max(0, Number(playlist.tracks?.total) || tracks.length),
            provider: 'spotify',
          },
        });
      } catch (error) {
        logger.warn?.('[music] Spotify playlist details failed: ' + String(error?.message || error).slice(0, 100));
        sendJson(response, 502, { ok: false, error: 'SPOTIFY_PLAYLIST_UNAVAILABLE' });
      }
      return;
    }

    if (pathname === '/api/music/youtube/playlists') {
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        sendJson(response, 405, { ok: false, error: 'METHOD_NOT_ALLOWED' }, { Allow: 'GET, HEAD' });
        return;
      }
      const user = await currentUser(request);
      if (!user) { sendJson(response, 401, { ok: false, error: 'UNAUTHORIZED' }); return; }
      const token = await getMusicProviderAccessToken(user, 'youtube');
      if (!token) { sendJson(response, 409, { ok: false, error: 'YOUTUBE_REAUTHORIZE_REQUIRED' }); return; }
      try {
        const upstream = await fetchImpl('https://www.googleapis.com/youtube/v3/playlists?part=snippet,contentDetails&mine=true&maxResults=50', {
          headers: { Authorization: 'Bearer ' + token, Accept: 'application/json' },
          signal: AbortSignal.timeout(10000),
        });
        const payload = await upstream.json().catch(() => ({}));
        if (!upstream.ok || !Array.isArray(payload.items)) {
          sendJson(response, upstream.status === 401 ? 409 : 502, {
            ok: false, error: upstream.status === 401 ? 'YOUTUBE_REAUTHORIZE_REQUIRED' : 'YOUTUBE_PLAYLISTS_UNAVAILABLE',
          });
          return;
        }
        const playlists = payload.items.slice(0, 50).filter((item) => item?.id).map((item) => ({
          id: String(item.id),
          title: String(item.snippet?.title || 'Untitled playlist').slice(0, 200),
          artist: String(item.snippet?.channelTitle || 'YouTube channel').slice(0, 120),
          artworkUrl: String(item.snippet?.thumbnails?.high?.url || item.snippet?.thumbnails?.medium?.url || item.snippet?.thumbnails?.default?.url || ''),
          trackCount: Math.max(0, Number(item.contentDetails?.itemCount) || 0),
          externalUrl: 'https://www.youtube.com/playlist?list=' + encodeURIComponent(String(item.id)),
          provider: 'youtube',
          type: 'playlist',
        }));
        sendJson(response, 200, { ok: true, provider: 'youtube', playlists });
      } catch (error) {
        logger.warn?.('[music] YouTube playlist request failed: ' + String(error?.message || error).slice(0, 100));
        sendJson(response, 502, { ok: false, error: 'YOUTUBE_PLAYLISTS_UNAVAILABLE' });
      }
      return;
    }

    if (pathname === '/api/music/youtube/playlist') {
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        sendJson(response, 405, { ok: false, error: 'METHOD_NOT_ALLOWED' }, { Allow: 'GET, HEAD' });
        return;
      }
      const user = await currentUser(request);
      if (!user) { sendJson(response, 401, { ok: false, error: 'UNAUTHORIZED' }); return; }
      const playlistId = String(requestUrl.searchParams.get('id') || '').trim();
      if (!/^[A-Za-z0-9_-]{10,80}$/.test(playlistId)) {
        sendJson(response, 400, { ok: false, error: 'INVALID_PLAYLIST_ID' });
        return;
      }
      const token = await getMusicProviderAccessToken(user, 'youtube');
      if (!token) { sendJson(response, 409, { ok: false, error: 'YOUTUBE_REAUTHORIZE_REQUIRED' }); return; }
      try {
        const upstream = await fetchImpl('https://www.googleapis.com/youtube/v3/playlistItems?part=snippet,contentDetails&playlistId=' +
          encodeURIComponent(playlistId) + '&maxResults=50', {
          headers: { Authorization: 'Bearer ' + token, Accept: 'application/json' },
          signal: AbortSignal.timeout(10000),
        });
        const payload = await upstream.json().catch(() => ({}));
        if (!upstream.ok || !Array.isArray(payload.items)) {
          sendJson(response, upstream.status === 401 ? 409 : 502, {
            ok: false, error: upstream.status === 401 ? 'YOUTUBE_REAUTHORIZE_REQUIRED' : 'YOUTUBE_PLAYLIST_UNAVAILABLE',
          });
          return;
        }
        const tracks = payload.items.filter((item) => item?.contentDetails?.videoId).map((item, index) => ({
          id: String(item.contentDetails.videoId),
          videoId: String(item.contentDetails.videoId),
          title: String(item.snippet?.title || 'Untitled video').slice(0, 200),
          artist: String(item.snippet?.videoOwnerChannelTitle || item.snippet?.channelTitle || 'YouTube creator').slice(0, 120),
          artworkUrl: String(item.snippet?.thumbnails?.high?.url || item.snippet?.thumbnails?.medium?.url || item.snippet?.thumbnails?.default?.url || ''),
          trackNumber: index + 1,
          provider: 'youtube',
          externalUrl: 'https://www.youtube.com/watch?v=' + encodeURIComponent(String(item.contentDetails.videoId)),
        }));
        sendJson(response, 200, {
          ok: true,
          collection: {
            id: playlistId,
            type: 'playlist',
            title: String(payload.items[0]?.snippet?.playlistTitle || 'YouTube playlist').slice(0, 200),
            artist: String(payload.items[0]?.snippet?.channelTitle || 'YouTube channel').slice(0, 120),
            artworkUrl: String(payload.items[0]?.snippet?.thumbnails?.high?.url || ''),
            externalUrl: 'https://www.youtube.com/playlist?list=' + encodeURIComponent(playlistId),
            tracks,
            trackCount: tracks.length,
            provider: 'youtube',
          },
        });
      } catch (error) {
        logger.warn?.('[music] YouTube playlist details failed: ' + String(error?.message || error).slice(0, 100));
        sendJson(response, 502, { ok: false, error: 'YOUTUBE_PLAYLIST_UNAVAILABLE' });
      }
      return;
    }

    if (pathname === '/api/music/lyrics') {
      if (request.method !== 'POST') {
        sendJson(response, 405, { ok: false, error: 'METHOD_NOT_ALLOWED' }, { Allow: 'POST' });
        return;
      }
      const user = await currentUser(request);
      if (!user) { sendJson(response, 401, { ok: false, error: 'UNAUTHORIZED' }); return; }
      if (!sameOriginRequest(request, config.frontendOrigins)) {
        sendJson(response, 403, { ok: false, error: 'SAME_ORIGIN_REQUIRED' });
        return;
      }
      if (!String(request.headers['content-type'] || '').toLowerCase().startsWith('application/json')) {
        sendJson(response, 415, { ok: false, error: 'JSON_REQUIRED' });
        return;
      }
      const rateKey = 'music-lyrics:' + user.discordId + ':' +
        getRequestClientIp(request, config.trustProxy, config.cloudflareProxySecret);
      if (!consumeRateLimit(rateKey, 12, 60_000)) {
        sendJson(response, 429, { ok: false, error: 'RATE_LIMITED' }, { 'Retry-After': '60' });
        return;
      }
      let body;
      try { body = await readActivityJsonBody(request, 8192); } catch (error) {
        sendJson(response, error.message === 'REQUEST_BODY_TOO_LARGE' ? 413 : 400, {
          ok: false,
          error: error.message === 'REQUEST_BODY_TOO_LARGE' ? 'REQUEST_BODY_TOO_LARGE' : 'INVALID_JSON',
        });
        return;
      }
      const title = String(body.title || '').trim().slice(0, 180);
      const artist = String(body.artist || '').trim().slice(0, 180);
      const album = String(body.album || '').trim().slice(0, 180);
      const duration = Number(body.durationSeconds || body.duration);
      const videoId = String(body.videoId || '').trim().slice(0, 24);
      const trackId = String(body.trackId || body.id || videoId || '').trim().slice(0, 100);
      if (!title || !artist || !trackId ||
          (Number.isFinite(duration) && (duration < 0 || duration > 4 * 60 * 60))) {
        sendJson(response, 400, { ok: false, error: 'INVALID_TRACK_METADATA' });
        return;
      }
      const savedSettings = store.getUser(user.discordId)?.audioSettings || {};
      const providerOrder = Array.isArray(savedSettings.lyricProviders)
        ? savedSettings.lyricProviders.slice(0, 24).map((provider) => String(provider).slice(0, 80))
        : null;
      try {
        const record = await getActivityLyricsService().fetchTrack({
          id: trackId,
          title,
          artist,
          album,
          duration: Number.isFinite(duration) ? duration : 0,
          videoId,
        }, { providerOrder });
        const lines = formatLiveLyricLines(record);
        if (!record?.tokens?.length || !lines.length) {
          sendJson(response, 404, {
            ok: false,
            error: 'SYNCED_LYRICS_NOT_FOUND',
            message: 'No synchronized lyrics were found in the configured public providers.',
          });
          return;
        }
        sendJson(response, 200, {
          ok: true,
          provider: String(record.provider || 'Synced lyrics'),
          timingFormat: String(record.timingFormat || 'ttml'),
          lines,
          attribution: record.attribution || null,
        });
      } catch (error) {
        logger.warn?.('[music] Timed lyric lookup failed: ' + String(error?.message || error).slice(0, 120));
        sendJson(response, 502, { ok: false, error: 'LYRICS_PROVIDER_UNAVAILABLE' });
      }
      return;
    }

    if (pathname === '/api/audio/settings') {
      const user = await currentUser(request);
      if (!user) {
        sendJson(response, 401, { ok: false, error: 'UNAUTHORIZED' });
        return;
      }
      if (isMoneyJarQrGenerator(user)) {
        sendJson(response, 403, { ok: false, error: 'FEATURE_NOT_AVAILABLE_FOR_QR_GENERATOR' });
        return;
      }
      if (request.method === 'GET' || request.method === 'HEAD') {
        sendJson(response, 200, {
          ok: true,
          settings: normalizeAudioSettings(user.audioSettings),
        });
        return;
      }
      if (request.method !== 'PUT') {
        sendJson(response, 405, { ok: false, error: 'METHOD_NOT_ALLOWED' }, { Allow: 'GET, HEAD, PUT' });
        return;
      }
      if (!sameOriginRequest(request, config.frontendOrigins)) {
        sendJson(response, 403, { ok: false, error: 'SAME_ORIGIN_REQUIRED' });
        return;
      }
      if (!/^application\/json(?:\s*;|$)/i.test(String(request.headers['content-type'] || ''))) {
        sendJson(response, 415, { ok: false, error: 'JSON_REQUIRED' });
        return;
      }
      const rateKey = 'audio-settings:' + user.discordId + ':' +
        getRequestClientIp(request, config.trustProxy, config.cloudflareProxySecret);
      if (!consumeRateLimit(rateKey, 20, 60_000)) {
        sendJson(response, 429, { ok: false, error: 'RATE_LIMITED' }, { 'Retry-After': '60' });
        return;
      }
      try {
        const body = await readActivityJsonBody(request, 8192);
        if (!body || typeof body !== 'object' || Array.isArray(body) ||
            !body.settings || typeof body.settings !== 'object' || Array.isArray(body.settings)) {
          sendJson(response, 400, { ok: false, error: 'INVALID_AUDIO_SETTINGS' });
          return;
        }
        const settings = normalizeAudioSettings(body.settings);
        await store.saveUser({ discordId: user.discordId, audioSettings: settings });
        sendJson(response, 200, { ok: true, settings });
      } catch (error) {
        const tooLarge = error.message === 'REQUEST_BODY_TOO_LARGE';
        sendJson(response, tooLarge ? 413 : 400, {
          ok: false,
          error: tooLarge ? 'REQUEST_BODY_TOO_LARGE' : 'INVALID_AUDIO_SETTINGS',
        });
      }
      return;
    }

    if (pathname === '/api/movies/search') {
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        sendJson(response, 405, { ok: false, error: 'METHOD_NOT_ALLOWED' }, { Allow: 'GET, HEAD' });
        return;
      }
      const user = await currentUser(request);
      if (!user) {
        sendJson(response, 401, { ok: false, error: 'UNAUTHORIZED' });
        return;
      }
      if (isMoneyJarQrGenerator(user)) {
        sendJson(response, 403, { ok: false, error: 'FEATURE_NOT_AVAILABLE_FOR_QR_GENERATOR' });
        return;
      }
      const query = String(requestUrl.searchParams.get('q') || '').trim().slice(0, 180);
      if (query.length < 2) {
        sendJson(response, 200, { ok: true, results: [], query, total_results: 0, source: 'mus-api' });
        return;
      }
      const rateKey = 'movies-search:' + user.discordId + ':' +
        getRequestClientIp(request, config.trustProxy, config.cloudflareProxySecret);
      if (!consumeRateLimit(rateKey, 30, 60_000)) {
        sendJson(response, 429, { ok: false, error: 'RATE_LIMITED' }, { 'Retry-After': '60' });
        return;
      }
      let upstreamUrl;
      try {
        const base = new URL(String(env.MUS_API_BASE_URL || env.MUS_API_BASE ||
          'https://mus-api.palabokmagtiis.workers.dev').trim());
        if (base.protocol !== 'https:' || base.username || base.password) throw new Error('Invalid Mus-API origin.');
        upstreamUrl = new URL('/api/movies/search', base);
        upstreamUrl.searchParams.set('q', query);
      } catch {
        sendJson(response, 503, { ok: false, error: 'MOVIE_CATALOG_NOT_CONFIGURED' });
        return;
      }
      try {
        const upstream = await fetchImpl(upstreamUrl, {
          method: 'GET',
          headers: { accept: 'application/json' },
          cache: 'no-store',
          redirect: 'error',
          signal: AbortSignal.timeout(9000),
        });
        if (!upstream.ok) {
          try { await upstream.body?.cancel(); } catch {}
          sendJson(response, upstream.status === 404 ? 503 : 502, {
            ok: false,
            error: upstream.status === 404 ? 'MOVIE_CATALOG_ROUTE_UNAVAILABLE' : 'MOVIE_CATALOG_UNAVAILABLE',
          });
          return;
        }
        const text = await upstream.text();
        if (Buffer.byteLength(text, 'utf8') > 2 * 1024 * 1024) {
          sendJson(response, 502, { ok: false, error: 'MOVIE_CATALOG_RESPONSE_TOO_LARGE' });
          return;
        }
        const payload = text ? JSON.parse(text) : {};
        const raw = Array.isArray(payload.results) ? payload.results : [];
        const results = raw.slice(0, 40).filter((item) => item && typeof item === 'object').map((item) => ({
          id: String(item.id || '').slice(0, 32),
          media_type: item.media_type === 'tv' ? 'tv' : 'movie',
          title: String(item.title || item.name || '').slice(0, 240),
          name: String(item.name || '').slice(0, 240),
          poster_path: String(item.poster_path || '').slice(0, 500),
          backdrop_path: String(item.backdrop_path || '').slice(0, 500),
          release_date: String(item.release_date || '').slice(0, 32),
          first_air_date: String(item.first_air_date || '').slice(0, 32),
          overview: String(item.overview || '').slice(0, 4000),
          vote_average: Math.max(0, Math.min(10, Number(item.vote_average) || 0)),
        })).filter((item) => item.id && item.title);
        sendJson(response, 200, {
          ok: true,
          results,
          query,
          total_results: Math.max(0, Number(payload.total_results) || results.length),
          source: String(payload.source || 'mus-api').slice(0, 48),
        });
      } catch (error) {
        logger.warn('[movies] Mus-API search unavailable: ' + String(error?.message || error).slice(0, 140));
        sendJson(response, 502, { ok: false, error: 'MOVIE_CATALOG_UNAVAILABLE' });
      }
      return;
    }

    if (pathname === '/api/dashboard/grades') {
      const user = await currentUser(request);
      if (!user) {
        sendJson(response, 401, { ok: false, error: 'UNAUTHORIZED' });
        return;
      }
      if (isMoneyJarQrGenerator(user)) {
        sendJson(response, 403, { ok: false, error: 'FEATURE_NOT_AVAILABLE_FOR_QR_GENERATOR' });
        return;
      }
      if (request.method === 'GET' || request.method === 'HEAD') {
        sendJson(response, 200, {
          ok: true,
          grades: Array.isArray(user.grades) ? user.grades : [],
          updatedAt: user.gradesUpdatedAt || null,
        });
        return;
      }
      sendJson(response, 405, { ok: false, error: 'METHOD_NOT_ALLOWED' }, { Allow: 'GET, HEAD' });
      return;
    }

    if (pathname === '/api/dashboard/greeting') {
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        sendJson(response, 405, { ok: false, error: 'METHOD_NOT_ALLOWED' }, { Allow: 'GET, HEAD' });
        return;
      }
      const user = await currentUser(request);
      if (!user) {
        sendJson(response, 401, { ok: false, error: 'UNAUTHORIZED' });
        return;
      }
      const approvedName = config.greetingNames.get(normalizeUsername(user.username)) || user.globalName || user.username || 'Member';
      const weather = await getStocktonWeather();
      const message = buildDashboardGreeting(new Date(), approvedName, weather);
      sendJson(response, 200, {
        ok: true,
        message,
        weather,
        source: weather ? 'Open-Meteo' : null,
        updatedAt: new Date().toISOString(),
      });
      return;
    }

    const activityFrameParamsPresent = requestUrl.searchParams.has('frame_id') &&
      requestUrl.searchParams.has('instance_id') &&
      ['desktop', 'mobile'].includes(String(requestUrl.searchParams.get('platform') || '').toLowerCase());
    const isDiscordActivityFrame = pathname === '/' && activityFrameParamsPresent;

    if (((pathname === '/activity' || pathname === '/activity/') || isDiscordActivityFrame) &&
        (request.method === 'GET' || request.method === 'HEAD')) {
      const activityPageFile = path.resolve(process.cwd(), 'assets', 'activity', 'index.html');
      let markup = '<!doctype html><title>HSoCrack</title><p>The HSoCrack Activity files are not installed.</p>';
      let status = 200;
      try {
        markup = fs.readFileSync(activityPageFile, 'utf8');
      } catch (error) {
        status = 503;
        logger.warn('[activity] Could not read Activity page: ' + String(error?.message || error).slice(0, 120));
      }
      response.removeHeader('X-Frame-Options');
      response.writeHead(status, {
        'Content-Type': 'text/html; charset=utf-8',
        'Content-Security-Policy': ACTIVITY_CONTENT_SECURITY_POLICY,
        'Cross-Origin-Resource-Policy': 'cross-origin',
        'Cache-Control': 'no-store',
        'Permissions-Policy': 'autoplay=(self)',
      });
      response.end(request.method === 'HEAD' ? undefined : markup);
      return;
    }

    if (pathname === '/activity/notices' && (request.method === 'GET' || request.method === 'HEAD')) {
      const markup = '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="dark"><title>HSoCrack</title><style>:root{color-scheme:dark;font-family:system-ui,sans-serif;background:#090b12;color:#f4f5fa}body{max-width:760px;margin:0 auto;padding:36px 24px;line-height:1.65}a{color:#d9c1e7}h1{font-size:28px;letter-spacing:-.04em}h2{margin-top:30px;font-size:17px}p,li{color:#c8cbd6}.notice{padding:20px;border:1px solid #ffffff24;border-radius:18px;background:#ffffff0a}.back{display:inline-block;margin-bottom:28px}</style></head><body><a class="back" href="/activity">← Back to Now Playing</a><h1>Open-source notices</h1><div class="notice"><p><strong>HSoCrack Discord Activity</strong> adapts BitChord-PC&#39;s full-screen Now Playing composition, artwork treatment, and MeshBackdrop shader from <a href="https://github.com/TeamBitChord/BitChord-PC">TeamBitChord/BitChord-PC</a>. The lyrics are rendered by <a href="https://github.com/uimaxbai/am-lyrics">am-lyrics</a> using HSoCrack&#39;s own syllable-timed lyric results. Animated artwork follows the provider approach from <a href="https://github.com/kushagrasinghx/BitChord">kushagrasinghx/BitChord</a>.</p><p>The BitChord-PC-derived Activity component is licensed under GPL-3.0-only. am-lyrics is an independently licensed MPL-2.0 dependency loaded from esm.sh. The Activity removes BitChord-PC playback, queue, favorite, device, desktop, and window controls while preserving the Now Playing screen&#39;s original layout and presentation.</p><p><a href="/assets/activity/NOTICE.md">Read the complete source notice</a> · <a href="/assets/activity/LICENSE-GPL-3.0.txt">Read GNU GPL version 3.0</a></p><p>This Activity is provided without warranty, as permitted by the license. HSoCrack is not affiliated with or endorsed by BitChord, Apple, Tidal, Spotify, or Discord.</p></div><h2>Upstream source projects</h2><ul><li><a href="https://github.com/TeamBitChord/BitChord-PC">BitChord-PC</a> — Now Playing interface source.</li><li><a href="https://github.com/kushagrasinghx/BitChord">BitChord Android</a> — animated-cover provider ordering and matching approach.</li></ul></body></html>';
      response.removeHeader('X-Frame-Options');
      response.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Content-Security-Policy': ACTIVITY_CONTENT_SECURITY_POLICY,
        'Cache-Control': 'no-store',
      });
      response.end(request.method === 'HEAD' ? undefined : markup);
      return;
    }

    const activityAssets = new Map([
      ['/assets/activity/activity.js', { file: 'activity.js', type: 'text/javascript; charset=utf-8' }],
      ['/assets/activity/mesh-backdrop.js', { file: 'mesh-backdrop.js', type: 'text/javascript; charset=utf-8' }],
      ['/assets/activity/activity.css', { file: 'activity.css', type: 'text/css; charset=utf-8' }],
      ['/assets/activity/NOTICE.md', { file: 'NOTICE.md', type: 'text/markdown; charset=utf-8' }],
      ['/assets/activity/LICENSE-GPL-3.0.txt', { file: 'LICENSE-GPL-3.0.txt', type: 'text/plain; charset=utf-8' }],
    ]);
    if (activityAssets.has(pathname) && (request.method === 'GET' || request.method === 'HEAD')) {
      const asset = activityAssets.get(pathname);
      const activityAssetFile = path.resolve(process.cwd(), 'assets', 'activity', asset.file);
      try {
        const stats = fs.statSync(activityAssetFile);
        if (!stats.isFile()) throw new Error('Activity asset is not a file.');
        response.writeHead(200, {
          'Content-Type': asset.type,
          'Content-Length': stats.size,
          // Keep Discord's embedded webview from retaining a previous player skin after deployment.
          'Cache-Control': 'no-store',
        });
        if (request.method === 'HEAD') response.end();
        else fs.createReadStream(activityAssetFile).pipe(response);
      } catch (error) {
        logger.warn('[activity] Could not read Activity asset: ' + String(error?.message || error).slice(0, 120));
        response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
        response.end(request.method === 'HEAD' ? undefined : 'Activity asset not found');
      }
      return;
    }

    if ((pathname === '/api/activity/token' || pathname === '/api/activity/now-playing') &&
        request.method !== (pathname.endsWith('/token') ? 'POST' : 'GET')) {
      response.writeHead(405, {
        Allow: pathname.endsWith('/token') ? 'POST' : 'GET',
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      });
      response.end(JSON.stringify({ ok: false, error: 'METHOD_NOT_ALLOWED' }));
      return;
    }

    if (pathname === '/api/activity/token' && request.method === 'POST') {
      if (!sameOriginRequest(request, config.frontendOrigins)) {
        sendJson(response, 403, { ok: false, error: 'SAME_ORIGIN_REQUIRED' });
        return;
      }
      const activityIp = getRequestClientIp(request, config.trustProxy, config.cloudflareProxySecret);
      if (!consumeRateLimit('activity-auth:' + activityIp, 15, 60_000)) {
        sendJson(response, 429, { ok: false, error: 'RATE_LIMITED' }, { 'Retry-After': '60' });
        return;
      }
      if (!/^application\/json(?:\s*;|$)/i.test(String(request.headers['content-type'] || ''))) {
        sendJson(response, 415, { ok: false, error: 'JSON_REQUIRED' });
        return;
      }
      let body;
      try {
        body = await readActivityJsonBody(request);
      } catch (error) {
        const tooLarge = error.message === 'REQUEST_BODY_TOO_LARGE';
        sendJson(response, tooLarge ? 413 : 400, {
          ok: false,
          error: tooLarge ? 'REQUEST_BODY_TOO_LARGE' : 'INVALID_JSON',
        });
        return;
      }

      const code = String(body.code || '').trim();
      if (!code || code.length > 2048) {
        sendJson(response, 400, { ok: false, error: 'INVALID_AUTHORIZATION_CODE' });
        return;
      }
      if (!config.clientSecret || !config.guildId || !config.botToken) {
        sendJson(response, 503, { ok: false, error: 'ACTIVITY_AUTH_NOT_CONFIGURED' });
        return;
      }

      try {
        const tokenResponse = await fetchImpl('https://discord.com/api/oauth2/token', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
          body: new URLSearchParams({
            client_id: config.clientId,
            client_secret: config.clientSecret,
            grant_type: 'authorization_code',
            code,
          }),
          signal: AbortSignal.timeout(12_000),
        });
        const tokenPayload = await tokenResponse.json().catch(() => ({}));
        if (!tokenResponse.ok || !tokenPayload.access_token) {
          sendJson(response, 401, { ok: false, error: 'DISCORD_AUTHORIZATION_FAILED' });
          return;
        }

        const user = await discordFetch('https://discord.com/api/v10/users/@me', {
          headers: { Authorization: 'Bearer ' + tokenPayload.access_token },
        }, fetchImpl);

        const member = await discordFetch(
          'https://discord.com/api/v10/guilds/' + encodeURIComponent(config.guildId) +
            '/members/' + encodeURIComponent(String(user.id)),
          { headers: { Authorization: 'Bot ' + config.botToken } },
          fetchImpl,
        );
        if (!member?.user?.id || String(member.user.id) !== String(user.id)) {
          sendJson(response, 403, { ok: false, error: 'ACTIVITY_SERVER_MEMBERSHIP_REQUIRED' });
          return;
        }

        const sessionToken = randomBytes(32).toString('base64url');
        const ttlSeconds = Math.max(300, Math.min(Number(tokenPayload.expires_in) || 21_600, 21_600));
        activitySessions.set(digest(sessionToken), {
          userId: String(user.id),
          username: String(user.username || ''),
          expiresAt: Date.now() + ttlSeconds * 1000,
          mediaTokens: new Map(),
        });
        while (activitySessions.size > 300) activitySessions.delete(activitySessions.keys().next().value);

        sendJson(response, 200, {
          ok: true,
          access_token: tokenPayload.access_token,
          session_token: sessionToken,
          user: {
            id: String(user.id),
            username: String(user.username || ''),
            global_name: String(user.global_name || user.username || ''),
          },
        });
      } catch (error) {
        logger.warn('[activity] Discord authorization failed: ' + String(error?.message || error).slice(0, 140));
        const status = Number(error?.status) === 404 ? 403 : 502;
        sendJson(response, status, {
          ok: false,
          error: status === 403 ? 'ACTIVITY_SERVER_MEMBERSHIP_REQUIRED' : 'DISCORD_AUTHORIZATION_UNAVAILABLE',
        });
      }
      return;
    }

    if (pathname === '/api/activity/now-playing' && request.method === 'GET') {
      const session = activitySession(request);
      if (!session) {
        sendJson(response, 401, { ok: false, error: 'UNAUTHORIZED_ACTIVITY_SESSION' });
        return;
      }
      if (!consumeActivityPoll(session)) {
        sendJson(response, 429, { ok: false, error: 'RATE_LIMITED' }, { 'Retry-After': '10' });
        return;
      }
      const snapshot = readActivityPlayback(activityStateFile);
      logActivityPlayback(snapshot);
      if (!snapshot.playing || !snapshot.track) {
        sendJson(response, 200, snapshot);
        return;
      }

      const track = snapshot.track;
      const lyricsEntry = startActivityLyrics(track);
      const artworkEntry = startActivityArtwork(track);
      const queryTrackId = encodeURIComponent(track.id);
      const mediaTicket = artworkEntry.result?.staticUrl || artworkEntry.result?.animatedUrl
        ? issueActivityMediaToken(session, track.id)
        : '';
      sendJson(response, 200, {
        ...snapshot,
        artworkState: artworkEntry.status,
        staticArtworkUrl: artworkEntry.result?.staticUrl
          ? '/api/activity/media/static?trackId=' + queryTrackId + '&ticket=' + encodeURIComponent(mediaTicket)
          : '',
        motionArtworkUrl: artworkEntry.result?.animatedUrl
          ? '/api/activity/media/motion?trackId=' + queryTrackId + '&ticket=' + encodeURIComponent(mediaTicket)
          : '',
        motionArtworkSource: artworkEntry.result?.source || null,
        lyricsStatus: lyricsEntry.status,
        lyrics: lyricsEntry.result,
      });
      return;
    }

    if ((pathname === '/api/activity/media/static' || pathname === '/api/activity/media/motion') &&
        (request.method === 'GET' || request.method === 'HEAD')) {
      const requestedTrackId = String(requestUrl.searchParams.get('trackId') || '').slice(0, 200);
      const ticket = activityMediaTicket(requestUrl.searchParams.get('ticket'), requestedTrackId);
      if (!ticket) {
        sendJson(response, 401, { ok: false, error: 'UNAUTHORIZED_ACTIVITY_MEDIA' });
        return;
      }
      const snapshot = readActivityPlayback(activityStateFile);
      if (!requestedTrackId || !snapshot.playing || String(snapshot.track?.id) !== requestedTrackId) {
        sendJson(response, 404, { ok: false, error: 'ARTWORK_NOT_FOUND' });
        return;
      }

      const entry = activityArtwork.get(requestedTrackId) || startActivityArtwork(snapshot.track);
      if (entry.status === 'loading' && entry.promise) {
        try { await entry.promise; } catch { /* Missing artwork is a graceful fallback. */ }
      }
      const mediaUrl = pathname.endsWith('/static')
        ? entry.result?.staticUrl
        : entry.result?.animatedUrl;
      const safeUrl = safeActivityMediaUrl(mediaUrl);
      if (!safeUrl) {
        sendJson(response, 404, { ok: false, error: 'ARTWORK_NOT_FOUND' });
        return;
      }

      try {
        const headers = { Accept: pathname.endsWith('/static') ? 'image/avif,image/webp,image/*,*/*;q=0.8' : 'video/mp4,video/*;q=0.9,*/*;q=0.8' };
        const range = String(request.headers.range || '').trim();
        if (range && pathname.endsWith('/motion')) headers.Range = range;
        const upstream = await fetchSafeActivityResource(fetchImpl, safeUrl, {
          method: request.method,
          headers,
        }, 20_000);
        const finalUrl = safeActivityMediaUrl(upstream.url || safeUrl);
        const upstreamType = String(upstream.headers.get('content-type') || '')
          .split(';', 1)[0].trim().toLowerCase();
        const validMediaType = !upstreamType ||
          (pathname.endsWith('/static')
            ? /^image\/(?:avif|gif|jpe?g|png|webp)$/.test(upstreamType)
            : /^video\/(?:mp4|webm|quicktime|x-m4v)$/.test(upstreamType));
        if (!upstream.ok || !finalUrl || !validMediaType) {
          try { await upstream.body?.cancel(); } catch {}
          response.writeHead(upstream.status >= 400 ? upstream.status : 502, {
            'Content-Type': 'text/plain; charset=utf-8',
            'Cache-Control': 'no-store',
          });
          response.end('Artwork unavailable');
          return;
        }

        const responseHeaders = {
          'Content-Type': upstream.headers.get('content-type') ||
            (pathname.endsWith('/static') ? 'image/jpeg' : 'video/mp4'),
          'Cache-Control': 'private, max-age=60',
          'Cross-Origin-Resource-Policy': 'cross-origin',
          'Accept-Ranges': upstream.headers.get('accept-ranges') || 'bytes',
        };
        for (const name of ['content-length', 'content-range']) {
          const value = upstream.headers.get(name);
          if (value) responseHeaders[name] = value;
        }
        response.writeHead(upstream.status, responseHeaders);
        if (request.method === 'HEAD' || !upstream.body) {
          try { await upstream.body?.cancel(); } catch {}
          response.end();
          return;
        }
        Readable.fromWeb(upstream.body).on('error', () => response.destroy()).pipe(response);
      } catch (error) {
        logger.warn('[activity] Media proxy failed: ' + String(error?.message || error).slice(0, 120));
        if (!response.headersSent) sendJson(response, 502, { ok: false, error: 'ARTWORK_PROXY_FAILED' });
        else response.destroy();
      }
      return;
    }

    if (pathname === '/assets/web/jupiter-icon') {
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        response.writeHead(405, { Allow: 'GET, HEAD', 'Content-Type': 'text/plain; charset=utf-8' });
        response.end('Method not allowed');
        return;
      }
      const icon = await getJupiterIconAsset();
      response.writeHead(200, {
        'Content-Type': icon.contentType,
        'Content-Length': icon.body.length,
        'Cache-Control': icon.cacheControl,
        'Cross-Origin-Resource-Policy': 'cross-origin',
        'X-Content-Type-Options': 'nosniff',
      });
      response.end(request.method === 'HEAD' ? undefined : icon.body);
      return;
    }

    const iconFiles = new Map([
      ['settings-linear.svg', 'settings-linear.svg'],
      ['user-circle-linear.svg', 'user-circle-linear.svg'],
      ['link-linear.svg', 'link-linear.svg'],
      ['close-circle-linear.svg', 'close-circle-linear.svg'],
      ['letter-linear.svg', 'letter-linear.svg'],
      ['check-circle-linear.svg', 'check-circle-linear.svg'],
      ['lock-password-linear.svg', 'lock-password-linear.svg'],
      ['key-linear.svg', 'key-linear.svg'],
      ['shield-check-linear.svg', 'shield-check-linear.svg'],
      ['logout-2-linear.svg', 'logout-2-linear.svg'],
    ]);
    if (pathname.startsWith('/icons/')) {
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        response.writeHead(405, { Allow: 'GET, HEAD', 'Content-Type': 'text/plain; charset=utf-8' });
        response.end('Method not allowed');
        return;
      }
      const requestedIcon = pathname.slice('/icons/'.length);
      const iconFile = iconFiles.get(requestedIcon);
      if (!iconFile) {
        response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
        response.end(request.method === 'HEAD' ? undefined : 'Icon not found');
        return;
      }
      const iconPath = path.resolve(process.cwd(), 'node_modules', '@icons-d2', 'svg', 'svg', iconFile);
      try {
        const stats = fs.statSync(iconPath);
        if (!stats.isFile() || stats.size > 32 * 1024) throw new Error('Invalid icon asset.');
        response.writeHead(200, { 'Content-Type': 'image/svg+xml; charset=utf-8', 'Content-Length': stats.size, 'Cache-Control': 'public, max-age=604800, immutable' });
        if (request.method === 'HEAD') response.end();
        else fs.createReadStream(iconPath).pipe(response);
      } catch {
        response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
        response.end(request.method === 'HEAD' ? undefined : 'Icon asset unavailable');
      }
      return;
    }

    if (pathname === '/favicon.svg' && (request.method === 'GET' || request.method === 'HEAD')) {
      const faviconImage = await getFaviconImage();
      if (!faviconImage) {
        response.writeHead(503, {
          'Content-Type': 'text/plain; charset=utf-8',
          'Cache-Control': 'no-store',
          'Retry-After': '300',
        });
        response.end(request.method === 'HEAD' ? undefined : 'Discord application icon unavailable');
        return;
      }
      // Wrap the live Discord application icon in an Apple-style rounded-square
      // SVG mask so the browser favicon has consistent corner geometry.
      const faviconData = 'data:' + faviconImage.contentType + ';base64,' + faviconImage.bytes.toString('base64');
      const faviconSvg = Buffer.from(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">' +
        '<defs><clipPath id="icon-mask"><rect x="2" y="2" width="124" height="124" rx="28"/></clipPath></defs>' +
        '<rect width="128" height="128" rx="30" fill="#171923"/>' +
        '<image href="' + faviconData + '" x="2" y="2" width="124" height="124" preserveAspectRatio="xMidYMid slice" clip-path="url(#icon-mask)"/>' +
        '</svg>',
        'utf8',
      );
      response.writeHead(200, {
        'Content-Type': 'image/svg+xml; charset=utf-8',
        'Content-Length': faviconSvg.length,
        'Cache-Control': 'public, max-age=300, stale-while-revalidate=60',
        'Cross-Origin-Resource-Policy': 'cross-origin',
      });
      response.end(request.method === 'HEAD' ? undefined : faviconSvg);
      return;
    }

    if (pathname === '/favicon.svg' && request.method !== 'GET' && request.method !== 'HEAD') {
      response.writeHead(405, { Allow: 'GET, HEAD', 'Content-Type': 'text/plain; charset=utf-8' });
      response.end('Method not allowed');
      return;
    }

    if (pathname === '/assets/web/d8680b1c1576ecc8.svg' && (request.method === 'GET' || request.method === 'HEAD')) {
      try {
        const stats = fs.statSync(loginBackgroundFile);
        if (!stats.isFile()) throw new Error('Login background is not a file.');
        response.writeHead(200, {
          'Content-Type': 'image/svg+xml; charset=utf-8',
          'Content-Length': stats.size,
          'Cache-Control': 'public, max-age=3600',
        });
        if (request.method === 'HEAD') {
          response.end();
          return;
        }
        const stream = fs.createReadStream(loginBackgroundFile);
        stream.on('error', (error) => {
          logger.warn('[web] Could not read the login background: ' + String(error?.message || error).slice(0, 160));
          if (!response.headersSent) response.writeHead(404);
          response.end();
        });
        stream.pipe(response);
      } catch {
        response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
        response.end(request.method === 'HEAD' ? undefined : 'Login background not found');
      }
      return;
    }

    if (pathname === '/assets/web/5abc27131b4da101245e010771dff1cdbefd7f38.svg' && (request.method === 'GET' || request.method === 'HEAD')) {
      try {
        const stats = fs.statSync(discordLoginIconFile);
        if (!stats.isFile() || stats.size > 32 * 1024) throw new Error('Discord sign-in icon is not a valid file.');
        response.writeHead(200, {
          'Content-Type': 'image/svg+xml; charset=utf-8',
          'Content-Length': stats.size,
          'Cache-Control': 'public, max-age=31536000, immutable',
        });
        if (request.method === 'HEAD') {
          response.end();
          return;
        }
        const stream = fs.createReadStream(discordLoginIconFile);
        stream.on('error', (error) => {
          logger.warn('[web] Could not read the Discord sign-in icon: ' + String(error?.message || error).slice(0, 160));
          if (!response.headersSent) response.writeHead(404);
          response.end();
        });
        stream.pipe(response);
      } catch {
        response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
        response.end(request.method === 'HEAD' ? undefined : 'Discord sign-in icon not found');
      }
      return;
    }

    if (pathname === '/assets/web/67110b10efb84547ce5e8ef7_ABCGintoDiscordNord-Bold.woff2' && (request.method === 'GET' || request.method === 'HEAD')) {
      try {
        const stats = fs.statSync(discordLoginFontFile);
        if (!stats.isFile() || stats.size > 256 * 1024) throw new Error('Discord sign-in font is not a valid file.');
        response.writeHead(200, {
          'Content-Type': 'font/woff2',
          'Content-Length': stats.size,
          'Cache-Control': 'public, max-age=31536000, immutable',
          'X-Content-Type-Options': 'nosniff',
        });
        if (request.method === 'HEAD') {
          response.end();
          return;
        }
        const stream = fs.createReadStream(discordLoginFontFile);
        stream.on('error', (error) => {
          logger.warn('[web] Could not read the Discord sign-in font: ' + String(error?.message || error).slice(0, 160));
          if (!response.headersSent) response.writeHead(404);
          response.end();
        });
        stream.pipe(response);
      } catch {
        response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
        response.end(request.method === 'HEAD' ? undefined : 'Discord sign-in font not found');
      }
      return;
    }

    const mediaPageAssets = new Map([
      ['/assets/web/app-pages.css', { file: 'app-pages.css', type: 'text/css; charset=utf-8', max: 512 * 1024 }],
      ['/assets/web/app-pages.js', { file: 'app-pages.js', type: 'text/javascript; charset=utf-8', max: 128 * 1024 }],
      ['/assets/web/music.js', { file: 'music.js', type: 'text/javascript; charset=utf-8', max: 256 * 1024 }],
      ['/assets/web/apple-private-player.js', { file: 'apple-private-player.js', type: 'text/javascript; charset=utf-8', max: 64 * 1024 }],
      ['/assets/web/music-connections.js', { file: 'music-connections.js', type: 'text/javascript; charset=utf-8', max: 64 * 1024 }],
      ['/assets/web/games.js', { file: 'games.js', type: 'text/javascript; charset=utf-8', max: 128 * 1024 }],
      ['/assets/web/movies.js', { file: 'movies.js', type: 'text/javascript; charset=utf-8', max: 128 * 1024 }],
      ['/assets/web/audio-settings.js', { file: 'audio-settings.js', type: 'text/javascript; charset=utf-8', max: 128 * 1024 }],
    ]);
    if (mediaPageAssets.has(pathname) && (request.method === 'GET' || request.method === 'HEAD')) {
      const asset = mediaPageAssets.get(pathname);
      const assetFile = path.resolve(process.cwd(), 'assets', 'web', asset.file);
      try {
        const stats = fs.statSync(assetFile);
        if (!stats.isFile() || stats.size > asset.max) throw new Error('Invalid dashboard media asset.');
        response.writeHead(200, {
          'Content-Type': asset.type,
          'Content-Length': stats.size,
          'Cache-Control': 'no-cache',
          'X-Content-Type-Options': 'nosniff',
        });
        if (request.method === 'HEAD') response.end();
        else fs.createReadStream(assetFile).pipe(response);
      } catch (error) {
        logger.warn('[web] Could not read dashboard media asset: ' + String(error?.message || error).slice(0, 120));
        response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
        response.end(request.method === 'HEAD' ? undefined : 'Dashboard media asset not found');
      }
      return;
    }
    if (pathname.startsWith('/assets/web/app-pages.') || pathname.startsWith('/assets/web/music.') ||
        pathname.startsWith('/assets/web/games.') || pathname.startsWith('/assets/web/movies.') ||
        pathname.startsWith('/assets/web/audio-settings.')) {
      response.writeHead(405, { Allow: 'GET, HEAD', 'Content-Type': 'text/plain; charset=utf-8' });
      response.end('Method not allowed');
      return;
    }

    if (pathname === '/assets/web/account.js' && (request.method === 'GET' || request.method === 'HEAD')) {
      const accountScriptFile = path.resolve(process.cwd(), 'assets', 'web', 'account.js');
      try {
        const stats = fs.statSync(accountScriptFile);
        if (!stats.isFile() || stats.size > 1024 * 1024) throw new Error('Invalid account script.');
        response.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8', 'Content-Length': stats.size, 'Cache-Control': 'no-cache' });
        if (request.method === 'HEAD') response.end();
        else fs.createReadStream(accountScriptFile).pipe(response);
      } catch {
        response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        response.end(request.method === 'HEAD' ? undefined : 'Account script not found');
      }
      return;
    }

    if (pathname === '/assets/web/money-jar.js' && (request.method === 'GET' || request.method === 'HEAD')) {
      const moneyJarScriptFile = path.resolve(process.cwd(), 'assets', 'web', 'money-jar.js');
      try {
        const stats = fs.statSync(moneyJarScriptFile);
        if (!stats.isFile() || stats.size > 128 * 1024) throw new Error('Invalid Money Jar script.');
        response.writeHead(200, {
          'Content-Type': 'text/javascript; charset=utf-8',
          'Content-Length': stats.size,
          'Cache-Control': 'no-cache',
        });
        if (request.method === 'HEAD') response.end();
        else fs.createReadStream(moneyJarScriptFile).pipe(response);
      } catch {
        response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        response.end(request.method === 'HEAD' ? undefined : 'Money Jar script not found');
      }
      return;
    }

    if (pathname === '/assets/web/security.js' && (request.method === 'GET' || request.method === 'HEAD')) {
      const securityScriptFile = path.resolve(process.cwd(), 'assets', 'web', 'security.js');
      try {
        const stats = fs.statSync(securityScriptFile);
        if (!stats.isFile() || stats.size > 256 * 1024) throw new Error('Invalid security script.');
        response.writeHead(200, {
          'Content-Type': 'text/javascript; charset=utf-8',
          'Content-Length': stats.size,
          'Cache-Control': 'no-cache',
        });
        if (request.method === 'HEAD') response.end();
        else fs.createReadStream(securityScriptFile).pipe(response);
      } catch {
        response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        response.end(request.method === 'HEAD' ? undefined : 'Security script not found');
      }
      return;
    }

    if (pathname === '/assets/web/hsocrack_logo.png') {
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        response.writeHead(405, { Allow: 'GET, HEAD', 'Content-Type': 'text/plain; charset=utf-8' });
        response.end('Method not allowed');
        return;
      }

      const logoFile = path.resolve(process.cwd(), 'assets', 'web', 'hsocrack_logo.png');
      try {
        const stats = fs.statSync(logoFile);
        if (!stats.isFile() || stats.size > 512 * 1024) throw new Error('Invalid HSoCrack navbar logo.');
        response.writeHead(200, {
          'Content-Type': 'image/png',
          'Content-Length': stats.size,
          'Cache-Control': 'public, max-age=31536000, immutable',
          'X-Content-Type-Options': 'nosniff',
        });
        if (request.method === 'HEAD') response.end();
        else {
          const stream = fs.createReadStream(logoFile);
          stream.on('error', () => {
            if (!response.headersSent) response.writeHead(404);
            response.end();
          });
          stream.pipe(response);
        }
      } catch {
        response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
        response.end(request.method === 'HEAD' ? undefined : 'HSoCrack navbar logo not found');
      }
      return;
    }

    const wallpaperPreviewAssetPrefix = '/assets/web/wallpaper-previews/';
    if (pathname.startsWith(wallpaperPreviewAssetPrefix)) {
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        response.writeHead(405, { Allow: 'GET, HEAD', 'Content-Type': 'text/plain; charset=utf-8' });
        response.end('Method not allowed'); return;
      }
      let previewName = '';
      try { previewName = decodeURIComponent(pathname.slice(wallpaperPreviewAssetPrefix.length)); } catch { previewName = ''; }
      if (!/^[A-Za-z0-9_-]+\.webp$/i.test(previewName)) {
        response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
        response.end(request.method === 'HEAD' ? undefined : 'Wallpaper preview not found'); return;
      }
      const previewDirectory = path.resolve(process.cwd(), 'assets', 'web', 'wallpaper-previews');
      const previewFile = path.resolve(previewDirectory, previewName);
      try {
        if (path.dirname(previewFile) !== previewDirectory || !fs.readdirSync(previewDirectory).includes(previewName)) throw new Error('Wallpaper preview is not in the catalogue.');
        const stats = fs.statSync(previewFile);
        if (!stats.isFile() || stats.size > 1024 * 1024) throw new Error('Invalid wallpaper preview.');
        response.writeHead(200, { 'Content-Type': 'image/webp', 'Content-Length': stats.size, 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff' });
        if (request.method === 'HEAD') response.end();
        else fs.createReadStream(previewFile).pipe(response);
      } catch {
        response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
        response.end(request.method === 'HEAD' ? undefined : 'Wallpaper preview not found');
      }
      return;
    }

    const wallpaperAssetPrefix = '/assets/web/wallpaper/';
    if (pathname.startsWith(wallpaperAssetPrefix)) {
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        response.writeHead(405, { Allow: 'GET, HEAD', 'Content-Type': 'text/plain; charset=utf-8' });
        response.end('Method not allowed'); return;
      }
      let wallpaperName = '';
      try { wallpaperName = decodeURIComponent(pathname.slice(wallpaperAssetPrefix.length)); } catch { wallpaperName = ''; }
      if (!/^[A-Za-z0-9_-]+\.(?:jpe?g|png|webp)$/i.test(wallpaperName)) {
        response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
        response.end(request.method === 'HEAD' ? undefined : 'Wallpaper not found'); return;
      }
      const wallpaperDirectory = path.resolve(process.cwd(), 'assets', 'web', 'wallpaper');
      const wallpaperFile = path.resolve(wallpaperDirectory, wallpaperName);
      try {
        if (path.dirname(wallpaperFile) !== wallpaperDirectory || !fs.readdirSync(wallpaperDirectory).includes(wallpaperName)) throw new Error('Wallpaper is not in the catalogue.');
        const stats = fs.statSync(wallpaperFile);
        if (!stats.isFile() || stats.size > 32 * 1024 * 1024) throw new Error('Invalid wallpaper image.');
        const extension = path.extname(wallpaperName).toLowerCase();
        const contentType = extension === '.png' ? 'image/png' : extension === '.webp' ? 'image/webp' : 'image/jpeg';
        response.writeHead(200, { 'Content-Type': contentType, 'Content-Length': stats.size, 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff' });
        if (request.method === 'HEAD') response.end();
        else {
          const stream = fs.createReadStream(wallpaperFile);
          stream.on('error', () => { if (!response.headersSent) response.writeHead(404); response.end(); });
          stream.pipe(response);
        }
      } catch {
        response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
        response.end(request.method === 'HEAD' ? undefined : 'Wallpaper not found');
      }
      return;
    }

    const frutigerIconPrefix = '/assets/web/frutiger_aero_icons/';
    if (pathname.startsWith(frutigerIconPrefix)) {
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        response.writeHead(405, { Allow: 'GET, HEAD', 'Content-Type': 'text/plain; charset=utf-8' });
        response.end('Method not allowed');
        return;
      }

      let iconName = '';
      try {
        iconName = decodeURIComponent(pathname.slice(frutigerIconPrefix.length));
      } catch {
        iconName = '';
      }

      // Serve indexed Vista ICO files and an explicit first-party Frutiger SVG set.
      const frutigerVectorIcons = new Set(['Settings.svg', 'LogOut.svg', 'Password.svg', 'Passkey.svg', 'Authenticator.svg']);
      const isIndexedIco = /^[A-Za-z&]{2,8}[0-9]{3}[.]ico$/.test(iconName);
      const isApprovedVector = frutigerVectorIcons.has(iconName);
      if (!isIndexedIco && !isApprovedVector) {
        response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
        response.end(request.method === 'HEAD' ? undefined : 'Frutiger icon not found');
        return;
      }

      const iconDirectory = path.resolve(process.cwd(), 'assets', 'web', 'frutiger_aero_icons');
      const iconFile = path.resolve(iconDirectory, iconName);
      if (path.dirname(iconFile) !== iconDirectory) {
        response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
        response.end(request.method === 'HEAD' ? undefined : 'Frutiger icon not found');
        return;
      }

      try {
        const stats = fs.statSync(iconFile);
        if (!stats.isFile() || stats.size > 2 * 1024 * 1024) throw new Error('Invalid Frutiger icon.');
        response.writeHead(200, {
          'Content-Type': iconName.endsWith('.svg') ? 'image/svg+xml; charset=utf-8' : 'image/x-icon',
          'Content-Length': stats.size,
          'Cache-Control': 'public, max-age=31536000, immutable',
          'X-Content-Type-Options': 'nosniff',
        });
        if (request.method === 'HEAD') response.end();
        else {
          const stream = fs.createReadStream(iconFile);
          stream.on('error', () => {
            if (!response.headersSent) response.writeHead(404);
            response.end();
          });
          stream.pipe(response);
        }
      } catch {
        response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
        response.end(request.method === 'HEAD' ? undefined : 'Frutiger icon not found');
      }
      return;
    }

    const liquidGlassAssets = new Map([
      ['/assets/web/liquid-glass.js', { file: 'liquid-glass.js', label: 'gentpan Liquid Glass SVG engine' }],
      ['/assets/web/liquid-glass-components.js', { file: 'liquid-glass-components.js', label: 'gentpan Liquid Glass components' }],
      ['/assets/web/liquid-glass-webgl-renderer.js', { file: 'liquid-glass-webgl-renderer.js', label: 'gentpan Liquid Glass WebGL media renderer' }],
      ['/assets/web/liquid-glass-webgl.js', { file: 'liquid-glass-webgl.js', label: 'ybouane LiquidGlass WebGL engine' }],
      ['/assets/web/liquid-glass-ui.js', { file: 'liquid-glass-ui.js', label: 'Liquid Glass dashboard integration' }],
    ]);
    if (liquidGlassAssets.has(pathname)) {
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        response.writeHead(405, { Allow: 'GET, HEAD', 'Content-Type': 'text/plain; charset=utf-8' });
        response.end('Method not allowed');
        return;
      }
      const asset = liquidGlassAssets.get(pathname);
      const assetFile = path.resolve(process.cwd(), 'assets', 'web', asset.file);
      try {
        const stats = fs.statSync(assetFile);
        if (!stats.isFile() || stats.size > 64 * 1024) throw new Error(asset.label + ' is invalid.');
        response.writeHead(200, {
          'Content-Type': 'text/javascript; charset=utf-8',
          'Content-Length': stats.size,
          'Cache-Control': 'no-cache',
          'X-Content-Type-Options': 'nosniff',
        });
        if (request.method === 'HEAD') response.end();
        else fs.createReadStream(assetFile).pipe(response);
      } catch (error) {
        logger.warn('[web] Could not read ' + asset.label + ': ' + String(error?.message || error).slice(0, 120));
        response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
        response.end(request.method === 'HEAD' ? undefined : asset.label + ' not found');
      }
      return;
    }

    if (pathname === '/assets/web/jupiter.js' && (request.method === 'GET' || request.method === 'HEAD')) {
      const jupiterScriptFile = path.resolve(process.cwd(), 'assets', 'web', 'jupiter.js');
      try {
        const stats = fs.statSync(jupiterScriptFile);
        if (!stats.isFile()) throw new Error('Jupiter connection script is not a file.');
        response.writeHead(200, {
          'Content-Type': 'text/javascript; charset=utf-8',
          'Content-Length': stats.size,
          'Cache-Control': 'no-store',
        });
        if (request.method === 'HEAD') response.end();
        else fs.createReadStream(jupiterScriptFile).pipe(response);
      } catch (error) {
        logger.warn('[web] Could not read Jupiter connection script: ' + String(error?.message || error).slice(0, 120));
        response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
        response.end(request.method === 'HEAD' ? undefined : 'Jupiter connection script not found');
      }
      return;
    }

    if (pathname === '/assets/web/grades.js' && (request.method === 'GET' || request.method === 'HEAD')) {
      const gradesScriptFile = path.resolve(process.cwd(), 'assets', 'web', 'grades.js');
      try {
        const stats = fs.statSync(gradesScriptFile);
        if (!stats.isFile()) throw new Error('Grades script is not a file.');
        response.writeHead(200, {
          'Content-Type': 'text/javascript; charset=utf-8',
          'Content-Length': stats.size,
          'Cache-Control': 'no-store',
        });
        if (request.method === 'HEAD') response.end();
        else fs.createReadStream(gradesScriptFile).pipe(response);
      } catch (error) {
        logger.warn('[web] Could not read Grades script: ' + String(error?.message || error).slice(0, 120));
        response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
        response.end(request.method === 'HEAD' ? undefined : 'Grades script not found');
      }
      return;
    }

    if (pathname === '/assets/web/greeting.js' && (request.method === 'GET' || request.method === 'HEAD')) {
      const greetingScriptFile = path.resolve(process.cwd(), 'assets', 'web', 'greeting.js');
      try {
        const stats = fs.statSync(greetingScriptFile);
        if (!stats.isFile()) throw new Error('Dashboard greeting script is not a file.');
        response.writeHead(200, {
          'Content-Type': 'text/javascript; charset=utf-8',
          'Content-Length': stats.size,
          'Cache-Control': 'no-store',
        });
        if (request.method === 'HEAD') response.end();
        else fs.createReadStream(greetingScriptFile).pipe(response);
      } catch (error) {
        logger.warn('[web] Could not read dashboard greeting script: ' + String(error?.message || error).slice(0, 120));
        response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
        response.end(request.method === 'HEAD' ? undefined : 'Dashboard greeting script not found');
      }
      return;
    }

    if (pathname === '/assets/web/money-jar.css' && (request.method === 'GET' || request.method === 'HEAD')) {
      const moneyJarStylesheetFile = path.resolve(process.cwd(), 'assets', 'web', 'money-jar.css');
      try {
        const stats = fs.statSync(moneyJarStylesheetFile);
        if (!stats.isFile() || stats.size > 512 * 1024) throw new Error('Money Jar stylesheet is invalid.');
        response.writeHead(200, {
          'Content-Type': 'text/css; charset=utf-8',
          'Content-Length': stats.size,
          'Cache-Control': 'public, max-age=300',
        });
        if (request.method === 'HEAD') response.end();
        else fs.createReadStream(moneyJarStylesheetFile).pipe(response);
      } catch (error) {
        logger.warn('[web] Could not read Money Jar stylesheet: ' + String(error?.message || error).slice(0, 120));
        response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
        response.end(request.method === 'HEAD' ? undefined : 'Money Jar stylesheet not found');
      }
      return;
    }

    if (pathname === '/assets/web/money-jar.css' && request.method !== 'GET' && request.method !== 'HEAD') {
      response.writeHead(405, { Allow: 'GET, HEAD', 'Content-Type': 'text/plain; charset=utf-8' });
      response.end('Method not allowed');
      return;
    }

    if ((pathname === '/assets/web/backgrounds.bundle.js' || pathname === '/assets/web/backgrounds.bundle.css') &&
        (request.method === 'GET' || request.method === 'HEAD')) {
      const isStyle = pathname.endsWith('.css');
      const backgroundBundleFile = path.resolve(process.cwd(), 'assets', 'web',
        isStyle ? 'backgrounds.bundle.css' : 'backgrounds.bundle.js');
      try {
        const stats = fs.statSync(backgroundBundleFile);
        if (!stats.isFile() || stats.size > 12 * 1024 * 1024) throw new Error('Invalid background bundle.');
        response.writeHead(200, {
          'Content-Type': isStyle ? 'text/css; charset=utf-8' : 'text/javascript; charset=utf-8',
          'Content-Length': stats.size,
          'Cache-Control': 'public, max-age=300',
        });
        if (request.method === 'HEAD') response.end();
        else fs.createReadStream(backgroundBundleFile).pipe(response);
      } catch (error) {
        logger.warn('[web] Could not read background bundle: ' + String(error?.message || error).slice(0, 120));
        response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
        response.end(request.method === 'HEAD' ? undefined : 'Background bundle not found');
      }
      return;
    }

    if ((pathname === '/assets/web/backgrounds.bundle.js' || pathname === '/assets/web/backgrounds.bundle.css') &&
        request.method !== 'GET' && request.method !== 'HEAD') {
      response.writeHead(405, { Allow: 'GET, HEAD', 'Content-Type': 'text/plain; charset=utf-8' });
      response.end('Method not allowed');
      return;
    }

    if ((pathname === '/assets/web/heatwave.js' || pathname === '/assets/web/heatwave-palette.js') &&
        (request.method === 'GET' || request.method === 'HEAD')) {
      const isPaletteModule = pathname.endsWith('/heatwave-palette.js');
      const scriptName = isPaletteModule ? 'heatwave-palette.js' : 'heatwave.js';
      const scriptLabel = isPaletteModule ? 'Heatwave palette module' : 'Heatwave script';
      const scriptFile = path.resolve(process.cwd(), 'assets', 'web', scriptName);
      try {
        const stats = fs.statSync(scriptFile);
        if (!stats.isFile() || stats.size > 64 * 1024) throw new Error(scriptLabel + ' is invalid.');
        response.writeHead(200, {
          'Content-Type': 'text/javascript; charset=utf-8',
          'Content-Length': stats.size,
          'Cache-Control': 'public, max-age=300',
        });
        if (request.method === 'HEAD') {
          response.end();
          return;
        }
        const stream = fs.createReadStream(scriptFile);
        stream.on('error', (error) => {
          logger.warn('[web] Could not read ' + scriptLabel + ': ' + String(error?.message || error).slice(0, 160));
          if (!response.headersSent) response.writeHead(404);
          response.end();
        });
        stream.pipe(response);
      } catch (error) {
        logger.warn('[web] Could not read ' + scriptLabel + ': ' + String(error?.message || error).slice(0, 160));
        response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
        response.end(request.method === 'HEAD' ? undefined : scriptLabel + ' not found');
      }
      return;
    }

    if ((pathname === '/assets/web/heatwave.js' || pathname === '/assets/web/heatwave-palette.js') &&
        request.method !== 'GET' && request.method !== 'HEAD') {
      response.writeHead(405, { Allow: 'GET, HEAD', 'Content-Type': 'text/plain; charset=utf-8' });
      response.end('Method not allowed');
      return;
    }

    if (pathname === '/assets/web/d8680b1c1576ecc8.svg' && request.method !== 'GET' && request.method !== 'HEAD') {
      response.writeHead(405, { Allow: 'GET, HEAD', 'Content-Type': 'text/plain; charset=utf-8' });
      response.end('Method not allowed');
      return;
    }

    if (pathname === '/' && !isRootOAuthCallback && (request.method === 'GET' || request.method === 'HEAD')) {
      let user = await currentUser(request);
      if (user && config.guildId && config.botToken) {
        const membership = await getGuildMember(user.discordId);
        if (membership.ok && membership.member?.user && typeof membership.member.user === 'object') {
          const memberUser = membership.member.user;
          const includesDecorationMetadata =
            Object.prototype.hasOwnProperty.call(memberUser, 'avatar_decoration_data') ||
            Object.prototype.hasOwnProperty.call(memberUser, 'avatar_decoration');
          // Guild-member responses may omit profile decoration metadata. Only sync an
          // explicit field; omission must not erase the value captured from OAuth /users/@me.
          if (includesDecorationMetadata) {
            const decorationAsset = parseAvatarDecorationAsset(memberUser);
            if (decorationAsset !== String(user.discordAvatarDecorationAsset || '')) {
              user = { ...user, discordAvatarDecorationAsset: decorationAsset };
              await store.saveUser({
                discordId: user.discordId,
                discordAvatarDecorationAsset: decorationAsset,
              });
            }
          }
        }
      }
      const appIconUrl = user ? await getBotAvatarUrl() : '';
      const approvedName = user
        ? config.greetingNames.get(normalizeUsername(user.username)) || 'Member'
        : 'Member';
      const authUnavailableMessage = String(env.WEB_AUTH_UNAVAILABLE_MESSAGE || '').trim() ||
        'Discord sign-in is not configured yet. Please check the private Discord settings on the server.';
      const markup = user
        ? dashboardPage(user, appIconUrl, approvedName,
          isMoneyJarQrGenerator(user) ? { connected: false } : await getJupiterAutomation().status(user.discordId))
        : page(null, config.ready, config.ready ? '' : authUnavailableMessage);
      const cookies = parseCookies(request.headers.cookie);
      const hasDeviceToken = validDeviceToken(cookies[DEVICE_COOKIE]);
      const deviceToken = hasDeviceToken ? cookies[DEVICE_COOKIE] : randomBytes(32).toString('base64url');
      const responseHeaders = { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' };
      if (!hasDeviceToken) responseHeaders['Set-Cookie'] = cookie(DEVICE_COOKIE, deviceToken, DEVICE_COOKIE_MAX_AGE);
      response.writeHead(200, responseHeaders);
      response.end(request.method === 'HEAD' ? undefined : markup);
      return;
    }


    if (pathname === '/auth/discord' && request.method === 'GET') {
      const ip = getRequestClientIp(request, config.trustProxy, config.cloudflareProxySecret);
      if (!config.ready) {
        const unavailableMessage = String(env.WEB_AUTH_UNAVAILABLE_MESSAGE || '').trim() ||
          'Discord sign-in needs private OAuth and allowlist settings on the server.';
        sendHtml(response, 503, page(null, false, unavailableMessage));
        return;
      }
      if (isRateLimited(ip)) {
        sendHtml(response, 429, page(null, true, 'Too many unsuccessful sign-in attempts. Try again later.'), {
          'Retry-After': '900',
        });
        return;
      }
      const cookies = parseCookies(request.headers.cookie);
      const hasDeviceToken = validDeviceToken(cookies[DEVICE_COOKIE]);
      const deviceToken = hasDeviceToken ? cookies[DEVICE_COOKIE] : randomBytes(32).toString('base64url');
      const state = randomBytes(32).toString('hex');
      const verifier = randomBytes(48).toString('base64url');
      const redirectUri = discordOAuthRedirectUri(request, config);
      logger.info?.('[web] Discord OAuth redirect selected: ' + redirectUri + '.');
      response.writeHead(302, {
        Location: authorizationUrl({
          ...config,
          redirectUri,
        }, state, verifier),
        'Cache-Control': 'no-store',
        'Set-Cookie': [
          cookie(STATE_COOKIE, state, 600),
          cookie(VERIFIER_COOKIE, verifier, 600),
          ...(hasDeviceToken ? [] : [cookie(DEVICE_COOKIE, deviceToken, DEVICE_COOKIE_MAX_AGE)]),
        ],
      });
      response.end();
      return;
    }

    if ((pathname === '/auth/discord/callback' || isRootOAuthCallback) && request.method === 'GET') {
      const ip = getRequestClientIp(request, config.trustProxy, config.cloudflareProxySecret);
      const cookies = parseCookies(request.headers.cookie);
      const hasDeviceToken = validDeviceToken(cookies[DEVICE_COOKIE]);
      const deviceToken = hasDeviceToken ? cookies[DEVICE_COOKIE] : randomBytes(32).toString('base64url');
      const accessKeys = accessBanKeys(request, config.trustProxy, config.cloudflareProxySecret);
      const clearHeaders = {
        'Set-Cookie': [
          ...clearOAuthCookies(),
          ...(hasDeviceToken ? [] : [cookie(DEVICE_COOKIE, deviceToken, DEVICE_COOKIE_MAX_AGE)]),
        ],
        'Cache-Control': 'no-store',
      };
      if (!config.ready || isRateLimited(ip)) {
        sendHtml(response, config.ready ? 429 : 503,
          page(null, config.ready, config.ready ? 'Too many unsuccessful sign-in attempts. Try again later.' : 'Discord sign-in is not configured.'), clearHeaders);
        return;
      }

      const state = requestUrl.searchParams.get('state') || '';
      const code = requestUrl.searchParams.get('code') || '';
      const providerError = requestUrl.searchParams.get('error') || '';
      const expectedState = cookies[STATE_COOKIE] || '';
      const verifier = cookies[VERIFIER_COOKIE] || '';
      if (!state || !equalSecret(state, expectedState)) {
        recordFailedAttempt(ip);
        sendHtml(response, 400, page(null, config.ready, 'The Discord sign-in request expired or could not be verified. Start again.'), clearHeaders);
        return;
      }
      if (providerError) {
        sendHtml(response, 400, page(null, config.ready, 'Discord sign-in was cancelled or declined. You can try again.'), clearHeaders);
        return;
      }
      if (!code || !verifier) {
        recordFailedAttempt(ip);
        sendHtml(response, 400, page(null, config.ready, 'The Discord sign-in request expired or could not be verified. Start again.'), clearHeaders);
        return;
      }

      try {
        const tokenData = await discordFetch('https://discord.com/api/v10/oauth2/token', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({
            client_id: config.clientId,
            client_secret: config.clientSecret,
            grant_type: 'authorization_code',
            code,
            redirect_uri: discordOAuthRedirectUri(request, config),
            code_verifier: verifier,
          }),
        }, fetchImpl);
        if (!tokenData.access_token) throw new Error('Discord did not return an access token.');

        const discordUser = await discordFetch('https://discord.com/api/v10/users/@me', {
          headers: { Authorization: 'Bearer ' + tokenData.access_token },
        }, fetchImpl);
        if (!/^\d{15,25}$/.test(String(discordUser.id || '')) || !discordUser.username || discordUser.bot) {
          throw new Error('Discord returned an incomplete or ineligible account profile.');
        }

        const membership = await getGuildMember(discordUser.id);
        if (!membership.ok) throw new Error('Could not verify Discord server membership (HTTP ' + membership.status + ').');
        const guildMember = membership.member;
        if (!guildMember || guildMember.pending === true) {
          await store.addAccessBan({
            ...accessKeys,
            discordId: discordUser.id,
            reason: guildMember ? 'membership_screening_incomplete' : 'not_in_discord_server',
          });
          recordFailedAttempt(ip);
          const reason = guildMember
            ? 'Complete membership screening in the HSoCrack Discord server before signing in.'
            : 'You must be a current member of the HSoCrack Discord server to sign in.';
          sendHtml(response, 403, page(null, false,
            reason + ' Access from this browser and network has been blocked. You can close this site.'
          ), clearHeaders);
          return;
        }

        // Website sign-in is the only Xbox authorization flow. Confirm server
        // membership first, then read the user's verified Discord Xbox connection.
        const existing = await store.getUser(discordUser.id);
        const connections = await discordFetch('https://discord.com/api/v10/users/@me/connections', {
          headers: { Authorization: 'Bearer ' + tokenData.access_token },
        }, fetchImpl);
        const xboxConnection = verifiedXboxConnection(connections);
        if (!xboxConnection) {
          response.writeHead(302, {
            Location: 'https://discord.com/settings/connections',
            'Cache-Control': 'no-store',
            'Set-Cookie': clearOAuthCookies(),
          });
          response.end();
          return;
        }

        const originalApproved = isOriginalApproved({
          discordId: String(discordUser.id),
          username: String(discordUser.username),
        });
        const guildRoles = Array.isArray(guildMember.roles) ? guildMember.roles : [];
        const roleApproved = guildRoles.includes(config.accessRoleId);
        const qrGeneratorApproved = Boolean(!originalApproved && (
          existing?.moneyJarQrGenerator ||
          (config.moneyJarQrGeneratorUsername &&
            normalizeUsername(discordUser.username) === config.moneyJarQrGeneratorUsername)
        ));
        const dashboardApproved = originalApproved || roleApproved || qrGeneratorApproved;

        const ownerUsername = normalizeUsername(env.WEB_OWNER_DISCORD_USERNAME);
        const isOwner = Boolean(existing?.isOwner || (ownerUsername && ownerUsername === normalizeUsername(discordUser.username)));
        const ownerOverride = isOwner ? String(env.WEB_OWNER_EMAIL_OVERRIDE || '').trim().toLowerCase() : '';
        const discordEmail = String(discordUser.email || '').trim().toLowerCase();
        const email = ownerOverride || discordEmail;
        const emailVerified = ownerOverride
          ? Boolean(existing?.email === ownerOverride && existing?.emailVerified)
          : Boolean(discordUser.verified && discordEmail);
        const now = Date.now();
        const minecraftXboxConnection = {
          ...xboxConnection,
          linkedAtMs: existing?.minecraftXboxConnection?.linkedAtMs || now,
        };
        const minecraftOAuthTokens = {
          accessToken: String(tokenData.access_token),
          refreshToken: String(tokenData.refresh_token || existing?.minecraftOAuthTokens?.refreshToken || ''),
          expiresAtMs: now + Math.max(60, Number(tokenData.expires_in) || 604800) * 1000,
          lastConnectionsCheckAtMs: now,
          needsAuthorization: false,
        };
        const user = {
          discordId: String(discordUser.id),
          username: String(discordUser.username),
          globalName: String(discordUser.global_name || discordUser.username),
          avatarUrl: parseAvatarUrl(discordUser),
          discordAvatarHash: String(discordUser.avatar || ''),
          discordAvatarDecorationAsset: parseAvatarDecorationAsset(discordUser),
          email,
          emailVerified,
          isOwner,
          moneyJarQrGenerator: Boolean(!originalApproved &&
            (qrGeneratorApproved || existing?.moneyJarQrGenerator)),
          // This verified connection is the sole whitelist identity saved by website sign-in.
          minecraftXboxConnection,
          minecraftOAuthTokens,
          jupiterCredentials: qrGeneratorApproved ? null : existing?.jupiterCredentials,
          jupiterConnectedAt: qrGeneratorApproved ? null : existing?.jupiterConnectedAt,
          grades: qrGeneratorApproved ? [] : existing?.grades,
          gradesUpdatedAt: qrGeneratorApproved ? null : existing?.gradesUpdatedAt,
          linkedAt: existing?.linkedAt || Date.now(),
          lastLoginAt: Date.now(),
          lastOAuthLoginAt: Date.now(),
        };
        await store.saveUser(user);
        failedAttempts.delete(ip);
        if (!dashboardApproved) {
          sendHtml(response, 200,
            page(null, false, 'You have been whitelisted, you can close this site now.'),
            clearHeaders,
          );
          return;
        }
        if (typeof store.removeAccessBans === 'function') await store.removeAccessBans(accessKeys);

        const sessionToken = randomBytes(32).toString('base64url');
        await store.createSession(sessionToken, user.discordId);
        const frontendDashboard = config.frontendUrl
          ? new URL('dashboard.html', config.frontendUrl)
          : null;
        if (frontendDashboard) {
          // The Pages frontend and Vercel API are on different sites. Carry the
          // session only in the URL fragment so it is never sent in HTTP requests
          // or referrers; the Pages bootstrap exchanges it for a partitioned
          // HttpOnly cookie before checking the session.
          frontendDashboard.hash = new URLSearchParams({ hso_session: sessionToken }).toString();
        }
        response.writeHead(302, {
          Location: frontendDashboard ? frontendDashboard.href : '/',
          'Cache-Control': 'no-store',
          'Set-Cookie': [
            cookie(SESSION_COOKIE, sessionToken, Math.floor(SESSION_TTL_MS / 1000)),
            ...clearOAuthCookies(),
            ...(hasDeviceToken ? [] : [cookie(DEVICE_COOKIE, deviceToken, DEVICE_COOKIE_MAX_AGE)]),
          ],
        });
        response.end();
      } catch (error) {
        recordFailedAttempt(ip);
        logger.warn('[web] Discord sign-in failed: ' + String(error?.message || error).slice(0, 220));
        sendHtml(response, 502, page(null, config.ready, 'Discord sign-in could not be completed. Please try again.'), clearHeaders);
      }
      return;
    }

    if (pathname === '/auth/session/activate') {
      if (request.method !== 'POST') {
        sendJson(response, 405, { ok: false, error: 'METHOD_NOT_ALLOWED' }, { Allow: 'POST, OPTIONS' });
        return;
      }
      if (!config.ready) {
        sendJson(response, 503, { ok: false, error: 'AUTH_NOT_CONFIGURED' });
        return;
      }
      if (!sameOriginRequest(request, config.frontendOrigins)) {
        sendJson(response, 403, { ok: false, error: 'SAME_ORIGIN_REQUIRED' });
        return;
      }
      if (!/^application\/json(?:\s*;|$)/i.test(String(request.headers['content-type'] || ''))) {
        sendJson(response, 415, { ok: false, error: 'JSON_REQUIRED' });
        return;
      }
      let payload;
      try {
        payload = await readActivityJsonBody(request, 2048);
      } catch {
        sendJson(response, 400, { ok: false, error: 'INVALID_REQUEST' });
        return;
      }
      const sessionToken = String(payload.sessionToken || '');
      if (!/^[A-Za-z0-9_-]{40,64}$/.test(sessionToken)) {
        sendJson(response, 400, { ok: false, error: 'INVALID_SESSION_HANDOFF' });
        return;
      }
      const accessKeys = accessBanKeys(request, config.trustProxy, config.cloudflareProxySecret);
      if (await store.isAccessBanned(accessKeys)) {
        sendJson(response, 403, { ok: false, error: 'ACCESS_BLOCKED' });
        return;
      }
      const sessionUser = await store.getUserForSession(sessionToken);
      if (!sessionUser) {
        sendJson(response, 401, { ok: false, error: 'INVALID_SESSION' });
        return;
      }
      response.writeHead(204, {
        'Cache-Control': 'no-store',
        'Set-Cookie': partitionedCookie(
          SESSION_COOKIE,
          sessionToken,
          Math.floor(SESSION_TTL_MS / 1000),
        ),
      });
      response.end();
      return;
    }

    if (pathname === '/auth/logout' && (request.method === 'GET' || request.method === 'POST')) {
      if (request.method === 'GET') {
        response.writeHead(405, { Allow: 'POST', 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
        response.end('Method not allowed');
        return;
      }
      if (!sameOriginLogoutRequest(request, config.frontendOrigins)) {
        logger.warn?.('[web] Rejected a cross-origin logout request.');
        response.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
        response.end('Forbidden');
        return;
      }
      const cookies = parseCookies(request.headers.cookie);
      const authorization = String(request.headers.authorization || '').trim();
      const bearer = /^Bearer ([A-Za-z0-9_-]{40,64})$/i.exec(authorization);
      await store.deleteSession(cookies[SESSION_COOKIE] || bearer?.[1] || '');
      const clearSessionCookies = [
        clearCookie(SESSION_COOKIE),
        partitionedCookie(SESSION_COOKIE, '', 0),
      ];
      // The GitHub Pages frontend signs out with credentialed fetch. Returning
      // a redirect there produces an opaque redirect response and can make the
      // client treat a successful logout as a failure. Keep same-origin HTML
      // form behavior, but return a clean 204 to an approved frontend origin.
      if (allowFrontendOrigin) {
        response.writeHead(204, {
          'Cache-Control': 'no-store',
          'Set-Cookie': clearSessionCookies,
        });
        response.end();
        return;
      }
      response.writeHead(303, {
        Location: config.frontendUrl || '/',
        'Cache-Control': 'no-store',
        'Set-Cookie': clearSessionCookies,
      });
      response.end();
      return;
    }

    if (pathname === '/auth/logout-all') {
      if (request.method !== 'POST') {
        response.writeHead(405, { Allow: 'POST', 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
        response.end('Method not allowed');
        return;
      }
      if (!sameOriginLogoutRequest(request, config.frontendOrigins)) {
        logger.warn?.('[web] Rejected a cross-origin all-session revocation request.');
        response.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
        response.end('Forbidden');
        return;
      }
      const user = await currentUser(request);
      if (user) await store.revokeSessions?.(user.discordId);
      const clearSessionCookies = [
        clearCookie(SESSION_COOKIE),
        partitionedCookie(SESSION_COOKIE, '', 0),
      ];
      // The Pages frontend uses credentialed fetch for both sign-out actions.
      // Return a readable success response instead of navigating to a blank 204.
      if (allowFrontendOrigin) {
        response.writeHead(204, {
          'Cache-Control': 'no-store',
          'Set-Cookie': clearSessionCookies,
        });
        response.end();
        return;
      }
      response.writeHead(303, {
        Location: config.frontendUrl || '/',
        'Cache-Control': 'no-store',
        'Set-Cookie': clearSessionCookies,
      });
      response.end();
      return;
    }

    if (request.method !== 'GET' && request.method !== 'HEAD') {
      response.writeHead(405, { Allow: 'GET, HEAD', 'Content-Type': 'text/plain; charset=utf-8' });
      response.end('Method not allowed');
      return;
    }
    response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
    response.end(request.method === 'HEAD' ? undefined : 'Not found');
    } catch (error) {
      // Never log URLs, request headers/bodies, authorization, or bearer values.
      logger.error?.('[web] Request handler failed: ' + String(error?.name || 'Error').slice(0, 80));
      if (response.headersSent || response.writableEnded) {
        response.destroy();
        return;
      }
      sendJson(response, 500, { ok: false, error: 'INTERNAL_SERVER_ERROR' });
    }
  });
  server.headersTimeout = 10_000;
  server.requestTimeout = 30_000;
  server.keepAliveTimeout = 5_000;
  server.maxHeadersCount = 50;
  server.on('close', () => {
    credentialVault?.destroy();
    store.destroy?.();
  });
  return server;
}

const CLOUDFLARE_STORE_READ_FALLBACKS = Object.freeze({
  getUser: null,
  getUserForSession: null,
  isAccessBanned: false,
  getAccessBanCounts: { ips: 0, devices: 0 },
  deleteSession: undefined,
  revokeSessions: 0,
  addAccessBan: false,
  removeExpiredSessions: undefined,
});

export function createCloudflareWebStore(namespace, { logger = console } = {}) {
  const objectName = 'hsocrack-primary-web-store-v1';
  const hasBinding = Boolean(namespace && (
    typeof namespace.getByName === 'function' ||
    (typeof namespace.idFromName === 'function' && typeof namespace.get === 'function')
  ));

  const methods = [
    'getUser',
    'saveUser',
    'createSession',
    'getUserForSession',
    'deleteSession',
    'revokeSessions',
    'isAccessBanned',
    'addAccessBan',
    'getAccessBanCounts',
    'removeExpiredSessions',
  ];

  const store = Object.fromEntries(methods.map((name) => [
    name,
    async (...args) => {
      try {
        if (!hasBinding) throw new Error('WEB_STORE binding is unavailable.');
        const stub = typeof namespace.getByName === 'function'
          ? namespace.getByName(objectName)
          : namespace.get(namespace.idFromName(objectName));
        // Durable Object RPC stubs expose their public methods through a proxy.
        // Invoke the declared operation directly rather than introspecting it.
        return await stub[name](...args);
      } catch (error) {
        // Keep the public website available during storage outages. Reads that
        // only personalize or protect the public shell degrade to safe defaults;
        // writes that create accounts or sessions still fail closed.
        logger.warn?.('[web] Persistent account storage is unavailable during ' + name + '.');
        if (Object.hasOwn(CLOUDFLARE_STORE_READ_FALLBACKS, name)) {
          return CLOUDFLARE_STORE_READ_FALLBACKS[name];
        }
        throw new Error('Persistent account storage is temporarily unavailable.');
      }
    },
  ]));

  // The current Durable Object API does not implement the new security-factor
  // challenge and lookup tables. Fail closed for those flows until it does.
  store.securityFeaturesReady = false;
  store.moneyJarFeaturesReady = false;

  // The Durable Object owns its encryption key in its own isolate. Closing an
  // HTTP adapter must not destroy the shared store or clear its in-memory key.
  store.destroy = () => {};
  return store;
}

export async function createCloudflareWebServer(options = {}) {
  const env = options.env || process.env;
  const store = createCloudflareWebStore(env.WEB_STORE, { logger: options.logger || console });
  // Do not make website startup depend on an account-store connection. Public
  // pages remain available; auth writes require the Durable Object to respond.
  return createWebServer({ ...options, store });
}
export async function startWebServer({
  port = process.env.PORT || 3000,
  host = '0.0.0.0',
  ...options
} = {}) {
  const numericPort = Number(port);
  if (!Number.isInteger(numericPort) || numericPort < 0 || numericPort > 65535) {
    throw new Error('PORT must be an integer between 0 and 65535.');
  }
  if (typeof host !== 'string' || !host.trim()) {
    throw new Error('Web server host must be a non-empty address.');
  }

  const server = createWebServer(options);
  await new Promise((resolve, reject) => {
    const onError = (error) => {
      server.off('listening', onListening);
      reject(error);
    };
    const onListening = () => {
      server.off('error', onError);
      resolve();
    };
    server.once('error', onError);
    server.once('listening', onListening);
    server.listen(numericPort, host);
  });

  const address = server.address();
  console.info('[web] Listening on ' + host + ':' + address.port + ' (PORT=' + address.port + ').');
  return server;
}
