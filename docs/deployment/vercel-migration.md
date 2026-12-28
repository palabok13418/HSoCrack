# HSoCrack website: GitHub Pages frontend + Vercel backend

## Hosting layout

- **GitHub Pages:** static member-site frontend at `https://palabok13418.github.io/HSoCrack/`. It publishes the login page, dashboard shell, browser scripts, styles, fonts, backgrounds, icons, and Activity frontend assets.
- **Vercel:** Node.js Function backend at `https://hsocrack.vercel.app`. It handles Discord OAuth, account/session checks, member authorization, dashboard APIs, avatar/favicon proxying, and server-side services.
- **Supabase Postgres:** encrypted account payloads, hashed sessions, and hashed IP/device access bans.
- **Persistent Node.js bot host:** Discord bot, voice connection, FFmpeg/Opus pipeline, music playback, and the bot's persistent state.

The bot must remain a continuously running Node.js process. Do not launch it from a Vercel Function or GitHub Pages. The root `npm start` script is for the persistent bot host; Vercel invokes the dedicated function under `api/[...path].js` and does not use `npm start`.

## GitHub Pages frontend

The `main` branch deploys the static frontend through `.github/workflows/jekyll-gh-pages.yml`. The workflow calls `scripts/prepare-github-pages.mjs`, copies the browser assets, builds the existing ReactBits background bundle, and uploads the site artifact to GitHub Pages.

The generated site contains:

- `index.html`: static login shell; the Discord sign-in link opens the Vercel OAuth endpoint.
- `dashboard.html`: static dashboard shell. It loads the authenticated member profile from `GET /api/session` and binds it to the existing dashboard layout.
- `activity/index.html`: static Activity frontend and assets. Keep the existing Discord Developer Portal Activity URL mapping pointed at the Pages Activity path if the Activity is enabled.
- `assets/web/**`, `assets/activity/**`, and `icons/**`: browser assets served by GitHub Pages. Activity artwork URLs are routed back to Vercel for authenticated playback-media delivery.

The browser uses `assets/web/pages-bridge.js` to send `/api/**` requests to Vercel with `credentials: include`. The Pages site is a project site under `/HSoCrack`; the build script rewrites root asset paths to that base path. Change `PAGES_BASE_PATH` in the workflow only when the Pages site path changes.

## Vercel backend configuration

Keep the existing Vercel project linked to `palabok13418/HSoCrack` on `main`:

- Project: `hsocrack`
- Production URL: `https://hsocrack.vercel.app`
- Project ID: `prj_Rxt3aLBrw7NtYr3ctPsJAScjG3MM`
- Team ID: `team_loqDtuClIaCeaFIyUHVNYNJR`
- Root directory: repository root (`.`)
- Framework preset: Other
- Build command: `npm run build` (prepares the existing Vercel static asset bundle in `public/`)
- Output directory: leave unset; Vercel serves `public/**` alongside the API functions.
- Function region: `sfo1`.

Vercel uses `api/index.js` for the homepage and exact `api/session.js` / `api/auth/discord.js` functions for sign-in bootstrap. The shared dynamic entrypoints `api/[first].js`, `api/[first]/[second].js`, `api/[first]/[second]/[third].js`, and `api/[first]/[second]/[third]/[fourth].js` cover rewritten public paths at each supported depth. Vercel supplies matched path segments in `request.query`; `src/web/vercel-path-handler.js` rebuilds the rewrite target from those segments before the common handler removes Vercel's `/api` function prefix. This keeps the deployment below the Hobby plan's Serverless Function count limit while preserving the application's original routes. Plain Vercel Functions do not support a Next.js-style `[...path]` catch-all; each dynamic bracket pair matches one path segment. Keep the existing rewrite rules; do not point GitHub Pages at Vercel's generated `public/` output.

The Pages frontend uses these public settings:

| Variable | Value | Purpose |
|---|---|---|
| `WEB_FRONTEND_URL` | `https://palabok13418.github.io/HSoCrack/` | Post-login and logout destination |
| `WEB_FRONTEND_ORIGINS` | `https://palabok13418.github.io` | Exact origin allowed for credentialed browser API requests |
| `WEB_DISCORD_REDIRECT_URI` | `https://hsocrack.vercel.app` | Discord OAuth callback; keep registered in the Discord Developer Portal |

Set `WEB_FRONTEND_URL` and `WEB_FRONTEND_ORIGINS` in Vercel for Production, Preview, and Development. These are public configuration values, not secrets. The API returns CORS headers only for the configured HTTPS origin(s), allows credentialed requests, handles preflight requests, and accepts that origin for CSRF-checked API writes and logout.

