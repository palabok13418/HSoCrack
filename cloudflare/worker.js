import { httpServerHandler } from 'cloudflare:node';
import { createCloudflareSupabaseWebServer } from './web-server.js';
import { HSoCrackWebStore } from './web-store-do.js';
import { createCloudflareApp } from './runtime.js';

const app = createCloudflareApp({
  createAppServer: (env) => createCloudflareSupabaseWebServer({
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

export { HSoCrackWebStore };

export default app;
