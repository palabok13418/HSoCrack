import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import { createJupiterBrowserAdapter } from '../src/web/jupiter-browser.js';

const MAX_BODY_BYTES = 8 * 1024;
const MAX_CLOCK_SKEW_SECONDS = 60;
const NONCE_TTL_SECONDS = 120;
const VALID_STATUSES = new Set([
  'site_redirect_not_allowed',
  'verification_required',
  'login_failed',
  'no_courses_found',
  'no_grades_found',
]);
const LETTER_PATTERN = /^(?:A\+?|A-|B\+?|B-|C\+?|C-|D\+?|D-|F)$/;

function sendJson(response, status, payload) {
  const bytes = Buffer.from(JSON.stringify(payload), 'utf8');
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': bytes.length,
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
  });
  response.end(bytes);
}

function readBody(request) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    let oversized = false;
    request.on('data', (chunk) => {
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        oversized = true;
        chunks.length = 0;
        return;
      }
      if (!oversized) chunks.push(chunk);
    });
    request.on('end', () => {
      if (oversized) reject(new Error('BODY_TOO_LARGE'));
      else resolve(Buffer.concat(chunks).toString('utf8'));
    });
    request.on('error', reject);
  });
}

function validCredentials(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const username = String(value.username || '');
  const password = String(value.password || '');
  const school = String(value.school || '');
  const city = String(value.city || '');
  const state = String(value.state || '');
  return Boolean(username && password) &&
    username.length <= 128 && password.length <= 512 &&
    school.length <= 128 && city.length <= 80 && state.length <= 20;
}

function verifyAuthorization(header, secret, body, nowMs, nonces) {
  const match = /^HSOCRACK-HMAC (\d{10}):([A-Za-z0-9_-]{32,64}):([a-f0-9]{64})$/i.exec(String(header || ''));
  if (!match) return false;
  const [, timestamp, nonce, signature] = match;
  const timestampNumber = Number(timestamp);
  const nowSeconds = Math.floor(nowMs / 1000);
  if (!Number.isSafeInteger(timestampNumber) ||
      Math.abs(nowSeconds - timestampNumber) > MAX_CLOCK_SKEW_SECONDS) return false;

  for (const [knownNonce, expiresAt] of nonces) {
    if (expiresAt <= nowSeconds) nonces.delete(knownNonce);
  }
  if (nonces.has(nonce)) return false;

  const digest = createHash('sha256').update(body, 'utf8').digest('hex');
  const canonical = [timestamp, nonce, 'POST', '/v1/check', digest].join('\n');
  const expected = createHmac('sha256', secret).update(canonical, 'utf8').digest();
  const supplied = Buffer.from(signature, 'hex');
  if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) return false;
  nonces.set(nonce, timestampNumber + NONCE_TTL_SECONDS);
  return true;
}

function sanitizeResult(result) {
  const status = String(result?.status || '');
  if (status !== 'success') {
    return { ok: false, status: VALID_STATUSES.has(status) ? status : 'browser_error' };
  }
  const grades = Array.isArray(result.grades) ? result.grades.slice(0, 4).map((entry) => {
    const className = String(entry?.className || '').trim().replace(/\s+/g, ' ').slice(0, 80);
    const percentage = String(entry?.percentage ?? '').replace(/%/g, '').trim();
    const letter = String(entry?.letter || '').trim().toUpperCase();
    const number = Number(percentage);
    if (!className || !Number.isFinite(number) || number < 0 || number > 100 ||
        (letter && !LETTER_PATTERN.test(letter))) return null;
    return { className, percentage: number + '%', letter };
  }).filter(Boolean) : [];
  return grades.length ? { ok: true, status: 'success', grades } : { ok: false, status: 'no_grades_found' };
}

