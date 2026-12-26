# HSoCrack on Cloudflare Free

The HSoCrack member website, Discord OAuth flow, dashboard APIs, static assets, and encrypted account/session store run on Cloudflare:

- **Workers** serves the website and HTTP application.
- **SQLite-backed Durable Objects** persist encrypted member records, hashed sessions, and hashed IP/device access bans.
- **Workers Static Assets** serves the website and Discord Activity files.

The web application no longer requires Supabase, D1 database creation, Render, or Deplexo. The primary account store is one named Durable Object; its SQLite database is private to that Durable Object.

## Cloudflare Free setup

The repository's Worker is configured in `wrangler.jsonc` with the `WEB_STORE` Durable Object binding and the `v1-web-store` SQLite-class migration. Wrangler applies the class migration when the Worker is deployed; no database ID needs to be copied into the configuration.

Cloudflare Workers Build settings:

- **Git repository:** `palabok13418/HSoCrack`
- **Branch:** `main`
- **Root directory:** `cloudflare`
- **Build command:** `npm run build:assets`
- **Deploy command:** `npx wrangler deploy`

The build installs the isolated Cloudflare dependencies and stages the website's assets into `cloudflare/public/`. That generated directory is a deployment artifact and is not committed.

## Discord OAuth

Register this exact redirect URI in Discord Developer Portal → HSoCrack application → OAuth2 → Redirects:

```text
https://hsocrack.palabokmagtiis.workers.dev
```

The authorization request uses the same base values as the supplied link:

- Client ID: `1582977609359294616`
- Response type: `code`
- Redirect URI: `https://hsocrack.palabokmagtiis.workers.dev` (no trailing slash)
- Scope: `identify email`

The site's `/auth/discord` route constructs the authorization URL at login time and adds one-time `state` and PKCE challenge parameters. Keep that route instead of hard-coding the bare authorization URL: the extra parameters protect the login callback against request forgery and code interception.

## Worker variables and secrets

Set these in **Cloudflare Dashboard → Workers & Pages → HSoCrack → Settings → Variables and Secrets**. Keep secrets as Worker secrets, not in `wrangler.jsonc`.

| Name | Type | Purpose |
|---|---|---|
| `DISCORD_OAUTH_CLIENT_SECRET` | Secret | Discord OAuth authorization-code exchange |
| `DISCORD_TOKEN` | Secret | Server-side Discord guild membership and role checks |
| `WEB_POST_QUANTUM_ENCRYPTION_SEED` | Secret | Existing 64-byte seed (128 hex characters) used for ML-KEM-768 hybrid account encryption |
| `DISCORD_GUILD_ID` | Variable | HSoCrack Discord server ID |
| `WEB_ALLOWED_DISCORD_USER_IDS` | Variable | Immutable Discord user-ID enrollment allowlist |
| `WEB_ALLOWED_DISCORD_USERNAMES` | Variable | Legacy username allowlist, only while migrating to IDs |
| `WEB_ACCESS_ROLE_ID` | Variable | Optional; defaults to the configured HSoCrack access role |
| `WEB_APPROVED_GREETING_NAMES` | Variable | Optional private JSON mapping of Discord usernames to approved greeting names |
| `WEB_CREDENTIAL_ENCRYPTION_KEY` | Secret | Optional 32-byte Jupiter credential encryption key (64 hex characters or base64) |
| `WEB_OWNER_DISCORD_USERNAME` | Variable | Optional private owner account selector |
| `WEB_OWNER_EMAIL_OVERRIDE` | Secret | Optional private verified owner-email override |

Keep the existing `WEB_POST_QUANTUM_ENCRYPTION_SEED` unchanged. The Durable Object encrypts user payloads with the same ML-KEM-768 hybrid envelope as the previous store. Rotating this seed without a deliberate data re-encryption migration would make old encrypted records unreadable.

After the new Worker version has been deployed and the login/session flow has been verified, `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are no longer used and can be removed from the Worker settings. This repository change does not delete the Supabase project or its data; retain it as a rollback/backup until the new store has been confirmed.

## Free-plan capacity

Cloudflare currently lists these included allowances for the relevant products:

- Workers Free: 100,000 requests per day and 10 ms CPU time per HTTP request.
- SQLite-backed Durable Objects Free: 100,000 requests per day, 13,000 GB-seconds per day, 5 million SQLite rows read per day, 100,000 rows written per day, and 5 GB stored data per account.

Exceeding a free Durable Object allowance can cause further operations to fail until the daily limit resets at 00:00 UTC. These are account-wide limits shared with other Cloudflare projects, not HSoCrack-only allocations. Review the current [Workers limits](https://developers.cloudflare.com/workers/platform/limits/), [Durable Objects pricing](https://developers.cloudflare.com/durable-objects/platform/pricing/), and [D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/) before increasing usage.

## Discord music bot runtime boundary

The website migration does not move the existing voice bot into Workers. Discord voice transports audio over UDP, and Cloudflare documents outbound UDP sockets as unsupported in Workers; the Worker TCP socket API is not a replacement for Discord's outbound UDP voice transport. The current bot also depends on a persistent Node.js process, FFmpeg, Opus, and local model/runtime assets. Cloudflare Containers are not included on the Free plan.

Therefore the current `discord.js` / `@discordjs/voice` music playback process cannot be moved to Cloudflare Free without losing voice playback. Do not remove the existing bot runtime until a separate, technically viable replacement is chosen. This Worker continues to host the member website and OAuth flow independently.

References: [Discord Voice Connections](https://docs.discord.com/developers/topics/voice-connections), [Cloudflare Workers TCP sockets](https://developers.cloudflare.com/workers/runtime-apis/tcp-sockets/), [Cloudflare Containers pricing](https://developers.cloudflare.com/containers/platform/pricing/).

## Verify after deployment

1. Open `https://hsocrack.palabokmagtiis.workers.dev/`; the login page should load.
2. Select **Log In with Discord** and confirm the browser is sent to Discord with the client ID, exact redirect URI, and `identify email` scope above (plus dynamic state and PKCE parameters).
3. Complete OAuth and confirm the callback returns to the Workers.dev root.
4. Confirm dashboard access, session persistence across requests, and logout.
5. Confirm the Durable Object `HSoCrackWebStore` migration is active in the Worker deployment.

A repository commit does not edit Cloudflare Dashboard secrets or guarantee that a production deployment has completed. Keep the existing encryption seed and Discord secrets configured while the new version is rolled out.
