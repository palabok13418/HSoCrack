import { createCloudflareWebStore, createWebServer } from './server.js';
import { SupabaseWebStore } from './supabase-web-store.js';

function normalizeFunctionUrl(value) {
  const raw = String(value || '/');
  const queryAt = raw.indexOf('?');
  let pathname = queryAt < 0 ? raw : raw.slice(0, queryAt);
  const search = queryAt < 0 ? '' : raw.slice(queryAt);
  if (!pathname.startsWith('/')) pathname = '/' + pathname;
  if (pathname === '/api' || pathname === '/api/index') pathname = '/';
  else if (pathname.startsWith('/api/')) pathname = pathname.slice(4);
  return pathname + search;
}

function allowedFrontendOrigin(originValue, env) {
  const origin = String(originValue || '').trim();
  if (!origin) return '';
  const allowed = new Set();

  for (const value of String(env.WEB_FRONTEND_ORIGINS || '').split(',')) {
    const candidate = value.trim();
    try {
      const parsed = new URL(candidate);
      if (parsed.protocol === 'https:' && parsed.origin === candidate &&
          !parsed.username && !parsed.password) allowed.add(parsed.origin);
    } catch {}
  }

  const frontendUrl = String(env.WEB_FRONTEND_URL || '').trim();
  if (frontendUrl) {
    try {
      const parsed = new URL(frontendUrl);
      if (parsed.protocol === 'https:' && !parsed.username && !parsed.password) {
        allowed.add(parsed.origin);
      }
    } catch {}
  }

  return allowed.has(origin) ? origin : '';
}

function handleVercelCorsPreflight(request, response, env) {
  if (String(request.method || '').toUpperCase() !== 'OPTIONS') return false;

  const origin = allowedFrontendOrigin(request.headers?.origin, env);
  const requestedMethod = String(request.headers?.['access-control-request-method'] || '')
    .trim().toUpperCase();
  const requestedHeaders = String(request.headers?.['access-control-request-headers'] || '')
    .split(',').map((value) => value.trim().toLowerCase()).filter(Boolean);
  const allowedMethods = new Set(['GET', 'HEAD', 'POST', 'PUT', 'DELETE']);
  const allowedHeaders = new Set(['accept', 'content-type', 'authorization']);
  const headersAllowed = requestedHeaders.every((header) => allowedHeaders.has(header));

  if (!origin || !allowedMethods.has(requestedMethod) || !headersAllowed) {
    response.writeHead(403, {
      'Cache-Control': 'no-store',
      'Vary': 'Origin',
    });
    response.end();
    return true;
  }

  response.writeHead(204, {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Credentials': 'true',
    'Access-Control-Allow-Methods': 'GET, HEAD, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Accept, Content-Type, Authorization',
    'Access-Control-Max-Age': '600',
    'Cross-Origin-Resource-Policy': 'cross-origin',
    'Vary': 'Origin',
    'Cache-Control': 'no-store',
  });
  response.end();
  return true;
}

function safeErrorDetails(error) {
  const name = String(error?.name || 'Error').replace(/[^A-Za-z0-9_.-]/g, '').slice(0, 80) || 'Error';
  const code = String(error?.code || '').replace(/[^A-Za-z0-9_.-]/g, '').slice(0, 80);
  const status = Number.isInteger(Number(error?.status)) ? Number(error.status) : undefined;
  return { name, ...(code ? { code } : {}), ...(status !== undefined ? { status } : {}) };
}

function dispatch(server, request, response) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      response.off?.('finish', finish);
      response.off?.('close', finish);
      response.off?.('error', fail);
      resolve();
    };
    const fail = (error) => {
      if (settled) return;
      settled = true;
      response.off?.('finish', finish);
      response.off?.('close', finish);
      response.off?.('error', fail);
      reject(error);
    };
    response.once('finish', finish);
    response.once('close', finish);
    response.once('error', fail);
    try {
      server.emit('request', request, response);
    } catch (error) {
      fail(error);
    }
  });
}

export function createVercelHandler({
  env = process.env,
  createStore = (runtimeEnv) => SupabaseWebStore.create({
    url: runtimeEnv.SUPABASE_URL,
    secretKey: runtimeEnv.SUPABASE_SECRET_KEY,
    serviceRoleKey: runtimeEnv.SUPABASE_SERVICE_ROLE_KEY,
    postQuantumSeed: runtimeEnv.WEB_POST_QUANTUM_ENCRYPTION_SEED,
  }),
  createAppServer = createWebServer,
  logger = console,
} = {}) {
  let serverPromise = null;

  async function getServer() {
    if (!serverPromise) {
      serverPromise = (async () => {
        const runtimeEnv = { ...env, NODE_ENV: 'production', WEB_TRUST_PROXY: 'true' };
        let store;
        let appEnv = runtimeEnv;
        try {
          store = await createStore(runtimeEnv);
        } catch (error) {
          // Keep the public page available during initial setup or a temporary
          // Supabase outage. Disable OAuth until durable account storage is back;
          // the fallback adapter permits safe reads and fails closed on writes.
          logger.error?.('[vercel] Supabase account storage is unavailable; serving the public site in read-only mode.', safeErrorDetails(error));
          store = createCloudflareWebStore(null, { logger });
          appEnv = {
            ...runtimeEnv,
            DISCORD_OAUTH_CLIENT_SECRET: '',
            DISCORD_TOKEN: '',
            DISCORD_GUILD_ID: '',
            WEB_AUTH_UNAVAILABLE_MESSAGE: 'Member sign-in is temporarily unavailable because the account database is not accepting requests. The public site can still be viewed, but accounts and sessions cannot be saved yet.',
          };
        }
        return createAppServer({ env: appEnv, store, logger });
      })().catch((error) => {
        serverPromise = null;
        throw error;
      });
    }
    return serverPromise;
  }

  return async function vercelHandler(request, response) {
    request.url = normalizeFunctionUrl(request.url);
    if (handleVercelCorsPreflight(request, response, env)) return;
    try {
      const server = await getServer();
      await dispatch(server, request, response);
    } catch (error) {
      logger.error?.('[vercel] HSoCrack web initialization/request failed.', safeErrorDetails(error));
      if (response.writableEnded || response.destroyed) return;
      if (!response.headersSent) {
        response.writeHead(503, {
          'Content-Type': 'text/plain; charset=utf-8',
          'Cache-Control': 'no-store',
          'Retry-After': '10',
          'X-Content-Type-Options': 'nosniff',
        });
      }
      response.end('HSoCrack could not load this page. Please try again shortly.');
    }
  };
}