The session/device cookies remain Secure and HttpOnly and use `SameSite=None` so cross-site requests can include them. Browser privacy settings or third-party-cookie blocking can still prevent a GitHub Pages site from sending cookies to a Vercel domain. For the most reliable session behavior across browsers, use a custom domain with the Pages frontend and Vercel API on subdomains of the same registrable domain (for example, `app.example.com` and `api.example.com`). Do not weaken the HttpOnly session-cookie protection or move the session token into browser storage to work around blocked cookies.

## Supabase project and schema

The website store uses the configured Supabase project and a private server-only API credential. Keep the existing schema and encryption seed intact.

The following migrations are already applied:

- `initial_web_store_schema`
- `atomic_web_session_creation`
- `atomic_web_user_updates`

The schema contains `hsocrack_web_users`, `hsocrack_web_sessions`, and `hsocrack_web_access_bans`. All three tables have Row Level Security enabled; `anon` and `authenticated` have no table access. User data remains ML-KEM-768 hybrid-encrypted before it reaches Postgres, while session tokens and IP/device identifiers are stored only as SHA-256 digests.

**New migration required for password, passkeys, and authenticator sign-in:** apply `supabase/migrations/20261227000000_web_security_factors.sql` to the existing project before enabling these methods. It adds keyed username/verified-email lookup hashes, the atomic encrypted-account update RPC, and the RLS-protected one-time authentication challenge table. Apply it with the project's normal Supabase migration workflow (for example, `supabase db push`) or the Supabase SQL editor. Do not reset or recreate the database. The Vercel store probes for the new columns and challenge table at startup; until they exist, it reports `security.featuresReady: false` and returns `503 SECURITY_FEATURES_NOT_READY` for the new security-factor routes. Existing Discord OAuth and account storage remain available.

Do not reset or recreate the database during this frontend migration. Keep the exact existing `WEB_POST_QUANTUM_ENCRYPTION_SEED`; it also keys the private lookup hashes. Rotating it casually can make existing encrypted account payloads and login lookups unreadable.

## Vercel environment variables

Keep the existing server-only variables configured in Vercel. Never commit them or expose them to browser code.

| Variable | Required | Notes |
|---|---|---|
| `SUPABASE_URL` | Yes | The active Supabase project URL |
| `SUPABASE_SECRET_KEY` | Yes | Preferred server-only `sb_secret_...` key |
| `SUPABASE_SERVICE_ROLE_KEY` | Alternative | Legacy JWT service_role key if the modern secret key is not used |
| `WEB_POST_QUANTUM_ENCRYPTION_SEED` | Yes | Exact existing 64-byte / 128-hex-character seed |
| `DISCORD_OAUTH_CLIENT_SECRET` | Yes | Discord OAuth client secret |
| `DISCORD_TOKEN` | Yes | Bot token used server-side for guild membership/role verification |
| `DISCORD_GUILD_ID` | Yes | HSoCrack server ID |
| `MINECRAFT_SYNC_TOKEN` | Yes for the whitelist | Shared private bearer secret; set the exact same 64-character-or-longer random value in Kravn and Vercel. Never expose it to the Pages frontend. |
| `WEB_DISCORD_REDIRECT_URI` | Yes | `https://hsocrack.vercel.app`; keep exact callback registered in Discord |
| `WEB_FRONTEND_URL` | Yes | GitHub Pages site URL shown above |
| `WEB_FRONTEND_ORIGINS` | Yes | GitHub Pages origin shown above; comma-separated HTTPS origins if additional sites are intentionally allowed |
| `WEB_ALLOWED_DISCORD_USER_IDS` | Recommended | Comma-separated immutable Discord user IDs for initial enrollment |
| `WEB_ALLOWED_DISCORD_USERNAMES` | Legacy fallback | Use only while migrating to immutable IDs |
| `WEB_ACCESS_ROLE_ID` | Optional | Defaults to `1585749786731225138` |
| `MONEY_JAR_QR_GENERATOR_DISCORD_USERNAME` | Optional | One additional Discord username for the restricted Money Jar QR-generator role; case-insensitive. It cannot contribute or use Jupiter Ed/Grades. Set only in Vercel. |
| `WEB_TRUST_PROXY` | Yes | Set to `true` for Vercel forwarded client IP handling |
| `WEB_CREDENTIAL_ENCRYPTION_KEY` | Optional | Required only for encrypted Jupiter credentials |
| `WEB_OWNER_DISCORD_USERNAME` / `WEB_OWNER_EMAIL_OVERRIDE` | Optional | Owner-only email override; keep private and verify before enabling |
| `WEB_APPROVED_GREETING_NAMES` | Optional | Private JSON mapping of approved Discord usernames to dashboard greeting names |
| `MUS_API_BASE_URL` | Optional | Mus-API base URL for Activity artwork integrations |

