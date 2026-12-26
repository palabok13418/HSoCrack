import { httpServerHandler } from 'cloudflare:node';
import { createSupabaseWebServer } from '../src/web/server.js';
import { createCloudflareApp } from './runtime.js';

const app = createCloudflareApp({
  createAppServer: (env) => createSupabaseWebServer({
    env,
    fetchImpl: fetch,
    // Standard Workers do not provide a shared Chromium process or persistent
    // browser profile. The dashboard remains available; grade automation is
    // clearly reported as unavailable by JupiterAutomationService.
    jupiterBrowserAdapter: null,
    logger: console,
  }),
  createHttpServerHandler: httpServerHandler,
});

export default app;
