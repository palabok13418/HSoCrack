// HSoCrack's static GitHub Pages frontend calls the private Node.js API on Vercel.
(() => {
  const apiOrigin = '__HSO_API_ORIGIN__'.replace(/\/$/, '');
  if (!apiOrigin) return;
  window.HSO_API_ORIGIN = apiOrigin;

  const nativeFetch = window.fetch.bind(window);
  const validSessionToken = (value) => /^[A-Za-z0-9_-]{40,64}$/.test(String(value || ''));
  let fallbackSessionToken = '';

  // OAuth returns to Pages with a fragment, which is not sent to the server or
  // included in Referer headers. Remove it from the address bar immediately,
  // then exchange it for a partitioned HttpOnly cookie scoped to this top site.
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
      window.HSO_API_SESSION_READY = nativeFetch(apiOrigin + '/auth/session/activate', {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        cache: 'no-store',
        credentials: 'include',
        body: JSON.stringify({ sessionToken: handoffToken }),
      }).then(async (response) => {
        if (!response.ok) throw new Error('Session activation failed.');
        // Confirm that the browser actually accepted the partitioned cookie.
        // If it did not, keep the token only in this page's memory as a fallback.
        const cookieCheck = await nativeFetch(apiOrigin + '/api/session', {
          headers: { Accept: 'application/json' },
          cache: 'no-store',
          credentials: 'include',
        });
        if (cookieCheck.ok) fallbackSessionToken = '';
        return cookieCheck.ok;
      }).catch(() => false);
    } else {
      window.HSO_API_SESSION_READY = Promise.resolve(true);
    }
  } catch {
    window.HSO_API_SESSION_READY = Promise.resolve(false);
  }

  window.fetch = (input, init = {}) => {
    let backendRequest = false;
    if (typeof input === 'string' && input.startsWith('/api/')) {
      input = apiOrigin + input;
      backendRequest = true;
    } else {
      try {
        const requestUrl = input instanceof Request ? input.url : String(input);
        backendRequest = new URL(requestUrl, window.location.href).origin === new URL(apiOrigin).origin;
      } catch {
        backendRequest = false;
      }
    }

    if (backendRequest && fallbackSessionToken) {
      const originalHeaders = input instanceof Request ? input.headers : undefined;
      const headers = new Headers(init.headers || originalHeaders || undefined);
      headers.set('Authorization', 'Bearer ' + fallbackSessionToken);
      init = { ...init, headers };
    }

    // Only send cross-site credentials to HSoCrack's own backend. External
    // CDNs must retain the browser's default credentials mode, or wildcard
    // CORS responses (such as the SF Symbols assets) are rejected.
    if (backendRequest) {
      const credentials = init.credentials === 'omit' ? 'omit' : 'include';
      return nativeFetch(input, { ...init, credentials });
    }
    return nativeFetch(input, init);
  };
})();
