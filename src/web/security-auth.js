import {
  createHash,
  createHmac,
  randomBytes,
  scrypt as scryptCallback,
  timingSafeEqual,
} from 'node:crypto';
import { promisify } from 'node:util';

const scrypt = promisify(scryptCallback);
const PASSWORD_SCRYPT = Object.freeze({ N: 32768, r: 8, p: 1, keyLength: 64, maxmem: 128 * 1024 * 1024 });
const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const TOTP_PERIOD_SECONDS = 30;

export function normalizeLoginIdentifier(value) {
  const normalized = String(value || '').trim().toLowerCase();
  return normalized.startsWith('@') ? normalized.slice(1) : normalized;
}

export function createPasswordCredential(password) {
  const value = String(password || '');
  if (value.length < 12 || value.length > 128) throw new Error('PASSWORD_POLICY');
  return (async () => {
    const salt = randomBytes(16);
    const derived = await scrypt(value, salt, PASSWORD_SCRYPT.keyLength, {
      N: PASSWORD_SCRYPT.N, r: PASSWORD_SCRYPT.r, p: PASSWORD_SCRYPT.p, maxmem: PASSWORD_SCRYPT.maxmem,
    });
    return {
      algorithm: 'scrypt', N: PASSWORD_SCRYPT.N, r: PASSWORD_SCRYPT.r, p: PASSWORD_SCRYPT.p,
      salt: salt.toString('base64url'), hash: Buffer.from(derived).toString('base64url'), createdAt: Date.now(),
    };
  })();
}

export async function verifyPasswordCredential(password, credential) {
  if (!credential || credential.algorithm !== 'scrypt' || credential.N !== PASSWORD_SCRYPT.N ||
      credential.r !== PASSWORD_SCRYPT.r || credential.p !== PASSWORD_SCRYPT.p) return false;
  const salt = Buffer.from(String(credential.salt || ''), 'base64url');
  const expected = Buffer.from(String(credential.hash || ''), 'base64url');
  if (salt.length !== 16 || expected.length !== PASSWORD_SCRYPT.keyLength) return false;
  const derived = Buffer.from(await scrypt(String(password || ''), salt, expected.length, {
    N: PASSWORD_SCRYPT.N, r: PASSWORD_SCRYPT.r, p: PASSWORD_SCRYPT.p, maxmem: PASSWORD_SCRYPT.maxmem,
  }));
  return derived.length === expected.length && timingSafeEqual(derived, expected);
}

function decodeBase32(input) {
  const normalized = String(input || '').toUpperCase().replace(/=+$/g, '').replace(/[^A-Z2-7]/g, '');
  if (!normalized || normalized.length > 128) return null;
  let bits = 0;
  let value = 0;
  const output = [];
  for (const character of normalized) {
    const index = BASE32.indexOf(character);
    if (index < 0) return null;
    value = (value << 5) | index;
    bits += 5;
    if (bits >= 8) {
      output.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(output);
}

function encodeBase32(bytes) {
  let bits = 0;
  let value = 0;
  let output = '';
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) output += BASE32[(value << (5 - bits)) & 31];
  return output;
}

export function generateTotpSecret() {
  return encodeBase32(randomBytes(20));
}

export function generateTotpCode(secret, timeMs = Date.now()) {
  const step = Math.floor(Number(timeMs) / 1000 / TOTP_PERIOD_SECONDS);
  return totpCodeAtStep(secret, step);
}

function totpCodeAtStep(secret, step) {
  const key = decodeBase32(secret);
  if (!key || !Number.isSafeInteger(step) || step < 0) return '';
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const mac = createHmac('sha1', key).update(counter).digest();
  const offset = mac[mac.length - 1] & 0x0f;
  const binary = ((mac[offset] & 0x7f) << 24) |
    ((mac[offset + 1] & 0xff) << 16) |
    ((mac[offset + 2] & 0xff) << 8) |
    (mac[offset + 3] & 0xff);
  return String(binary % 1_000_000).padStart(6, '0');
}

export function verifyTotpCode(secret, submittedCode, lastAcceptedStep = -1, timeMs = Date.now()) {
  const code = String(submittedCode || '').replace(/\s+/g, '');
  if (!/^\d{6}$/.test(code)) return null;
  const currentStep = Math.floor(timeMs / 1000 / TOTP_PERIOD_SECONDS);
  for (const step of [currentStep - 1, currentStep, currentStep + 1]) {
    if (step <= Number(lastAcceptedStep)) continue;
    const expected = Buffer.from(totpCodeAtStep(secret, step));
    const actual = Buffer.from(code);
    if (expected.length === actual.length && timingSafeEqual(expected, actual)) return step;
  }
  return null;
}

export function makeRecoveryCodes(count = 10) {
  const codes = Array.from({ length: count }, () => {
    const raw = randomBytes(9).toString('hex').toUpperCase();
    return raw.match(/.{1,6}/g).join('-');
  });
  return { codes, hashes: codes.map(hashRecoveryCode) };
}

export function hashRecoveryCode(value) {
  const normalized = String(value || '').replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  if (!/^[A-F0-9]{18}$/.test(normalized)) return '';
  return createHash('sha256').update('hsocrack-recovery-code-v1\0' + normalized).digest('hex');
}

export function consumeRecoveryCode(hashes, value) {
  const target = hashRecoveryCode(value);
  if (!target || !Array.isArray(hashes)) return null;
  const index = hashes.indexOf(target);
  if (index < 0) return null;
  const remaining = [...hashes];
  remaining.splice(index, 1);
  return remaining;
}

export function securitySummary(user) {
  const passkeys = Array.isArray(user?.passkeys) ? user.passkeys : [];
  return {
    passwordEnabled: Boolean(user?.passwordCredential?.hash),
    passkeys: passkeys.slice(0, 5).map((item) => ({
      id: String(item.id || ''),
      name: String(item.name || 'Passkey'),
      createdAt: Number(item.createdAt || 0),
      deviceType: String(item.deviceType || ''),
      backedUp: Boolean(item.backedUp),
    })),
    authenticatorEnabled: Boolean(user?.totp?.enabled),
    recoveryCodesRemaining: Array.isArray(user?.recoveryCodeHashes) ? user.recoveryCodeHashes.length : 0,
    passwordLastChangedAt: Number(user?.passwordCredential?.createdAt || 0) || null,
  };
}
