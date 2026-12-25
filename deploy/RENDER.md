# HSoCrack on Render

Render is the active host for HSoCrack. The root Dockerfile and render.yaml define one Docker-based Web Service that runs the member website and exactly one Discord bot process in the same container.

## One web service, one bot instance

The Node entry point starts the website on Render's PORT and 0.0.0.0, then starts the Discord bot as a child process. Render can health-check the same instance that owns the Discord connection. Do not split the website and bot into separate Render services from this repository, and do not scale this service to multiple instances: each instance would try to log in as the same Discord bot.

## Render settings

Use the repository root and branch main:
- Runtime: Docker
- Dockerfile: ./Dockerfile
- Docker context: repository root
- Health check path: /healthz
- Start command: leave the Docker command unset so Render uses the Dockerfile CMD
- Instances: one

The committed render.yaml Blueprint is named hsocrack. If the Render service already exists under a different name, change the Blueprint's name to that exact existing service name before syncing; otherwise Render may create a second service instead of updating the one you already use.

The Blueprint selects plan 1c-2g (1 CPU / 2 GB RAM), a practical starting point for Discord playback plus an on-demand browser check. This is a paid plan; check current Render pricing and your existing service plan before syncing. Free web services can spin down when idle and are not appropriate for an always-connected Discord bot. See https://render.com/docs/compute-plans.

## Persistent state

The Blueprint mounts a 1 GB persistent disk at /var/data and directs both state files there:
- STATE_FILE=/var/data/state.json
- WEB_APP_DATA_FILE=/var/data/webapp.json

Render's container filesystem is otherwise ephemeral. Only files under the disk mount survive deploys and restarts. The disk is attached to one service instance and prevents zero-downtime deploys; these tradeoffs are intentional to protect one live bot process and its local state.

Before switching an existing live service to these paths, back up the old data/state.json and encrypted data/webapp.json, copy them into the mounted disk as /var/data/state.json and /var/data/webapp.json, and retain the exact existing WEB_CREDENTIAL_ENCRYPTION_KEY and WEB_POST_QUANTUM_ENCRYPTION_SEED values. Do not replace or regenerate either key during migration. If the old files are not available from the former host, the new empty disk cannot recover them. Do not delete the old host's data until the Render copies have been verified.

## Headless Jupiter browser

The Render Docker image installs full headless Chromium from Debian and Puppeteer Core (26.3.0). The browser runs inside Render, not Cloudflare. Puppeteer launches `/usr/bin/chromium` only when an authenticated member presses Check grades now. Each check uses a disposable browser context/profile, is serialized so only one job runs at a time, and closes/cleans up after success, failure, or timeout. CAPTCHA, MFA, and provider verification prompts are not bypassed.

Local/non-Docker installs can retain the existing Lightpanda + Puppeteer fallback by running `npm run install:jupiter-browser`. Normal bot and dashboard startup do not launch a browser.

## Private environment variables

The Blueprint prompts privately for the main secrets. Set them in Render → HSoCrack → Environment. Never put populated values in GitHub, render.yaml, the Dockerfile, or a committed .env file.

| Variable | Purpose |
|---|---|
| DISCORD_TOKEN | Discord bot token |
| DISCORD_GUILD_ID | Discord server for bot and member checks |
| DISCORD_VOICE_CHANNEL_ID | Permanent voice channel |
| ADDON_MANIFEST_URL | Primary private BitChord-compatible addon URL |
| DISCORD_OAUTH_CLIENT_SECRET | Discord OAuth application secret |
| WEB_CREDENTIAL_ENCRYPTION_KEY | Existing 32-byte Jupiter credential key (64 hex characters) |
| WEB_POST_QUANTUM_ENCRYPTION_SEED | Existing 64-byte member-store encryption seed (128 hex characters) |
| WEB_ALLOWED_DISCORD_USER_IDS | Original enrollment allowlist |
| WEB_APPROVED_GREETING_NAMES | Private JSON greeting-name map |
| WEB_CLOUDFLARE_PROXY_SECRET | Must match Cloudflare's HSOCRACK_PROXY_SECRET |

Render automatically provides RENDER_EXTERNAL_URL. HSoCrack uses it as the direct Render OAuth callback when WEB_DISCORD_REDIRECT_URI is blank. Requests through Cloudflare keep using your exact callback: https://hsocrack.palabokmagtiis.workers.dev/ (including the final slash), with the existing one-time state and PKCE parameters.

## Cloudflare → Render

Cloudflare continues to host static dashboard assets and forward dynamic website routes. In Cloudflare → Workers & Pages → HSoCrack → Settings → Variables and Secrets, set:
- Plain-text variable BACKEND_ORIGIN: the exact HTTPS External URL shown by the Render Web Service, for example https://your-service.onrender.com (no route path).
- Secret HSOCRACK_PROXY_SECRET: the same value as Render's WEB_CLOUDFLARE_PROXY_SECRET.

The Worker no longer contains the former Kravn hostname as a default. It returns 503 for dynamic requests until BACKEND_ORIGIN and the shared secret are configured. Keep the secret private.

## FFmpeg and optional features

The image installs Debian system FFmpeg at `/usr/bin/ffmpeg` and headless Chromium at `/usr/bin/chromium` and verifies the DASH demuxer plus PCM output during the build. This avoids downloading a second large static FFmpeg binary from the private GitHub release. FFMPEG_PATH is set to that verified executable.

AutoMix and local voice recognition remain disabled in the Blueprint to keep CPU and memory available for playback and the browser. Their native Node runtimes are not installed in the image. Enable them only after adding the relevant runtimes and validating resource use; setting their environment flags alone is not enough.

## Deployment checks

1. Confirm the Render service is linked to palabok13418/HSoCrack, branch main, with Docker runtime and the repository-root Dockerfile.
2. Attach or verify the /var/data persistent disk. Back up and copy existing state before changing the configured file paths.
3. Enter the existing secrets and IDs in Render's private Environment settings. Preserve the existing encryption keys.
4. Set Cloudflare's BACKEND_ORIGIN and matching proxy secret.
5. Deploy from main, then confirm Render reports a healthy service.
6. Open https://<your-render-service>.onrender.com/healthz; expect {"ok":true,"service":"hsocrack-web"}.
7. Test Discord login through https://hsocrack.palabokmagtiis.workers.dev/, bot connection, playback, queue/party behavior, and a manually requested Jupiter check.

Committing this repository configuration does not deploy or reconfigure your Render service by itself. The Render service must build and pass its health check after the repository update.