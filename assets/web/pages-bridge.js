// HSoCrack's static GitHub Pages frontend uses Vercel first and Cloudflare as failover.
(() => {
  const primaryOrigin = '__HSO_API_ORIGIN__'.replace(/\/$/, '');
  const configuredFallbacks = '__HSO_API_FALLBACK_ORIGINS__'
    .split(',')
    .map((value) => value.trim().replace(/\/$/, ''))
    .filter(Boolean);
  const apiOrigins = [...new Set([primaryOrigin, ...configuredFallbacks].filter(Boolean))];
  if (!apiOrigins.length) return;
  const requiredBuildSha = '__HSO_FRONTEND_COMMIT_SHA__';
  const enforceBuildSha = /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/i.test(requiredBuildSha);
  let verifiedOrigins = apiOrigins.slice();

  let activeOrigin = apiOrigins[0];
  window.HSO_API_ORIGINS = apiOrigins.slice();
  window.HSO_API_ORIGIN = activeOrigin;

  const nativeFetch = window.fetch.bind(window);
  const validSessionToken = (value) => /^[A-Za-z0-9_-]{40,64}$/.test(String(value || ''));
  let fallbackSessionToken = '';

  function markActive(origin) {
    activeOrigin = origin;
    window.HSO_API_ORIGIN = origin;
  }


  function retryable(response, method, pathname) {
    const safeMethod = method === 'GET' || method === 'HEAD' || method === 'OPTIONS';
    if (safeMethod) {
      return response.status === 404 || response.status === 408 ||
        response.status === 429 || response.status >= 500 ||
        (method === 'GET' && pathname === '/api/session' && response.status === 401);
    }
    // A missing route is safe to retry. Both logout actions are idempotent
    // against the shared session table, so they can retry after a Vercel
    // platform invocation error. Never replay password, passkey, TOTP, or
    // Money Jar writes after a failure.
    if (response.status === 404) return true;
    const platformError = String(response.headers?.get('x-vercel-error') || '').toUpperCase();
    const idempotentLogout = method === 'POST' &&
      (pathname === '/auth/logout' || pathname === '/auth/logout-all');
    return idempotentLogout &&
      (platformError === 'FUNCTION_INVOCATION_FAILED' ||
       platformError === 'FUNCTION_THROTTLED' ||
       platformError === 'DEPLOYMENT_NOT_FOUND');
  }

  function makeRequest(url, inputRequest, init, method, headers) {
    const credentials = init.credentials === 'omit' ? 'omit' : 'include';
    if (!(inputRequest instanceof Request)) {
      return nativeFetch(url, { ...init, method, headers, credentials });
    }

    const source = inputRequest.clone();
    const body = init.body !== undefined
      ? init.body
      : (method === 'GET' || method === 'HEAD' ? undefined : source.body);
    const requestInit = {
      method,
      headers,
      credentials,
      cache: init.cache || source.cache,
      mode: init.mode || source.mode,
      redirect: init.redirect || source.redirect,
      referrer: init.referrer || source.referrer,
      referrerPolicy: init.referrerPolicy || source.referrerPolicy,
      integrity: init.integrity || source.integrity,
      keepalive: init.keepalive ?? source.keepalive,
      signal: init.signal || source.signal,
    };
    if (body !== undefined && body !== null && method !== 'GET' && method !== 'HEAD') {
      requestInit.body = body;
      if (init.duplex) requestInit.duplex = init.duplex;
    }
    return nativeFetch(new Request(url, requestInit));
  }

  async function backendFetch(input, init = {}) {
    if (window.HSO_API_VERSION_READY && !(await window.HSO_API_VERSION_READY)) {
      throw new Error('No HSoCrack backend matches the frontend build yet.');
    }
    const inputRequest = input instanceof Request ? input : null;
    const rawUrl = inputRequest ? inputRequest.url : String(input);
    let parsed;
    try {
      parsed = new URL(rawUrl, window.location.href);
    } catch {
      return nativeFetch(input, init);
    }

    const configuredOrigin = apiOrigins.find((origin) => {
      try { return new URL(origin).origin === parsed.origin; } catch { return false; }
    });
    const relativeBackendPath = !inputRequest &&
      (rawUrl.startsWith('/api/') || rawUrl === '/api' ||
       rawUrl.startsWith('/auth/') || rawUrl === '/auth' ||
       rawUrl === '/healthz' || rawUrl === '/favicon.svg');
    if (!configuredOrigin && !relativeBackendPath) return nativeFetch(input, init);
    if (!relativeBackendPath && !configuredOrigin) return nativeFetch(input, init);

    const requestPath = parsed.pathname + parsed.search + parsed.hash;
    const method = String(init.method || inputRequest?.method || 'GET').toUpperCase();
    const originOrder = [
      activeOrigin,
      ...verifiedOrigins.filter((origin) => origin !== activeOrigin),
    ];
    let lastNetworkError = null;
    let lastResponse = null;

    for (let index = 0; index < originOrder.length; index += 1) {
      const origin = originOrder[index];
      const headers = new Headers(init.headers || inputRequest?.headers || undefined);
      if (fallbackSessionToken) headers.set('Authorization', 'Bearer ' + fallbackSessionToken);
      const credentials = init.credentials === 'omit' ? 'omit' : 'include';
      let response;
      try {
        response = await makeRequest(origin + requestPath, inputRequest, {
          ...init,
          credentials,
        }, method, headers);
      } catch (error) {
        lastNetworkError = error;
        const canRetry = method === 'GET' || method === 'HEAD' || method === 'OPTIONS';
        if (!canRetry || index === originOrder.length - 1) throw error;
        continue;
      }

      lastResponse = response;
      if (!retryable(response, method, parsed.pathname) || index === originOrder.length - 1) {
        markActive(origin);
        return response;
      }
    }

    if (lastResponse) return lastResponse;
    throw lastNetworkError || new Error('No HSoCrack backend could be reached.');
  }

  // Reject a healthy but stale backend: only serve this frontend from a host
  // that reports the exact commit used to build the Pages artifact.
  window.HSO_API_VERSION_READY = (async () => {
    if (!enforceBuildSha) return true;
    const checks = await Promise.all(apiOrigins.map(async (origin) => {
      try {
        const response = await nativeFetch(origin + '/healthz', {
          headers: { Accept: 'application/json' },
          cache: 'no-store',
          credentials: 'include',
          signal: AbortSignal.timeout(7000),
        });
        if (!response.ok) return null;
        const payload = await response.json();
        return {
          origin,
          buildMatches: payload?.buildSha === requiredBuildSha,
        };
      } catch {
        return null;
      }
    }));
    const availableOrigins = checks.filter(Boolean);
    const currentBuildOrigins = availableOrigins
      .filter((entry) => entry.buildMatches)
      .map((entry) => entry.origin);

    // Prefer exact build matches, but do not strand sign-in on a healthy
    // previous deployment while Vercel/Cloudflare is waiting to publish.
    // The shared API is backward compatible; missing newer routes can still
    // fail over to the other healthy origin.
    verifiedOrigins = currentBuildOrigins.length
      ? currentBuildOrigins
      : availableOrigins.map((entry) => entry.origin);
    window.HSO_API_VERSION_MATCHED = currentBuildOrigins.length > 0;
    if (!verifiedOrigins.length) return false;
    markActive(verifiedOrigins.includes(primaryOrigin) ? primaryOrigin : verifiedOrigins[0]);
    return true;
  })();

  // OAuth returns to Pages with a fragment that is never sent in HTTP requests
  // or Referer headers. Exchange the same session on both backends so either
  // origin can serve this browser without requiring another login.
  try {
    const fragment = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    const handoffToken = fragment.get('hso_session') || '';
    if (validSessionToken(handoffToken)) {
      fallbackSessionToken = handoffToken;
      fragment.delete('hso_session');
      const remainingFragment = fragment.toString();
      window.history.replaceState(
        null,
        document.title,
        window.location.pathname + window.location.search +
          (remainingFragment ? '#' + remainingFragment : ''),
      );

      window.HSO_API_SESSION_READY = window.HSO_API_VERSION_READY.then(async (versionReady) => {
        if (!versionReady) return false;
        await Promise.all(verifiedOrigins.map(async (origin) => {
        const headers = new Headers({
          Accept: 'application/json',
          'Content-Type': 'application/json',
        });
        const activation = await nativeFetch(origin + '/auth/session/activate', {
          method: 'POST',
          headers,
          cache: 'no-store',
          credentials: 'include',
          body: JSON.stringify({ sessionToken: handoffToken }),
        });
        if (!activation.ok) throw new Error('Session activation failed.');

        const check = await nativeFetch(origin + '/api/session', {
          headers: { Accept: 'application/json' },
          cache: 'no-store',
          credentials: 'include',
        });
        if (!check.ok) throw new Error('The backend did not accept the session cookie.');
        markActive(origin);
        return true;
        }));
        markActive(verifiedOrigins.includes(primaryOrigin) ? primaryOrigin : verifiedOrigins[0]);
        fallbackSessionToken = '';
        return true;
      }).catch(() => {
        // Keep the handoff token in memory when one backend is offline. The
        // request bridge sends it only to the configured HSoCrack API origins.
        return false;
      });
    } else {
      window.HSO_API_SESSION_READY = Promise.resolve(true);
    }
  } catch {
    window.HSO_API_SESSION_READY = Promise.resolve(false);
  }

  window.fetch = (input, init = {}) => backendFetch(input, init);
})();
