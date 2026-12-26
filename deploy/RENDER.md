# HSoCrack on Render — persistent Discord bot

Render remains the persistent host for the HSoCrack Discord music bot. The public HSoCrack website, Discord OAuth flow, member dashboard, and web APIs now run directly on Cloudflare Workers. Render is **not** used as a website backend or reverse-proxy destination.

## One bot process

The root Dockerfile and `render.yaml` define one Docker-based Web Service. The service runs the persistent Discord bot process and a minimal `/healthz` listener for Render's uptime checks. Do not scale this service to multiple instances: each instance would try to connect with the same Discord bot token and voice channel.

## Render settings

Use the repository root and branch `main`:

- Runtime: Docker
- Dockerfile: `./Dockerfile`
- Docker context: repository root
- Health check path: `/healthz`
- Start command: leave unset so Render uses the Dockerfile CMD
- Instances: one

The committed `render.yaml` Blueprint is named `hsocrack`. If the existing service uses a different name, change the Blueprint name to that exact existing service name before syncing; otherwise Render may create a second service.

The Blueprint keeps plan `1c-2g` as the starting point for the persistent voice bot. This is a paid plan; review the current [Render compute plans](https://render.com/docs/compute-plans) and the service's existing plan before syncing.

## Persistent bot state

The Blueprint mounts a 1 GB persistent disk at `/var/data` and stores only the bot's state there:

- `STATE_FILE=/var/data/state.json`

The container filesystem outside the disk mount is ephemeral. Keep the disk attached to the same single service instance so bot state survives restarts and deploys.

Web account/session data is stored in the dedicated HSoCrack Supabase project, not in `webapp.json` on Render. Do not move the Discord bot's `state.json` into the web Worker filesystem.

## Private Render environment variables

Set these in Render → HSoCrack → Environment. Never commit populated secret values.

| Variable | Purpose |
|---|---|
| `DISCORD_TOKEN` | Discord bot token |
| `DISCORD_GUILD_ID` | Discord server for bot functions |
| `DISCORD_VOICE_CHANNEL_ID` | Permanent voice channel |
| `DISCORD_CLIENT_ID` | Discord application ID |
| `ADDON_MANIFEST_URL` | Primary private BitChord-compatible addon URL |
| `STATE_FILE` | `/var/data/state.json` (set by the Blueprint) |
| `FFMPEG_PATH` | `/usr/bin/ffmpeg` (set by the Blueprint) |

AutoMix and local voice recognition remain disabled in the Blueprint to keep CPU and memory available for playback. Enable them only after adding the relevant native runtimes and validating resource use.

The OAuth client secret, member allowlist, post-quantum account-store seed, credential encryption key, and Supabase service-role key belong in **Cloudflare Worker secrets**, not Render. See [cloudflare/README.md](../cloudflare/README.md).

## Health checks

The Render process serves a minimal `/healthz` response:

```json
{"ok":true,"service":"hsocrack-bot"}
```

This endpoint verifies that the bot parent process is still alive. It does not serve the website. The public site is:

```text
https://hsocrack.palabokmagtiis.workers.dev/
```

## Deployment checks

1. Confirm Render is linked to `palabok13418/HSoCrack`, branch `main`, with Docker runtime and the repository-root Dockerfile.
2. Verify the `/var/data` persistent disk and `STATE_FILE` path.
3. Enter the bot's private IDs and secrets in Render.
4. Configure the web-app secrets in Cloudflare as documented in `cloudflare/README.md`; do not set `BACKEND_ORIGIN` or the old proxy secret.
5. Deploy from `main`, then confirm Render reports healthy and the bot logs in exactly once.
6. Open the Workers.dev site and verify OAuth, dashboard, and account/session persistence separately.

Committing this repository configuration does not deploy or reconfigure Render or Cloudflare by itself.
