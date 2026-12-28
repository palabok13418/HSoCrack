import { createWebServer } from '../src/web/server.js';
import { SupabaseWebStore } from '../src/web/supabase-web-store.js';

/**
 * Cloudflare backup uses the same Supabase project as Vercel. Keeping both
 * runtimes on one durable store means sessions, account data, security
 * factors, access bans, and Money Jar records remain consistent during failover.
 */
export async function createCloudflareSupabaseWebStore(env = {}, fetchImpl = fetch) {
  return SupabaseWebStore.create({
    url: env.SUPABASE_URL,
    secretKey: env.SUPABASE_SECRET_KEY,
    serviceRoleKey: env.SUPABASE_SERVICE_ROLE_KEY,
    postQuantumSeed: env.WEB_POST_QUANTUM_ENCRYPTION_SEED,
    fetchImpl,
  });
}

export async function createCloudflareSupabaseWebServer({
  env = {},
  fetchImpl = fetch,
  logger = console,
  jupiterBrowserAdapter = null,
} = {}) {
  const store = await createCloudflareSupabaseWebStore(env, fetchImpl);
  return createWebServer({
    env,
    store,
    fetchImpl,
    logger,
    jupiterBrowserAdapter,
  });
}
