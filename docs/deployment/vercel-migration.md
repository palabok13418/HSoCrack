# HSoCrack website: Vercel + Supabase

## Hosting layout

- **Vercel:** public member website, Discord OAuth routes, dashboard APIs, and website assets.
- **Supabase Postgres:** encrypted account payloads, hashed sessions, and hashed IP/device access bans.
- **Persistent Node.js bot host:** Discord bot, voice connection, FFmpeg/Opus pipeline, music playback, and the bot's persistent state.

The bot must remain a continuously running Node.js process. Do not launch it from a Vercel Function. The root `npm start` script is for the persistent bot host; Vercel invokes the dedicated function under `api/[...path].js` and does not use `npm start`.

## Existing Supabase project

Reuse the existing project; do not create or reset another one:

- Name: `HSoCrack`
- Project ref: `xwtosaszqnluzvbcxfwk`
- Region: `us-west-1`
- Project URL: `https://xwtosaszqnluzvbcxfwk.supabase.co`

The following migrations are already applied:

- `initial_web_store_schema`
- `atomic_web_session_creation`
- `atomic_web_user_updates`

The schema contains `hsocrack_web_users`, `hsocrack_web_sessions`, and `hsocrack_web_access_bans`. All three tables have Row Level Security enabled; `anon` and `authenticated` have no table access. The server adapter uses a private Supabase API credential. User data remains ML-KEM-768 hybrid-encrypted before it reaches Postgres, while session tokens and IP/device identifiers are stored only as SHA-256 digests.

## Vercel project configuration

Connect repository `palabok13418/HSoCrack` with:

- Production branch: `main`
- Root directory: repository root (`.`)
- Framework preset: Other
- Node.js runtime: `26.x` (Vercel currently supports 26.x, 24.x, and 22.x)
- Function region: `sfo1`, close to the Supabase `us-west-1` database region
- Install command: `npm install --omit=optional --omit=dev --ignore-scripts --no-audit --no-fund --progress=false`
- Build command: `npm run build` (prepares CDN-hosted website assets in `public/`)
- Output directory: leave unset; Vercel serves the generated `public/` folder alongside the API functions

The website is built as a small Node.js API layer plus CDN-hosted static files:

- `npm run build` runs `scripts/prepare-vercel-public.mjs`, copying `assets/web/**` and `assets/activity/**` into Vercel's `public/**` directory.
- The build copies `assets/web/**` and `assets/activity/**` and publishes the local `public/icons/**` interface icons. It deliberately does **not** create `public/favicon.svg` or `public/favicon.ico`.
- The homepage requests `/favicon.svg`, which is handled dynamically by the Node.js function. The function calls Discord's `GET /api/v10/applications/@me` endpoint using the server-only bot token, then proxies the original Discord application icon bytes from Discord's CDN with their original image MIME type. It does not redraw, wrap, or generate an alternate icon, and no placeholder is substituted if the application has no icon or Discord cannot be reached.
- Vercel serves the other files found in `public/**` from its static delivery layer before applying the catch-all rewrite. Because no static favicon file is published, `/favicon.svg` reaches the dynamic function instead of being shadowed by a stale build asset.
- The explicit root and `/auth/discord` routes remain so the homepage and OAuth start path resolve predictably.

Vercel's install command is `npm install --omit=optional --omit=dev --ignore-scripts --no-audit --no-fund --progress=false`. The normal website runtime dependency is `@noble/post-quantum`; Discord, audio, media, and provider packages are optional dependencies used by the persistent bot host. The bot host's normal `npm install` still installs optional dependencies by default and runs the existing postinstall step. Vercel does not need the bot's FFmpeg, Opus, voice, YouTube, Spotify, text-to-speech, or Discord client packages to render the member website.

## Vercel environment variables

Add these in Vercel Project Settings → Environment Variables. Keep secrets scoped to Production and Preview only where appropriate; never commit them or expose them to browser code.

