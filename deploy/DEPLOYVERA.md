# HSoCrack on DeployVera

HSoCrack uses the repository-root `Dockerfile` on DeployVera. The image is intentionally shared with Render and Belmo: Node.js 24, system FFmpeg with DASH support, full headless Chromium + Puppeteer for on-demand Jupiter checks, and one combined web-and-bot process.

## Service setup

Create one Docker application from:

- Repository: `palabok13418/HSoCrack`
- Branch: `main`
- Build method: repository-root `Dockerfile`
- Application port: `10000`
- Public access: enabled, because this service handles the member website, OAuth callback and API routes
- Start command: use the image default, `npm start`
- Runtime: one active instance only

The app binds to `0.0.0.0` and reads the injected `PORT`. The Docker image exposes port `10000`; keep the platform's application port set to the same number. Do not deploy a second bot-only app from this repository: the web activity reads the bot's local state file, so separate containers would not share live playback state.

DeployVera accepts a repository Dockerfile and uses the selected listening port; its own quick-start documentation also requires binding to `0.0.0.0`. See [DeployVera's first-deployment guide](https://deployvera.com/docs/en/quickstart).

## Resource selection

Do not use the 512 MB Container Free tier for this workload as a production target. It is listed with 0.5 vCPU, 512 MB RAM and 2 GB NVMe. The Docker image includes Chromium, and an authenticated Jupiter check launches a full headless browser while the Node bot and web server remain active.

The Studio tier is the more appropriate starting point for testing: 2 vCPU, 2 GB RAM and 10 GB NVMe. Confirm the current quota and price in the live panel before choosing; shared plan resources and application-slot limits apply. See [DeployVera's live Docker plans](https://deployvera.com/docker).

DeployVera's containers do not automatically sleep when idle. A writable container layer is not persistent, however, so always-on does not mean durable files. See [DeployVera's storage and redeployment guide](https://deployvera.com/docs/en/persistence).

## Persistent HSoCrack state — required before production

The bot and dashboard currently store important state in files:

- `STATE_FILE`: bot queue, playback history, settings and party state.
- `WEB_APP_DATA_FILE`: encrypted member accounts, sessions and security data.

The Render Blueprint uses `/var/data/state.json` and `/var/data/webapp.json`, but do not assume that mount path exists on DeployVera. Configure a persistent volume in the DeployVera panel if your service exposes one, copy the existing files into the exact mounted path, and set both environment variables to that path. Verify the files survive a redeploy before switching live traffic.

DeployVera documentation distinguishes a persistent volume/database from the writable container layer. If the panel does not offer a suitable persistent volume for this application, do **not** run the file-backed production app there yet. A managed PostgreSQL option exists, but this repository does not currently migrate these JSON stores to PostgreSQL automatically. Do not point `STATE_FILE` at a database URL or assume setting `DATABASE_URL` migrates data.

Before moving existing members, preserve the exact current values of `WEB_CREDENTIAL_ENCRYPTION_KEY` and `WEB_POST_QUANTUM_ENCRYPTION_SEED`. Back up both JSON state files. Do not generate replacement keys or delete the previous host's data until the new copy has been verified.

## Environment variables

Add these in DeployVera's private application Environment settings; never commit populated values:

| Variable | Value or purpose |
|---|---|
| `NODE_ENV` | `production` |
| `PORT` | `10000` (if the platform does not inject it automatically) |
| `FFMPEG_PATH` | `/usr/bin/ffmpeg` |
| `PUPPETEER_EXECUTABLE_PATH` | `/usr/bin/chromium` |
| `STATE_FILE` | Absolute file path inside the persistent mount |
| `WEB_APP_DATA_FILE` | Absolute file path inside the persistent mount |
| `DISCORD_TOKEN` | Existing bot token |
| `DISCORD_GUILD_ID` | Existing server ID |
| `DISCORD_VOICE_CHANNEL_ID` | Existing fixed voice channel ID |
| `ADDON_MANIFEST_URL` | Existing private primary addon URL |
| `DISCORD_OAUTH_CLIENT_SECRET` | Existing Discord OAuth client secret |
| `WEB_CREDENTIAL_ENCRYPTION_KEY` | Existing 32-byte key (64 hex characters) |
| `WEB_POST_QUANTUM_ENCRYPTION_SEED` | Existing 64-byte seed (128 hex characters) |
| `WEB_ALLOWED_DISCORD_USER_IDS` | Existing enrollment allowlist |
| `WEB_APPROVED_GREETING_NAMES` | Existing private JSON name map |
| `WEB_CLOUDFLARE_PROXY_SECRET` | Same private value as Cloudflare's `HSOCRACK_PROXY_SECRET` |
| `WEB_DISCORD_REDIRECT_URI` | Only needed if users sign in directly on the DeployVera hostname; use that exact HTTPS origin |

Keep the Cloudflare callback unchanged and registered in Discord OAuth2 Redirects: `https://hsocrack.palabokmagtiis.workers.dev/` including the trailing slash. When users enter through Cloudflare, the authenticated proxy already supplies the Cloudflare origin for both OAuth authorization and token exchange.

In Cloudflare, point the plain-text `BACKEND_ORIGIN` variable at the DeployVera application's exact HTTPS origin and keep `HSOCRACK_PROXY_SECRET` equal to `WEB_CLOUDFLARE_PROXY_SECRET`. Only one provider origin should be active at a time.

## Runtime behaviour

- AutoMix and local speech recognition stay disabled by default. Their native runtimes are not part of the base image.
- Chromium starts only when a signed-in member requests a Jupiter grade check; the browser context and process are closed after the check.
- The website and bot must remain in the same application so playback state and the Now Playing Activity continue to use the same `STATE_FILE`.
- Do not run this app with the same Discord token on Render or Belmo at the same time. Only one deployment may actively connect as HSoCrack.

## Verify before switching

1. Confirm `/healthz` returns `{"ok":true,"service":"hsocrack-web"}`.
2. Confirm the two state files reside on a persistent mount and remain after a test redeploy.
3. Confirm the Cloudflare `BACKEND_ORIGIN` and shared proxy secret are correct.
4. Test Discord login through the Cloudflare hostname, then test bot connection, fixed voice channel, playback, queue/party state and one manually requested Jupiter check.
5. Only after all checks pass should you stop the previous host.

A successful Docker build alone does not prove that the DeployVera volume, environment variables or live Discord connection are configured.
