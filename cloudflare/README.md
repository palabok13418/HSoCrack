# HSoCrack Cloudflare backup backend

Cloudflare Workers is the **independent backup HTTP backend** for the HSoCrack website. GitHub Pages continues to host the frontend. The browser calls Vercel first and automatically fails over to this Worker when Vercel is unavailable or returns a platform/deployment failure. Before sending API requests, it checks each backend's `/healthz` commit SHA and prefers exact matches to the GitHub Pages build. If no exact match is deployed yet, it falls back to any healthy backend instead of disabling sign-in; new routes can retry against the other healthy origin.

- Primary API: `https://hsocrack.vercel.app`
- Backup API: `https://hsocrack.palabokmagtiis.workers.dev`
- Frontend: `https://palabok13418.github.io/HSoCrack/`

## Shared account database

Both backends use the same Supabase project through `src/web/supabase-web-store.js`. The Cloudflare entry point is `cloudflare/web-server.js`; it constructs the same feature-aware store and passes it to the existing `createWebServer` application.

This is intentional: Vercel and Cloudflare must share account records, hashed sessions, password/passkey/TOTP factors, access bans, and Money Jar data. Do not use a separate Durable Object or local JSON file as the active backup account database. The old Durable Object class and migration are retained in the Wrangler configuration for compatibility, but the active Worker request path does not use them.

The Worker has no persistent browser profile, so Jupiter browser-based grade automation is unavailable while requests are being served by Cloudflare. The rest of the shared API uses the same application and Supabase store.

## Commit-matched failover

The Vercel backend reports its source commit through Vercel's `VERCEL_GIT_COMMIT_SHA` system environment variable. In Vercel → Project Settings → Environment Variables, enable **Access to System Environment Variables**; without it, the version check cannot identify the Vercel build and will use Cloudflare instead. The Pages and Cloudflare deploy workflows both stamp the same GitHub event SHA into their builds, so the comparison is deterministic. See [Vercel system environment variables](https://vercel.com/docs/environment-variables/system-environment-variables).

## Automatic deployment

The `Node checks` GitHub Actions workflow runs tests and build checks first. Only after all test shards, the Docker build, and the Cloudflare dry-run succeed does the `Deploy Cloudflare backup` job publish the tested commit to Workers.

Add these two repository secrets in GitHub → Settings → Secrets and variables → Actions:

| Name | Value |
|---|---|
| `CLOUDFLARE_API_TOKEN` | Account API token with **Workers Scripts: Edit** / Workers Editor access for the existing `hsocrack` Worker |
| `CLOUDFLARE_ACCOUNT_ID` | Cloudflare account ID that owns the `hsocrack` Worker |

