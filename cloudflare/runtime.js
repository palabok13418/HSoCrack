const SAFE_ASSET_METHODS = new Set(['GET', 'HEAD']);
const DEFAULT_PUBLIC_REDIRECT_URI = 'https://hsocrack.palabokmagtiis.workers.dev';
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

function allowedFrontendOrigin(request, env) {
  const origin = String(request.headers.get('origin') || '').trim();
  if (!origin) return '';
  const allowed = new Set();
  const candidates = [
    ...String(env?.WEB_FRONTEND_ORIGINS || '').split(','),
    String(env?.WEB_FRONTEND_URL || ''),
  ];
  for (const value of candidates) {
    const candidate = value.trim();
    if (!candidate) continue;
    try {
      const parsed = new URL(candidate);
      if (parsed.protocol === 'https:' && !parsed.username && !parsed.password) {
        allowed.add(parsed.origin);
      }
    } catch {}
  }
  return allowed.has(origin) ? origin : '';
}

function addCorsHeaders(response, request, env) {
  const origin = allowedFrontendOrigin(request, env);
  if (!origin) return response;
  const headers = new Headers(response.headers);
  headers.set('Access-Control-Allow-Origin', origin);
  headers.set('Access-Control-Allow-Credentials', 'true');
  headers.set('Access-Control-Allow-Methods', 'GET, HEAD, POST, PUT, DELETE, OPTIONS');
  headers.set('Access-Control-Allow-Headers', 'Accept, Content-Type, Authorization');
  headers.set('Access-Control-Max-Age', '600');
  headers.set('Cross-Origin-Resource-Policy', 'cross-origin');
  const vary = headers.get('Vary') || '';
  if (!vary.split(',').some((value) => value.trim().toLowerCase() === 'origin')) {
    headers.set('Vary', vary ? vary + ', Origin' : 'Origin');
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

function handleWorkerCorsPreflight(request, env) {
  const origin = allowedFrontendOrigin(request, env);
  if (!origin) return textResponse('CORS origin not allowed', 403);
  const method = String(request.headers.get('access-control-request-method') || '').trim().toUpperCase();
  const requestedHeaders = String(request.headers.get('access-control-request-headers') || '')
    .split(',').map((value) => value.trim().toLowerCase()).filter(Boolean);
  const allowedMethods = new Set(['GET', 'HEAD', 'POST', 'PUT', 'DELETE']);
  const allowedHeaders = new Set(['accept', 'content-type', 'authorization']);
  if (!allowedMethods.has(method) || requestedHeaders.some((header) => !allowedHeaders.has(header))) {
    return addCorsHeaders(textResponse('CORS preflight denied', 403), request, env);
  }
  return addCorsHeaders(new Response(null, { status: 204 }), request, env);
}

function safeInitializationError(error) {
  const name = String(error?.name || 'Error').replace(/[^A-Za-z0-9_.-]/g, '').slice(0, 80) || 'Error';
  const code = String(error?.code || '').replace(/[^A-Za-z0-9_.-]/g, '').slice(0, 80);
  const status = Number.isInteger(Number(error?.status)) ? Number(error.status) : undefined;
  let message = String(error?.message || 'Unknown initialization error');

  // Cloudflare logs are useful for debugging, but must never contain bearer
  // tokens, service credentials, or JWT-shaped values from an exception.
  message = message
    .replace(/\b(?:sb_secret_|sb_publishable_)[A-Za-z0-9_-]+\b/g, '[REDACTED]')
    .replace(/\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g, '[REDACTED]')
    .replace(/(Bearer\s+)\S+/gi, '$1[REDACTED]')
    .replace(/((?:service.?role.?key|post.?quantum.?encryption.?seed)\s*[=:]\s*)\S+/gi, '$1[REDACTED]')
    .replace(/[\r\n\t]+/g, ' ')
    .slice(0, 240);

  return {
    name,
    ...(code ? { code } : {}),
    ...(status !== undefined ? { status } : {}),
    message,
  };
}

function activityFrameRequest(url) {
  return url.pathname === '/' &&
    url.searchParams.has('frame_id') &&
    url.searchParams.has('instance_id') &&
    ['desktop', 'mobile'].includes(String(url.searchParams.get('platform') || '').toLowerCase());
}

async function fetchAsset(request, env, pathOverride = null, activityPage = false) {
  if (!env?.ASSETS || typeof env.ASSETS.fetch !== 'function') {
    return textResponse('Cloudflare static assets are not configured for HSoCrack.', 503);
  }
  if (!SAFE_ASSET_METHODS.has(request.method.toUpperCase())) {
    return textResponse('Method not allowed', 405);
  }

  const assetUrl = new URL(pathOverride || new URL(request.url).pathname, request.url);
  const assetRequest = new Request(assetUrl, {
    method: request.method,
    headers: request.headers,
  });
  const asset = await env.ASSETS.fetch(assetRequest);
  if (!activityPage) {
    if (asset.status === 404) return textResponse('Not found', 404);
    return asset;
  }
  if (!asset.ok) return textResponse('The HSoCrack Activity page is not available.', 503);

  const headers = new Headers(asset.headers);
  headers.set('Content-Type', 'text/html; charset=utf-8');
  headers.set('Content-Security-Policy', ACTIVITY_CONTENT_SECURITY_POLICY);
  headers.set('Cross-Origin-Resource-Policy', 'cross-origin');
  headers.set('Cache-Control', 'no-store');
  headers.set('Permissions-Policy', 'autoplay=(self)');
  headers.delete('X-Frame-Options');
  return new Response(request.method === 'HEAD' ? null : asset.body, {
    status: asset.status,
    headers,
  });
}

/**
 * Adapts the existing Node HTTP web server to the Cloudflare Workers Fetch API.
 * The factory is dependency-injected so its request routing can be tested in
 * Node without importing Cloudflare's runtime-only cloudflare:node module.
 */
export function createCloudflareApp({
  createAppServer,
  createHttpServerHandler,
  publicRedirectUri = DEFAULT_PUBLIC_REDIRECT_URI,
  logger = console,
} = {}) {
  if (typeof createAppServer !== 'function') throw new TypeError('createAppServer is required.');
  if (typeof createHttpServerHandler !== 'function') throw new TypeError('createHttpServerHandler is required.');

  let appHandlerPromise = null;

  async function getAppHandler(env) {
    if (!appHandlerPromise) {
      appHandlerPromise = (async () => {
        const appEnv = {
          ...env,
          NODE_ENV: 'production',
          WEB_TRUST_PROXY: 'true',
          WEB_DISCORD_REDIRECT_URI: String(env?.WEB_DISCORD_REDIRECT_URI || publicRedirectUri),
        };
        const server = await createAppServer(appEnv);
        const handler = createHttpServerHandler(server);
        if (!handler || typeof handler.fetch !== 'function') {
          throw new TypeError('Cloudflare Node HTTP adapter did not return a Fetch handler.');
        }
        return handler;
      })().catch((error) => {
        appHandlerPromise = null;
        logger.error?.('[cloudflare] HSoCrack Worker initialization failed.', safeInitializationError(error));
        throw error;
      });
    }
    return appHandlerPromise;
  }

  return {
    async fetch(request, env, ctx) {
      const url = new URL(request.url);
      if (request.method.toUpperCase() === 'OPTIONS') {
        return handleWorkerCorsPreflight(request, env);
      }
      const isActivityPage = (url.pathname === '/activity' || url.pathname === '/activity/') ||
        activityFrameRequest(url);

      if (isActivityPage && SAFE_ASSET_METHODS.has(request.method.toUpperCase())) {
        return addCorsHeaders(await fetchAsset(request, env, '/assets/activity/index.html', true), request, env);
      }

      if (url.pathname.startsWith('/assets/') || url.pathname.startsWith('/icons/')) {
        return addCorsHeaders(await fetchAsset(request, env), request, env);
      }

      // Cloudflare overwrites CF-Connecting-IP at the edge. Never trust a
      // visitor-supplied X-Forwarded-For value; replace it before Node routing.
      const headers = new Headers(request.headers);
      headers.delete('x-forwarded-for');
      headers.delete('x-forwarded-proto');
      headers.delete('x-forwarded-host');
      const clientIp = request.headers.get('cf-connecting-ip');
      if (clientIp) headers.set('x-forwarded-for', clientIp);
      headers.set('x-forwarded-proto', url.protocol.slice(0, -1));
      headers.set('x-forwarded-host', url.host);

      let handler;
      try {
        handler = await getAppHandler(env);
      } catch {
        return addCorsHeaders(textResponse(
          'HSoCrack could not load this page. Please try again shortly.',
          503,
        ), request, env);
      }

      const nodeRequest = new Request(request, { headers });
      try {
        return addCorsHeaders(await handler.fetch(nodeRequest, env, ctx), request, env);
      } catch (error) {
        logger.error?.('[cloudflare] Node HTTP request failed.', safeInitializationError(error));
        return addCorsHeaders(textResponse(
          'HSoCrack could not complete this request. Please try again.',
          503,
        ), request, env);
      }
    },
  };
}