The `SUPABASE_SECRET_KEY`, legacy service role key, Discord OAuth client secret, Discord bot token, encryption seed, and owner email override are server-only credentials. Never add them to GitHub Pages build variables, browser JavaScript, or source control. A Supabase publishable/anon key is not sufficient for the private account adapter.

## Discord OAuth and sessions

The OAuth flow starts at `https://hsocrack.vercel.app/auth/discord`. Discord returns to the existing registered callback `https://hsocrack.vercel.app`. After a successful authorization and member/role check, Vercel creates the HttpOnly session and redirects the browser to the GitHub Pages dashboard.

Minecraft whitelist authorization is part of the normal website sign-in at `https://palabok13418.github.io/HSoCrack/`. The Discord OAuth request includes `identify email connections`. Vercel checks current HSoCrack server membership first, then reads the member's verified Xbox connection. Every current member with a verified connection is stored in the encrypted Supabase account payload for the private whitelist manifest; the Core role or one of the four original approved accounts is additionally required to open the dashboard. Other verified server members receive the whitelist confirmation page without a dashboard session. No `/minecraft connect` command or separate OAuth route is used. The bot receives only Discord IDs and verified gamertags through the private `/minecraft/links` feed, protected by `MINECRAFT_SYNC_TOKEN`.

The Pages dashboard requests `/api/session` to confirm the active session and populate the existing dashboard shell. Subsequent browser API calls use the Vercel origin with credentialed CORS. API writes and logout continue to enforce the configured front-end origin; do not change these to wildcard CORS or wildcard origins.

### Password, passkeys, and authenticator app

- Discord OAuth remains the first enrollment and recovery path. A signed-in member can set a password after a recent Discord sign-in; subsequent password changes require the current password or a fresh Discord sign-in.
- Passwords are stored as scrypt hashes in the encrypted account payload. Password sign-in accepts the Discord username or a verified Discord email.
- Members can register up to five WebAuthn passkeys. Registration and sign-in require user verification and validate the browser origin and RP ID against the configured HTTPS frontend origin.
- The authenticator app uses six-digit, 30-second TOTP codes. A valid code is required to finish enrollment; when enabled, it is required after password sign-in. Ten single-use recovery codes are shown once and only their hashes are stored.
- Password/passkey/authenticator routes stay unavailable until the new Supabase migration above is present. Keep `WEB_FRONTEND_ORIGINS` set to the exact HTTPS Pages origin; WebAuthn will reject unlisted origins.

The QR-generator username receives a separate, restricted site role after Discord sign-in. Its account has no Jupiter Ed Connections UI, cannot call the Jupiter or Grades APIs, and existing Jupiter credentials/grade entries are cleared when that role is first assigned. It is not one of the four contributor accounts.

For browser environments that block third-party cookies, the Pages-to-Vercel session may not persist. Use a same-site custom-domain arrangement before treating cross-browser sign-in as fully production-ready. The original Vercel-rendered root remains available as a rollback path until the Pages frontend has been tested.

## Important backend boundaries

- The website API continues to use Node.js Functions and the private Supabase store on Vercel.
- The Discord bot remains a separate persistent Node.js runtime. Never run the bot inside a serverless request.
- The Activity playback reader currently reads the bot's `STATE_FILE` from its local filesystem. Vercel cannot see the bot host's local playback file; live Activity playback still needs an authenticated shared playback-state bridge from the bot host.
- Jupiter headless-browser automation still needs a Vercel-compatible browser adapter before the live check feature can be treated as enabled.
- Short-lived throttling, member-verification caches, and Activity session/media tickets are currently held in function memory and are not globally shared across scaled instances.

## Migration verification

1. Confirm the GitHub Pages workflow completes and `https://palabok13418.github.io/HSoCrack/` serves the static login page and assets.
2. Confirm Vercel Production has `WEB_FRONTEND_URL` and `WEB_FRONTEND_ORIGINS` set to the exact values above.
3. Check `https://hsocrack.vercel.app/healthz` returns the website API health response.
4. Confirm an unauthenticated Pages visit displays the Discord sign-in button.
5. Complete Discord OAuth and confirm the browser returns to `/HSoCrack/dashboard.html`.
6. Verify the dashboard loads the member profile using `GET /api/session`, including avatar, account identity, email status, and Jupiter connection state.
7. Test grades read/write, Jupiter connection/check, avatar, logout, and role-revocation behavior from the Pages origin.
8. Test sign-in with third-party cookies blocked. If the session does not persist, configure the same-site custom-domain arrangement before retiring the Vercel-rendered fallback.
9. Verify the separate bot host remains healthy and its voice connection is unaffected.

Do not retire the Vercel website fallback or its existing static assets until the Pages frontend and backend API have been verified end to end.
