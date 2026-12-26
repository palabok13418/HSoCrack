# HSoCrack on Cloudflare Workers

Cloudflare Workers hosts the complete HSoCrack web application's HTTP routes, Discord OAuth flow, dashboard, and APIs directly. The Worker runs the existing Node HTTP application through Cloudflare's `cloudflare:node` HTTP server adapter; it does **not** forward requests to Render or another web backend.

The Discord music bot remains on the persistent Render service. Render is not the website backend: it runs the bot process and a small `/healthz` endpoint only. Supabase stores web accounts, encrypted account payloads, sessions, and access bans.

## Cloudflare Workers Build settings

Configure the connected Worker in **Cloudflare Dashboard → Workers & Pages → HSoCrack → Settings → Build**:

- **Git repository:** `palabok13418/HSoCrack`
- **Branch:** `main`
- **Root directory:** `cloudflare`
- **Build command:** `npm run build:assets`
- **Deploy command:** `npx wrangler deploy`
- **Build watch paths / path includes**, when available: `cloudflare/**`, `assets/**`, `src/web/**`, and `src/services/**`

Keep the root directory set to `cloudflare`. This installs the isolated Cloudflare dependencies (Wrangler, React, esbuild, VGPU, icon assets, and the post-quantum crypto library), not the Discord bot's FFmpeg and voice stack. The build bundles the supplied React background effects and stages the website's `assets/` tree and SVG icons into `cloudflare/public/`. That generated directory is a deployment artifact and is not committed.

The `cloudflare/wrangler.jsonc` file pins the public Discord OAuth callback to:

```text
https://hsocrack.palabokmagtiis.workers.dev/
```

Keep the trailing slash. Register that exact URL in Discord Developer Portal → HSoCrack application → OAuth2 → Redirects. The login route creates one-time state and PKCE values; do not replace it with a static authorization link.

The Worker compatibility date is `2026-12-25`. Cloudflare's current Node.js compatibility includes the Node HTTP server APIs and `httpServerHandler` integration used by this app. See the official [Node.js HTTP runtime documentation](https://developers.cloudflare.com/workers/runtime-apis/nodejs/http/) and [Node.js compatibility documentation](https://developers.cloudflare.com/workers/runtime-apis/nodejs/).

## Required Worker variables and secrets

Add these under **Workers & Pages → HSoCrack → Settings → Variables and Secrets**. Never commit populated secret values.

| Name | Type | Purpose |
|---|---|---|
| `SUPABASE_URL` | Variable | The dedicated HSoCrack Supabase project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | Secret | Server-only Supabase access for account/session persistence |
| `WEB_POST_QUANTUM_ENCRYPTION_SEED` | Secret | Existing 64-byte seed (128 hex characters) used to decrypt the existing encrypted member store |
| `DISCORD_OAUTH_CLIENT_SECRET` | Secret | Discord OAuth authorization-code exchange |
| `DISCORD_TOKEN` | Secret | Bot-authenticated Discord membership and role checks |
| `DISCORD_GUILD_ID` | Variable | The HSoCrack Discord server ID |
| `WEB_ALLOWED_DISCORD_USER_IDS` | Variable | Existing original enrollment allowlist |
| `WEB_ACCESS_ROLE_ID` | Variable | Optional; defaults to the configured HSoCrack access role |
| `WEB_APPROVED_GREETING_NAMES` | Variable | Optional private JSON mapping of Discord usernames to approved greeting names |
| `WEB_CREDENTIAL_ENCRYPTION_KEY` | Secret | Optional 32-byte Jupiter credential encryption key (64 hex characters or base64) |
| `WEB_OWNER_DISCORD_USERNAME` | Variable | Optional private owner account selector |
| `WEB_OWNER_EMAIL_OVERRIDE` | Secret | Optional private verified owner-email override |

`NODE_ENV` and `WEB_DISCORD_REDIRECT_URI` are already set in `cloudflare/wrangler.jsonc`. The Worker internally trusts the Cloudflare-provided client IP after replacing any client-supplied `X-Forwarded-For` header.

**Do not configure `BACKEND_ORIGIN`, `HSOCRACK_PROXY_SECRET`, or `WEB_CLOUDFLARE_PROXY_SECRET` for this deployment.** They belong to the retired reverse-proxy design and are not required by this direct Worker deployment. The Worker no longer returns the “Render backend origin is not configured” error.

## Supabase

Use the existing dedicated HSoCrack Supabase project (not the Mus-API project). Keep `SUPABASE_SERVICE_ROLE_KEY` and `WEB_POST_QUANTUM_ENCRYPTION_SEED` exclusively in Worker secrets. Do not expose either value to browser JavaScript or add them to `vars`.

The existing web-store migrations and encrypted user/session records remain in Supabase. The Worker connects to the project using the server-side service-role key and the existing post-quantum encryption seed; no new database migration is required for this hosting cutover.

## Render: persistent Discord bot only

Render continues to run one bot instance because the Discord voice connection, FFmpeg, and local bot state require a persistent Node.js process. The Render container now exposes only `/healthz` for service health checks; it no longer serves the member website or handles Discord OAuth.

Keep the existing Render service at one instance and retain its persistent disk for:

- `STATE_FILE=/var/data/state.json`

The Worker does not read that local file. Do not move the Discord bot into Cloudflare Workers, and do not scale the Render bot service horizontally.

The Render service only needs the bot variables documented in [RENDER.md](../deploy/RENDER.md). Store the same Discord bot token and guild ID as Worker secrets/variables where the web app requires them.

## Current runtime boundaries

- **Jupiter browser automation:** Cloudflare Workers does not run the project's persistent Chromium/Lightpanda browser profile. Jupiter credential storage remains encrypted, but automatic grade checks are reported as unavailable until a dedicated browser runtime is connected.
- **Discord Activity playback:** the Activity page and static assets are served by Cloudflare. The current now-playing API still reads the bot's local state file, which is not shared with a Worker. Live playback requires the bot to publish snapshots to durable shared storage before it can work correctly across Worker instances.
- **Per-isolate transient state:** the existing in-memory login throttles, Activity sessions/media tickets, and short-lived caches are isolate-local. They still need a shared Durable Object or database-backed implementation for globally consistent behavior across Worker instances.

These are explicit remaining integration items; they are not reasons to configure a second web backend.

## Verify

After the Worker secrets are configured and the deployment completes:

1. Open `https://hsocrack.palabokmagtiis.workers.dev/`; the HSoCrack login page should be served by the Worker.
2. Open `/healthz`; expect `{"ok":true,"service":"hsocrack-web"}`.
3. Complete Discord OAuth and confirm the callback stays on the Workers.dev hostname.
4. Check the dashboard, same-origin API requests, account session persistence, and logout.
5. Confirm the Render service reports healthy at `/healthz` and the Discord bot remains connected.

Committing this repository change does not edit Cloudflare Dashboard secrets or deploy the Worker automatically. Add the required values in the Worker settings, then deploy from `main`.
