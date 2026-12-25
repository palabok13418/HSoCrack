# HSoCrack on Belmo

HSoCrack can use the repository-root Dockerfile on Belmo, but there are two production blockers to resolve before moving the live bot: durable storage for the file-backed state and singleton Discord-bot ownership during Belmo's rolling API deployment.

## Correct Belmo service type

Create **one API service**, not a Static service, Worker, or on-demand script.

- Repository: `palabok13418/HSoCrack`
- Branch: `main`
- Service type: **API**
- Build method: Dockerfile
- Dockerfile path: repository root, `./Dockerfile`
- Container port: `10000` (the image has `EXPOSE 10000`)
- Start command: use the Dockerfile default, `npm start`
- Public URL: enabled; the member website, OAuth callback and API routes require HTTP access

The API type is Belmo's long-running HTTP service. Its Docker guide supports a root Dockerfile, `.dockerignore`, and the port from the image's `EXPOSE` directive. Belmo also injects `PORT`; HSoCrack binds to `0.0.0.0` and reads that value. See [Belmo's API guide](https://belmo.io/docs/deploy-an-api) and [Docker guide](https://belmo.io/deploy/docker).

Do not choose the Worker type for the current combined app: Belmo Workers have no public URL or HTTP health check, and the existing HSoCrack web server must remain reachable. Do not split the bot into a separate Belmo Worker yet; the Now Playing Activity reads the bot's local `STATE_FILE`, so independent containers would not share playback state without a shared-state migration.

## Important: avoid duplicate Discord bot sessions

Belmo documents zero-downtime API deploys as starting the new process, waiting for its health check, then draining the old process. HSoCrack's current `npm start` process launches both the HTTP server and a Discord bot child process. During that overlap, both API containers could try to log in with the same Discord bot token.

**Do not enable automatic deploys or use a rolling deployment for an active bot until single-instance ownership is enforced.** Deploying the same repo to Belmo while Render or DeployVera is also running with the same `DISCORD_TOKEN` is also unsafe.

A safe Belmo production architecture needs a single-owner bot worker with a shared, durable state backend (for example, a database-backed lease plus a shared playback/member store), or a confirmed deployment mode that stops the old bot before the new one starts. That coordination layer is not implemented in this repository yet. The current file-backed combined service is not certified for Belmo's overlapping rollout behaviour.

Belmo's Worker service is available on Pro and above, but creating an API plus Worker pair does not by itself fix the issue: the current app does not share its JSON state files across those containers.

## Persistent state — required before production

The current application persists important information in local files:

- `STATE_FILE`: bot queue, playback history, settings and party state.
- `WEB_APP_DATA_FILE`: encrypted member accounts, sessions and security data.

Belmo's Worker documentation explicitly says worker container filesystems are ephemeral. The API documentation does not promise that local JSON files survive container replacement, so do not rely on the container layer for the two state files. Belmo offers managed PostgreSQL, but this repository does not yet migrate the existing JSON stores to PostgreSQL automatically.

Before using Belmo for live member data, either obtain written confirmation of a durable mount that is available to the API service and configure both files there, or implement and verify a PostgreSQL-backed store migration. Do not set `DATABASE_URL` and assume the app will automatically use it. Do not switch the Cloudflare backend to Belmo until state durability and restore procedures have been tested.

Preserve the existing `WEB_CREDENTIAL_ENCRYPTION_KEY` and `WEB_POST_QUANTUM_ENCRYPTION_SEED` exactly. Back up the current `state.json` and encrypted `webapp.json` before any migration. Never generate replacement keys during a move.

## Environment variables

Add these in the Belmo API service's private Environment settings. The image contains system FFmpeg and Chromium:

| Variable | Value or purpose |
|---|---|
| `NODE_ENV` | `production` |
| `PORT` | `10000` if a fixed port is required; normally use Belmo's injected value |
| `FFMPEG_PATH` | `/usr/bin/ffmpeg` |
| `PUPPETEER_EXECUTABLE_PATH` | `/usr/bin/chromium` |
| `STATE_FILE` | Absolute path on a confirmed durable mount |
| `WEB_APP_DATA_FILE` | Absolute path on the same confirmed durable mount |
| `DISCORD_TOKEN` | Existing bot token — set only when the singleton deployment plan is ready |
| `DISCORD_GUILD_ID` | Existing server ID |
| `DISCORD_VOICE_CHANNEL_ID` | Existing fixed voice channel ID |
| `ADDON_MANIFEST_URL` | Existing private primary addon URL |
| `DISCORD_OAUTH_CLIENT_SECRET` | Existing Discord OAuth client secret |
| `WEB_CREDENTIAL_ENCRYPTION_KEY` | Existing 32-byte key (64 hex characters) |
| `WEB_POST_QUANTUM_ENCRYPTION_SEED` | Existing 64-byte seed (128 hex characters) |
| `WEB_ALLOWED_DISCORD_USER_IDS` | Existing enrollment allowlist |
| `WEB_APPROVED_GREETING_NAMES` | Existing private JSON name map |
| `WEB_CLOUDFLARE_PROXY_SECRET` | Same private value as Cloudflare's `HSOCRACK_PROXY_SECRET` |
| `WEB_DISCORD_REDIRECT_URI` | Only needed for direct Belmo-host login; use the exact HTTPS service origin |

Keep Discord's existing Cloudflare redirect registered exactly as `https://hsocrack.palabokmagtiis.workers.dev/` with its trailing slash. Cloudflare-origin requests continue to use that callback through the authenticated proxy.

When Belmo is proven ready, update Cloudflare's plain-text `BACKEND_ORIGIN` to the exact Belmo HTTPS API URL, and keep `HSOCRACK_PROXY_SECRET` identical to the Belmo `WEB_CLOUDFLARE_PROXY_SECRET`. Do not change the Worker secret when only the host URL changes.

## Resources and runtime

- The Docker image installs Debian's system FFmpeg and full headless Chromium, plus Puppeteer Core.
- Jupiter checks launch Chromium only when explicitly requested by a signed-in member; the process is closed after the check.
- Keep AutoMix and local voice recognition disabled until their native runtimes are installed and resource use is measured.
- Choose a plan with enough memory for the bot, HTTP server and temporary Chromium workload. Do not assume the free 512 MB service tier is equivalent to the Render 2 GB starting configuration.

## Verification checklist

1. Confirm the Belmo API service can build the root Dockerfile and route traffic to port `10000`.
2. Confirm a durable storage option for both state files, or finish a tested PostgreSQL migration.
3. Implement or obtain a verified single-owner deployment method before setting `DISCORD_TOKEN`.
4. Verify `/healthz`, Cloudflare proxy routing, OAuth, and member-store restore behaviour.
5. Only after the above, test bot connection, fixed voice channel, playback, queue/party behaviour and an on-demand Jupiter grade check.

Belmo's GitHub deployment succeeding does not mean the current file-backed state or singleton bot behaviour is safe for production on that platform.