Cloudflare's current CI documentation requires an API token and account ID for non-interactive Wrangler deployment. Create a scoped account token with the minimum Workers Editor access needed for this existing Worker. See [Cloudflare's GitHub Actions guide](https://developers.cloudflare.com/workers/ci-cd/external-cicd/github-actions/) and [Workers permissions](https://developers.cloudflare.com/workers/authorization/).

When either repository secret is absent, the deployment job reports a notice and skips deployment; it does not pretend the backup has been published.

The deployment runs from the `cloudflare/` directory using:

- Build command: `npm run build:assets`
- Validation: `npm run check`
- Deploy command: `npx wrangler deploy --var "HSO_BACKEND_BUILD_SHA:${GITHUB_SHA}"`

Do not also enable a separate Workers Builds Git deployment for the same Worker, or each commit may create two competing deployments. GitHub Actions is the deployment path used by this repository.

## Cloudflare Worker variables and secrets

The committed `cloudflare/wrangler.jsonc` already supplies the public frontend settings:

| Name | Type | Purpose |
|---|---|---|
| `WEB_DISCORD_REDIRECT_URI` | Variable | `https://hsocrack.palabokmagtiis.workers.dev` |
| `WEB_FRONTEND_URL` | Variable | `https://palabok13418.github.io/HSoCrack/` |
| `WEB_FRONTEND_ORIGINS` | Variable | `https://palabok13418.github.io` |
| `WEB_ALLOWED_DISCORD_USERNAMES` | Variable | Existing four-member bootstrap allowlist |

Set the following in Cloudflare Dashboard → Workers & Pages → `hsocrack` → Settings → Variables and Secrets. Use the **same values as the Vercel production backend**; do not copy values into source control.

| Name | Type | Required for |
|---|---|---|
| `SUPABASE_URL` | Variable | Shared account database |
| `SUPABASE_SECRET_KEY` **or** `SUPABASE_SERVICE_ROLE_KEY` | Secret | Server-only access to the shared Supabase tables and RPCs |
| `WEB_POST_QUANTUM_ENCRYPTION_SEED` | Secret | Decrypting/encrypting the same account payloads as Vercel |
| `DISCORD_OAUTH_CLIENT_SECRET` | Secret | Discord OAuth code exchange |
| `DISCORD_TOKEN` | Secret | Guild membership and role verification |
| `DISCORD_GUILD_ID` | Variable | HSoCrack Discord server |
| `WEB_CREDENTIAL_ENCRYPTION_KEY` | Secret | Optional encrypted Jupiter credential storage |
| `MINECRAFT_SYNC_TOKEN` | Secret | Optional Minecraft account-link sync endpoint |
| `MINECRAFT_AGENT_TOKEN` | Secret | Optional Minecraft whitelist agent manifest endpoint |
| `WEB_OWNER_EMAIL_OVERRIDE` | Secret | Optional private owner email override |

Keep `WEB_POST_QUANTUM_ENCRYPTION_SEED` exactly the same on both backends. Rotating it without a data re-encryption migration would make existing encrypted account payloads unreadable. Never use a Supabase publishable/anon key for server-side account storage.

The existing `WEB_ACCESS_ROLE_ID`, `WEB_ALLOWED_DISCORD_USER_IDS`, approved greeting mappings, and other optional HSoCrack settings should also match Vercel whenever they are configured there. The Worker configuration keeps the existing default role and original four-name allowlist.

## Discord OAuth redirect URIs

In Discord Developer Portal → HSoCrack application → OAuth2 → Redirects, keep both HTTPS callback origins registered:

```text
https://hsocrack.vercel.app
https://hsocrack.palabokmagtiis.workers.dev
```

Vercel starts OAuth with its own registered callback. When failover is active, the login button probes the current backend and starts OAuth at the Worker, which uses the Worker callback. Both return to the GitHub Pages frontend with a short-lived-in-the-browser session handoff fragment; the frontend exchanges that token with both API origins so either one can recognize the session.

## Failover behavior and safety

- Safe reads (`GET`, `HEAD`, `OPTIONS`) retry the other backend after a network failure, 404, 408, 429, or 5xx response.
- A session lookup also checks the other backend after a 401, because that browser may have a partitioned session cookie on the other origin.
- Password, passkey, TOTP, and Money Jar writes are **not** replayed after ambiguous network or application errors. A missing route can retry; the idempotent logout endpoint can also retry after an explicit Vercel function/platform failure.
- OAuth session activation is attempted on both origins. The handoff token stays in page memory if one origin cannot be activated; it is never written to localStorage.
- When a backend responds successfully, the frontend remembers it as the active origin for subsequent API calls.

This is browser-side failover, not a global traffic manager. GitHub Pages must be able to load, the Worker must have completed deployment, and its secrets must be configured. Users with older sessions that were never activated on Cloudflare may need to sign in once while using the backup; new logins activate their session on both hosts.

## Verify the backup

After the GitHub Actions deployment reports success:

1. Open `https://hsocrack.palabokmagtiis.workers.dev/healthz`; it should return HTTP 200.
2. Open `https://hsocrack.palabokmagtiis.workers.dev/api/session` without cookies; it should return HTTP 401, not a Worker initialization error.
3. From the GitHub Pages site, sign in with Discord while Vercel is healthy, then confirm the session works on both backends.
4. Temporarily make the primary unavailable in a controlled test and confirm the Pages frontend reaches the Worker; restore Vercel immediately afterward.
5. Confirm passkeys/password/TOTP, logout, access bans, and Money Jar against the shared Supabase database before relying on the backup for production traffic.

The GitHub workflow's Cloudflare dry-run validates the bundle but does not prove the live Worker is working. Only a successful deployment followed by the live HTTP checks above confirms that the fallback is ready.

## Discord music bot boundary

The existing persistent Discord music bot remains on its current Node/Docker host. This Worker is only the website/OAuth/API backup; it does not replace the bot's UDP voice transport, FFmpeg, Opus, or persistent runtime.
