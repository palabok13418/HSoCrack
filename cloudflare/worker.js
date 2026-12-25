const DEFAULT_BACKEND_ORIGIN = 'https://7df9da61.bots.kravn.org';
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

function textResponse(message, status) {
  return new Response(message, {
    status,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

export default {
  async fetch(request, env) {
    const publicUrl = new URL(request.url);

    // Public website assets are served from Cloudflare's static asset store.
    // Missing files fall through to the existing Kravn app during migration,
    // so this change does not break assets that have not been copied yet.
    if (publicUrl.pathname.startsWith('/assets/') || publicUrl.pathname.startsWith('/icons/')) {
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        return textResponse('Method not allowed', 405);
      }
      if (env.ASSETS) {
        const asset = await env.ASSETS.fetch(request);
        if (asset.status !== 404) return asset;
      }
    }

    const proxySecret = String(env.HSOCRACK_PROXY_SECRET || '').trim();
    if (proxySecret.length < 32) {
      return textResponse('The HSoCrack edge proxy secret is missing or too short.', 503);
    }

    const backendOrigin = String(env.BACKEND_ORIGIN || DEFAULT_BACKEND_ORIGIN).trim();
    let backendUrl;
    try {
      backendUrl = new URL(backendOrigin);
    } catch {
      return textResponse('The HSoCrack backend origin is invalid.', 503);
    }
    if (backendUrl.protocol !== 'https:' || backendUrl.hostname !== '7df9da61.bots.kravn.org' ||
        backendUrl.username || backendUrl.password || backendUrl.pathname !== '/' ||
        backendUrl.search || backendUrl.hash) {
      return textResponse('The HSoCrack backend origin must be the approved Kravn HTTPS origin.', 503);
    }

    const method = request.method.toUpperCase();
    const isSafeMethod = SAFE_METHODS.has(method);
    const incomingOrigin = request.headers.get('origin');
    const fetchSite = String(request.headers.get('sec-fetch-site') || '').toLowerCase();

    // Mutating browser requests must originate from this exact Cloudflare host.
    // OAuth callbacks are top-level GET requests protected by PKCE state.
    if (!isSafeMethod) {
      if (incomingOrigin && incomingOrigin !== publicUrl.origin) return textResponse('Forbidden', 403);
      if (!incomingOrigin && fetchSite !== 'same-origin') return textResponse('Forbidden', 403);
    }

    // Set path/query on the already-validated backend URL; never parse a request
    // path as a new absolute or scheme-relative URL, which could change the host.
    const targetUrl = new URL(backendUrl.origin);
    targetUrl.pathname = publicUrl.pathname;
    targetUrl.search = publicUrl.search;
    const headers = new Headers(request.headers);

    // Discard client-supplied values for the private proxy and visitor-IP headers.
    for (const name of [
      'host',
      'x-hsocrack-proxy-secret',
      'x-hsocrack-public-origin',
      'x-hsocrack-client-ip',
    ]) headers.delete(name);

    headers.set('x-hsocrack-proxy-secret', proxySecret);
    headers.set('x-hsocrack-public-origin', publicUrl.origin);
    headers.set('x-forwarded-host', publicUrl.host);
    headers.set('x-forwarded-proto', publicUrl.protocol.slice(0, -1));

    const clientIp = request.headers.get('cf-connecting-ip');
    if (clientIp) headers.set('x-hsocrack-client-ip', clientIp);

    // Rewrite Origin only after validating it against the browser-facing host.
    // The Node origin then sees its own host and retains its strict CSRF check.
    if (!isSafeMethod && incomingOrigin === publicUrl.origin) {
      headers.set('origin', backendUrl.origin);
    }

    const init = {
      method: request.method,
      headers,
      redirect: 'manual',
    };
    if (method !== 'GET' && method !== 'HEAD') {
      init.body = request.body;
      init.duplex = 'half';
    }

    try {
      const upstreamRequest = new Request(targetUrl.toString(), init);
      const upstream = await fetch(upstreamRequest);
      return new Response(upstream.body, {
        status: upstream.status,
        statusText: upstream.statusText,
        headers: upstream.headers,
      });
    } catch {
      return textResponse('HSoCrack backend is temporarily unavailable.', 502);
    }
  },
};
