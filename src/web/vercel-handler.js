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
