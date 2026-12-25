# HSoCrack on Deplexo

Deplexo must run HSoCrack from the repository-root Dockerfile and store both JSON databases on its writable persistent volume. The generated Node build shown in the earlier deployment log is not suitable: it uses a generic Node 22 Alpine image instead of installing HSoCrack's required system FFmpeg and Chromium, and it leaves the application using its default `/app/data` paths.

## Build configuration

The repository includes `deplexo.yaml`, which selects the root Dockerfile, starts `npm start`, and routes the web service to port `10000`.

Deplexo gives dashboard settings higher priority than `deplexo.yaml`. In the app dashboard, explicitly select:

- App type: **Web**
- Build method: **Dockerfile**
- Dockerfile path: repository root, `Dockerfile`
- Port: **10000**
- Start command: `npm start` (or leave it to use the Dockerfile's command)

If the dashboard still says **Generated (Node)**, it is overriding the repository configuration. Change that setting to Dockerfile and redeploy. A correct build should show the repository Dockerfile's `node:24-bookworm-slim` base image and the apt installation of FFmpeg and Chromium, not the generated `node:22-alpine` image.

The Docker build also compiles the supplied ReactBits background manager into `assets/web/backgrounds.bundle.js` and `assets/web/backgrounds.bundle.css`. Those two generated assets are served by the Node web server; the build-only React/esbuild dependencies are removed before the runtime image is finalized. Do not use a Worker app: the member dashboard, OAuth callbacks and API routes need a public HTTP service.

## Persistent storage — important

Deplexo keeps the container root filesystem read-only. Its writable persistent volume is mounted at `/data`; `/tmp` is temporary and is cleared on restart. The app must not write its databases below `/app`.

The Dockerfile now sets these defaults:

| Variable | Value |
|---|---|
| `STATE_FILE` | `/data/state.json` |
| `WEB_APP_DATA_FILE` | `/data/webapp.json` |

The two files contain the bot's queue, playback history, settings and party state, plus the encrypted member accounts, sessions and security data. Keep both on the same persistent `/data` volume. Do not change them to `/app/data`, `/var/data`, or `/tmp` on Deplexo.

Confirm that the Deplexo volume is attached at `/data` and that the app can write there. The Dockerfile creates the mount-point directory in the image, but Deplexo's runtime volume must be mounted by the platform. Deplexo does not provide a managed database, and its volume is not replicated; keep an independent backup of both files.

Preserve the existing `WEB_CREDENTIAL_ENCRYPTION_KEY` and `WEB_POST_QUANTUM_ENCRYPTION_SEED` exactly when copying `webapp.json`. Never generate replacement keys during migration. Back up the old host's state before changing providers, copy it to the new volume if you are migrating existing data, and verify it before stopping the previous copy.

## Environment variables

Set secrets in Deplexo's private Environment settings. Do not put populated values in `deplexo.yaml`, the Dockerfile, or GitHub.

| Variable | Value or purpose |
|---|---|
| `NODE_ENV` | `production` |
| `PORT` | `10000` (also set by `deplexo.yaml`) |
| `STATE_FILE` | `/data/state.json` |
| `WEB_APP_DATA_FILE` | `/data/webapp.json` |
| `FFMPEG_PATH` | `/usr/bin/ffmpeg` |
| `PUPPETEER_EXECUTABLE_PATH` | `/usr/bin/chromium` |
| `DISCORD_TOKEN` | Existing bot token; activate only during a safe host handover |
| `DISCORD_GUILD_ID` | Existing server ID |
| `DISCORD_VOICE_CHANNEL_ID` | Existing fixed voice channel ID |
| `ADDON_MANIFEST_URL` | Existing private primary addon URL |
| `DISCORD_OAUTH_CLIENT_SECRET` | Existing Discord OAuth client secret |
| `WEB_CREDENTIAL_ENCRYPTION_KEY` | Existing 32-byte key (64 hex characters) |
| `WEB_POST_QUANTUM_ENCRYPTION_SEED` | Existing 64-byte seed (128 hex characters) |
| `WEB_ALLOWED_DISCORD_USER_IDS` | Existing enrollment allowlist |
| `WEB_APPROVED_GREETING_NAMES` | Existing private JSON name map |
| `WEB_CLOUDFLARE_PROXY_SECRET` | Same private value as Cloudflare's `HSOCRACK_PROXY_SECRET` |

### Deplexo-only Discord sign-in

For this Deplexo deployment, use only this Discord OAuth2 redirect URI:

`https://hsocrack.de.deplexo.com`

Enter it in Discord Developer Portal → Applications → HSoCrack → OAuth2 → Redirects exactly as shown, with no trailing slash and no extra path. In Deplexo's private Environment settings, set:

```env
WEB_DISCORD_REDIRECT_URI=https://hsocrack.de.deplexo.com
```

Start the member sign-in flow directly on the Deplexo hostname at `https://hsocrack.de.deplexo.com/auth/discord`. Do not start this deployment's login through the Cloudflare Worker hostname; requests authenticated as coming through that Worker deliberately use its separate Workers.dev callback. Keep the Cloudflare callback for the separate Cloudflare-fronted deployment only; it is not an alternate callback for Deplexo sign-in.

HSoCrack will continue generating the authorization request dynamically. It uses the same client ID, `response_type=code`, `scope=identify email`, and the redirect URI above, while adding a fresh one-time `state` value and PKCE challenge. Do not replace the app's `/auth/discord` login route with a hardcoded static authorization URL, because that would bypass the app-generated state and PKCE values. The application also pins both the authorization request and token exchange to this Deplexo callback whenever the incoming request host is exactly `hsocrack.de.deplexo.com`, even if a leftover provider URL remains in another redirect setting. The runtime log records the selected callback as `[web] Discord OAuth redirect selected: ...` so the active instance can be verified without exposing credentials.

## Resources and single-instance operation

Deplexo lists 128 MB RAM for Free, 512 MB for Starter, and 1 GB for Pro. The free plan is not suitable for HSoCrack's combined Discord bot, web service, FFmpeg and optional on-demand Chromium workload. Use at least 512 MB for initial testing; 1 GB provides more headroom, especially when a member requests a Jupiter grade check. Keep AutoMix and local voice recognition disabled unless their native runtimes are installed and resource usage has been measured.

Deplexo runs one instance per app. Keep the website and bot together in this one app because the Now Playing Activity reads the bot's local state file. Do not run the same production `DISCORD_TOKEN` on Deplexo and Render, DeployVera, Belmo or another host at the same time. Only one HSoCrack instance should connect to Discord in production.

## Verify the deployment

1. Confirm the dashboard is set to Dockerfile and port `10000`.
2. Check the build log uses `node:24-bookworm-slim`, installs FFmpeg and Chromium, compiles both `backgrounds.bundle.js` and `backgrounds.bundle.css`, and does not say `Build method: generated (node)`.
3. Confirm both state-file environment variables point to `/data` and that the persistent volume is attached.
4. Confirm `/healthz` returns `{"ok":true,"service":"hsocrack-web"}`.
5. Test Cloudflare routing and Discord OAuth before activating the production bot token.
6. After a controlled test restart/redeploy, verify that both `/data/state.json` and `/data/webapp.json` are still present and readable.

A successful image build alone does not verify that the persistent volume is mounted, that the secrets are correct, or that the production Discord bot is connected.