export function createJupiterBrowserHttpServer({
  env = process.env,
  adapter = createJupiterBrowserAdapter(),
  logger = console,
  clock = () => Date.now(),
} = {}) {
  const secret = String(env.JUPITER_BROWSER_SERVICE_SECRET || '');
  if (Buffer.byteLength(secret, 'utf8') < 32) {
    throw new Error('JUPITER_BROWSER_SERVICE_SECRET must contain at least 32 bytes.');
  }
  if (typeof adapter !== 'function') throw new Error('Jupiter browser adapter is unavailable.');

  const nonces = new Map();
  let activeJob = false;

  return createServer((request, response) => {
    void (async () => {
      const pathname = String(request.url || '').split('?', 1)[0];
      if (request.method === 'GET' && pathname === '/healthz') {
        sendJson(response, 200, { ok: true });
        return;
      }
      if (pathname !== '/v1/check') {
        sendJson(response, 404, { ok: false, error: 'NOT_FOUND' });
        return;
      }
      if (request.method !== 'POST') {
        sendJson(response, 405, { ok: false, error: 'METHOD_NOT_ALLOWED' });
        return;
      }
      if (!/^application\/json(?:\s*;|$)/i.test(String(request.headers['content-type'] || ''))) {
        sendJson(response, 415, { ok: false, error: 'JSON_REQUIRED' });
        return;
      }

      let body;
      try { body = await readBody(request); } catch (error) {
        sendJson(response, error?.message === 'BODY_TOO_LARGE' ? 413 : 400, {
          ok: false,
          error: error?.message === 'BODY_TOO_LARGE' ? 'REQUEST_TOO_LARGE' : 'INVALID_REQUEST',
        });
        return;
      }
      if (!verifyAuthorization(request.headers.authorization, secret, body, clock(), nonces)) {
        sendJson(response, 401, { ok: false, error: 'UNAUTHORIZED' });
        return;
      }

      let payload;
      try { payload = JSON.parse(body); } catch {
        sendJson(response, 400, { ok: false, error: 'INVALID_REQUEST' });
        return;
      }
      if (!validCredentials(payload?.credentials)) {
        sendJson(response, 400, { ok: false, error: 'INVALID_CREDENTIALS' });
        return;
      }
      if (activeJob) {
        sendJson(response, 409, { ok: false, status: 'busy' });
        return;
      }

      activeJob = true;
      const credentials = {
        username: String(payload.credentials.username),
        password: String(payload.credentials.password),
        school: String(payload.credentials.school || ''),
        city: String(payload.credentials.city || ''),
        state: String(payload.credentials.state || ''),
      };
      const controller = new AbortController();
      const abortIfDisconnected = () => {
        if (!response.writableEnded) controller.abort(new Error('JUPITER_JOB_ABORTED'));
      };
      response.once('close', abortIfDisconnected);
      try {
        const result = await adapter({ credentials, signal: controller.signal });
        const sanitized = sanitizeResult(result);
        sendJson(response, sanitized.ok ? 200 : 422, sanitized);
      } catch {
        if (!response.writableEnded) {
          sendJson(response, 503, { ok: false, status: 'browser_error' });
        }
      } finally {
        response.off('close', abortIfDisconnected);
        credentials.username = '';
        credentials.password = '';
        credentials.school = '';
        credentials.city = '';
        credentials.state = '';
        payload.credentials.username = '';
        payload.credentials.password = '';
        payload.credentials.school = '';
        payload.credentials.city = '';
        payload.credentials.state = '';
        body = '';
        activeJob = false;
      }
    })().catch(() => {
      if (!response.headersSent && !response.writableEnded) {
        sendJson(response, 500, { ok: false, error: 'INTERNAL_SERVER_ERROR' });
      } else if (!response.writableEnded) {
        response.destroy();
      }
      // Do not write request data, credentials, browser errors, or provider HTML to logs.
      logger.error?.('[jupiter-browser] Request handler failed.');
    });
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const server = createJupiterBrowserHttpServer();
  const port = Number(process.env.PORT || 10000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PORT is invalid.');
  server.listen(port, '0.0.0.0', () => {
    console.info('[jupiter-browser] Private browser service listening on port ' + port + '.');
  });
  const shutdown = () => server.close(() => process.exit(0));
  process.once('SIGTERM', shutdown);
  process.once('SIGINT', shutdown);
}
