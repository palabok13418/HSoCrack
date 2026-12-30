import { createHash, createHmac, randomBytes } from 'node:crypto';

const ALLOWED_STATUSES = new Set([
  'success',
  'site_redirect_not_allowed',
  'verification_required',
  'login_failed',
  'no_courses_found',
  'no_grades_found',
  'browser_error',
  'busy',
]);

function endpointUrl(value) {
  try {
    const url = new URL(String(value || '').trim());
    const localHttp = url.protocol === 'http:' &&
      (url.hostname === 'localhost' || url.hostname === '127.0.0.1' || url.hostname === '[::1]');
    if ((url.protocol !== 'https:' && !localHttp) ||
        url.username || url.password || url.search || url.hash ||
        (url.pathname !== '/' && url.pathname !== '')) return null;
    return new URL('/v1/check', url);
  } catch {
    return null;
  }
}

function makeSignature(secret, timestamp, nonce, body) {
  const bodyDigest = createHash('sha256').update(body, 'utf8').digest('hex');
  const canonical = [timestamp, nonce, 'POST', '/v1/check', bodyDigest].join('\n');
  return createHmac('sha256', secret).update(canonical, 'utf8').digest('hex');
}

function safeGrades(value) {
  if (!Array.isArray(value)) return [];
  return value.slice(0, 4).map((entry) => {
    const className = String(entry?.className || '').trim().replace(/\s+/g, ' ').slice(0, 80);
    const percentage = String(entry?.percentage ?? '').trim();
    const letter = String(entry?.letter || '').trim().toUpperCase();
    if (!className || !/^(?:100(?:\.\d{1,2})?|\d{1,2}(?:\.\d{1,2})?)%?$/.test(percentage) ||
        (letter && !/^(?:A\+?|A-|B\+?|B-|C\+?|C-|D\+?|D-|F)$/.test(letter))) return null;
    return { className, percentage: percentage.endsWith('%') ? percentage : percentage + '%', letter };
  }).filter(Boolean);
}

/**
 * Calls the separately deployed Chromium service. Credentials only travel over
 * HTTPS in a short-lived, HMAC-authenticated server-to-server request.
 */
export function createRemoteJupiterBrowserAdapter({
  endpoint,
  secret,
  fetchImpl = fetch,
  timeoutMs = 85_000,
  clock = () => Date.now(),
  nonceFactory = () => randomBytes(24).toString('base64url'),
} = {}) {
  const target = endpointUrl(endpoint);
  const key = String(secret || '');
  if (!target || Buffer.byteLength(key, 'utf8') < 32 || typeof fetchImpl !== 'function') return null;

  return async ({ credentials, signal } = {}) => {
    if (signal?.aborted) throw new Error('JUPITER_JOB_ABORTED');
    const cleanCredentials = {
      username: String(credentials?.username || ''),
      password: String(credentials?.password || ''),
      school: String(credentials?.school || ''),
      city: String(credentials?.city || ''),
      state: String(credentials?.state || ''),
    };
    if (!cleanCredentials.username || !cleanCredentials.password ||
        cleanCredentials.username.length > 128 || cleanCredentials.password.length > 512 ||
        cleanCredentials.school.length > 128 || cleanCredentials.city.length > 80 ||
        cleanCredentials.state.length > 20) {
      throw new Error('JUPITER_CREDENTIALS_INVALID');
    }

    let body = JSON.stringify({ credentials: cleanCredentials });
    cleanCredentials.password = '';
    cleanCredentials.username = '';
    cleanCredentials.school = '';
    cleanCredentials.city = '';
    cleanCredentials.state = '';

    const timestamp = String(Math.floor(clock() / 1000));
    const nonce = String(nonceFactory());
    if (!/^[A-Za-z0-9_-]{32,64}$/.test(nonce)) {
      body = '';
      throw new Error('JUPITER_BROWSER_SERVICE_UNAVAILABLE');
    }
    const signature = makeSignature(key, timestamp, nonce, body);
    const abortSignal = signal
      ? AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)])
      : AbortSignal.timeout(timeoutMs);

    try {
      const response = await fetchImpl(target, {
        method: 'POST',
        redirect: 'error',
        cache: 'no-store',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          Authorization: 'HSOCRACK-HMAC ' + timestamp + ':' + nonce + ':' + signature,
        },
        body,
        signal: abortSignal,
      });
      const responseText = await response.text();
      if (responseText.length > 16_384) throw new Error('JUPITER_BROWSER_SERVICE_INVALID_RESPONSE');
      let payload;
      try { payload = JSON.parse(responseText); } catch {
        throw new Error('JUPITER_BROWSER_SERVICE_INVALID_RESPONSE');
      }
      if (!response.ok) {
        if (payload?.status === 'busy') return { status: 'busy' };
        if (payload?.status && ALLOWED_STATUSES.has(payload.status)) return { status: payload.status };
        throw new Error('JUPITER_BROWSER_SERVICE_UNAVAILABLE');
      }
      if (payload?.status !== 'success') {
        return { status: ALLOWED_STATUSES.has(payload?.status) ? payload.status : 'browser_error' };
      }
      const grades = safeGrades(payload.grades);
      return grades.length
        ? { status: 'success', grades }
        : { status: 'no_grades_found' };
    } catch (error) {
      if (signal?.aborted) throw new Error('JUPITER_JOB_ABORTED');
      if (abortSignal.aborted) throw new Error('JUPITER_JOB_TIMEOUT');
      if (error?.message === 'JUPITER_JOB_TIMEOUT' || error?.message === 'JUPITER_JOB_ABORTED') throw error;
      throw new Error('JUPITER_BROWSER_RUNTIME_UNAVAILABLE');
    } finally {
      body = '';
    }
  };
}