| Variable | Required | Notes |
|---|---|---|
| `SUPABASE_URL` | Yes | `https://xwtosaszqnluzvbcxfwk.supabase.co` |
| `SUPABASE_SECRET_KEY` | Yes | Preferred modern server-only `sb_secret_...` key. Do not use a publishable/anon key. |
| `SUPABASE_SERVICE_ROLE_KEY` | Alternative | Legacy JWT service_role key; use only if you are not using `SUPABASE_SECRET_KEY`. |
| `WEB_POST_QUANTUM_ENCRYPTION_SEED` | Yes | The exact existing 64-byte (128 hex-character) seed used by the web account encryption. Never rotate it casually. |
| `DISCORD_OAUTH_CLIENT_SECRET` | Yes | Discord application OAuth client secret. |
| `DISCORD_TOKEN` | Yes | Bot token used server-side for guild membership/role verification. |
| `DISCORD_GUILD_ID` | Yes | The HSoCrack server ID. |
| `WEB_DISCORD_REDIRECT_URI` | Yes | Exact production callback URI shown below; must also be registered in Discord Developer Portal. |
| `WEB_ALLOWED_DISCORD_USER_IDS` | Recommended | Comma-separated immutable Discord user IDs for initial enrollment. |
| `WEB_ALLOWED_DISCORD_USERNAMES` | Legacy fallback | Use only during migration if immutable IDs are not yet configured. |
| `WEB_ACCESS_ROLE_ID` | Optional | Defaults to `1585749786731225138`. |
| `WEB_TRUST_PROXY` | Yes | Set to `true` for Vercel's forwarded client IP handling. |
| `WEB_CREDENTIAL_ENCRYPTION_KEY` | Optional | Required only to store encrypted Jupiter credentials; otherwise that feature remains disabled. |
| `WEB_OWNER_DISCORD_USERNAME` / `WEB_OWNER_EMAIL_OVERRIDE` | Optional | Owner-only email override; keep private and verify the email before enabling it. |
| `WEB_APPROVED_GREETING_NAMES` | Optional | Private JSON mapping of approved Discord usernames to dashboard greeting names. |
| `MUS_API_BASE_URL` | Optional | Mus-API base URL for Activity artwork integrations. |

Use the modern Supabase `SUPABASE_SECRET_KEY` where possible. It is not a JWT; the adapter sends it via the `apikey` header and deliberately does not add a JWT Bearer header. The legacy `SUPABASE_SERVICE_ROLE_KEY` is still supported with its normal Bearer header. Both are server-only credentials that bypass RLS; never prefix either with `NEXT_PUBLIC_`, add them to client JavaScript, or commit them to Git.

The Supabase project URL can be configured automatically, but the Supabase secret key, Discord OAuth client secret, Discord bot token, guild ID, and encryption seed must be entered privately in Vercel. Do not paste those secrets into chat or source control. A publishable/anon key is not sufficient for this private adapter.

## Discord OAuth callback

The new Vercel project name is `hsocrack`; its expected default production URL is:

```text
https://hsocrack.vercel.app
```

Set `WEB_DISCORD_REDIRECT_URI=https://hsocrack.vercel.app` and add that exact URI under Discord Developer Portal → HSoCrack application → OAuth2 → Redirects. Keep the old Cloudflare callback registered only during cutover/rollback; remove it after the Vercel site and OAuth flow are verified.

The app keeps the dynamic `/auth/discord` route, one-time `state`, and PKCE challenge. Do not replace this with a static authorization URL.

## Important serverless boundaries

If Supabase configuration is missing or a connection check fails, the Vercel handler still serves the public page in read-only mode. It disables Discord OAuth until the durable store is healthy; account/session writes remain fail-closed. This lets the site render without pretending that login persistence is working. A few non-durable caches in `src/web/server.js` still live in function memory: failed-login throttling, API rate-limit counters, Discord guild-member cache, and temporary Discord Activity session/media tickets. Those caches are not shared across independently scaled Vercel instances. Before treating their limits or Activity tickets as globally authoritative, move those short-lived records into Supabase-backed atomic operations or another shared store.

The Discord Activity playback reader also currently reads `STATE_FILE` from the local filesystem. Since the bot and Vercel website now run on separate hosts, Vercel cannot see the bot host's local playback file. The normal member website and account sign-in can run on Vercel, but live Activity playback needs a shared authenticated playback-state endpoint or storage bridge from the bot host. Jupiter headless-browser automation likewise needs a Vercel-compatible browser adapter before its live check feature can be considered enabled.

## Cutover and verification checklist

1. Confirm the existing Supabase project remains `ACTIVE_HEALTHY` and keep all three applied migrations and their RLS policies intact.
2. Connect `palabok13418/HSoCrack` to the Vercel project on `main`; ensure the root directory is `.`.
3. Set the private Vercel environment values above, especially the existing encryption seed and server-only Supabase secret key.
4. Register `https://hsocrack.vercel.app` in Discord OAuth2 Redirects.
5. Deploy and confirm the root login page returns HTTP 200.
6. Test Discord OAuth, approved-member/role verification, account persistence, session persistence across multiple requests, logout, and access-ban behavior.
7. Test key website assets (including the background bundle and Frutiger icon pack) and the dashboard APIs.
8. Confirm Vercel Function logs do not expose credentials and that the function stays within the bundle and execution limits.
9. Only after successful Vercel verification should the old Cloudflare website route be retired.

The existing Supabase project is reused without destructive changes. This deployment does not move or stop the separate Discord voice bot.
