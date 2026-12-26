import { httpServerHandler } from 'cloudflare:node';
import { createCloudflareWebServer } from '../src/web/server.js';
import { HSoCrackWebStore } from './web-store-do.js';
import { createCloudflareApp } from './runtime.js';

const app = createCloudflareApp({
  createAppServer: (env) => createCloudflareWebServer({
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
