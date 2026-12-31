# Kravn deployment

HSoCrack is a Node.js-only Discord bot. Use the Node.js runtime in Kravn; do not select the Python image.

## Startup settings

- **Language:** Node.js
- **Version:** Node.js 24 (Node.js 22 is also supported)
- **Main file:** leave blank to use `package.json`'s `main` field, or set it to `scripts/start.js`
- **Start command:** `npm start`
- **Repository:** `https://github.com/palabok13418/HSoCrack`
- **Branch:** `main`
- **GitHub token:** not required while the repository is public. If the repository is made private, use a fine-grained token restricted to `HSoCrack` with Contents read access for Kravn checkout, and set the same token as `GITHUB_RELEASE_TOKEN` in the private environment so the FFmpeg bootstrap can read the private release metadata and asset.

Kravn installs dependencies from `package.json` on the first start and when the package metadata changes. Do not upload `node_modules`; it will be installed on the host.

To keep the 1 GB disk limit usable, the default install excludes feature-only browser and ONNX runtimes. They remain available as explicit opt-ins: `npm run install:jupiter-browser` installs Lightpanda + Puppeteer for automated Jupiter checks; `npm run install:automix-runtime` installs ONNX Runtime for AutoMix; and `npm run install:voice-runtime` installs the voice recognizer binding. Do not install these unless you plan to use the corresponding feature. After the dependency update, run `npm run storage:trim` once to prune packages no longer in the manifest and clear npm's downloaded-package cache. It retains all declared runtime dependencies and does not remove HSoCrack data or configuration.

## Required environment

Upload the private environment file in the same root folder as `package.json` for the remaining settings, or use the private environment settings in the panel. HSoCrack automatically recognizes `.env`, `env`, and `HSoCrack-Kravn.env`. To choose another filename, set `DOTENV_CONFIG_PATH` to that path. Never commit the real bot token, GitHub read token, or private addon URL to GitHub.

**Already configured in your Kravn website:** keep `DISCORD_TOKEN` and `DISCORD_GUILD_ID` in the panel. Do not duplicate either value in the private environment file. HSoCrack reads these exact environment variable names at runtime. The panel must expose them to the Node.js process as `DISCORD_TOKEN` and `DISCORD_GUILD_ID`.

Set these remaining required values in the private environment file or panel:

```dotenv
DISCORD_VOICE_CHANNEL_ID=your_fixed_voice_channel_id
ADDON_MANIFEST_URL=your_private_addon_manifest_url
```

The remaining settings have defaults in `.env.example`. In particular, the BitChord party API and the announcement/manual channel IDs are already configured for this bot unless you override them.

Kravn's Startup token field can provide the bot token; make sure it maps to `DISCORD_TOKEN`.

## Minecraft Bedrock whitelist

Members sign in on the HSoCrack website to complete Discord membership and verified Xbox checks. The bot keeps the private weekly reminders and Discord/Xbox identity feed; there is no `/minecraft connect` command. A separate server-side Fabric connector applies Floodgate UUID whitelist changes locally; this avoids public RCON and does not require an extra JumpHosting port.

Keep these settings in Kravn:

```dotenv
MINECRAFT_LINKS_URL=https://hsocrack.vercel.app/minecraft/links
MINECRAFT_SYNC_TOKEN=<same-long-random-secret-as-Vercel>
MINECRAFT_REMINDER_TIMEZONE=America/Los_Angeles
MINECRAFT_REMINDER_HOUR=9
MC_SERVER_STATUS_ENABLED=false
```

Set the same `MINECRAFT_SYNC_TOKEN` in Vercel and Kravn. Generate a separate random token (at least 40 characters) for `MINECRAFT_AGENT_TOKEN`; configure that only in Vercel and the Fabric connector's local `config/hsocrack-connector.json`. Do not put the agent token in Kravn or GitHub. Vercel also needs its existing `DISCORD_OAUTH_CLIENT_SECRET`, `DISCORD_TOKEN`, and `DISCORD_GUILD_ID` values.

In the Discord Developer Portal, open **Applications → HSoCrack → Bot → Privileged Gateway Intents** and enable **Server Members Intent**. Update the bot to the latest `main` branch, install dependencies, and restart it. The bot's weekly private reminders remain on Monday at 9:00 AM Pacific by default.

## Fabric connector installation

The current downloadable connector targets Minecraft **1.21.11**, Fabric Loader **0.18.4+**, Fabric API **0.141.7+1.21.11**, and Java 21. The build is produced by the GitHub Actions workflow **Build HSoCrack Fabric connector**; download its artifact from the successful run. Confirm your server is actually running Minecraft 1.21.11 before installing this JAR.

1. Stop the JumpHosting server and back up `whitelist.json`.
2. Upload the connector JAR to `mods/` beside Geyser-Fabric and Floodgate-Fabric.
3. Start the server once to generate `config/hsocrack-connector.json`, then stop it.
4. Put the private Vercel `MINECRAFT_AGENT_TOKEN` into the config's `token` field. Keep the URL as `https://hsocrack.vercel.app/minecraft/agent/manifest`.
5. Restart the server and check the console for **Outbound HTTPS whitelist sync enabled**.

The mod polls every 60 seconds by default. It stores only the UUID/gamertag pairs it added in `config/hsocrack-connector-state.json`; pre-existing manually whitelisted players are not claimed or removed. A temporary manifest failure does not change the whitelist. The vanilla whitelist affects Java and Bedrock players, so keep required Java players added manually.

Do not enable `MC_SERVER_STATUS_ENABLED` yet; the separate MC Server Status feature remains held until the whitelist launch is verified.

## Web app listener

**Migration note:** The member web server still starts from `scripts/start.js` and exposes `/healthz` on Kravn's supplied `PORT` (`0.0.0.0`). Cloudflare now serves `/assets/*` and `/icons/*` from its static asset storage, while dynamic routes, OAuth, member APIs, and encrypted account data remain on Kravn temporarily. Keep the existing website environment variables and `data/webapp.json` intact until the Cloudflare D1 migration is verified. React, React DOM, VGPU, and esbuild have been removed from the root bot package; they are installed in the Cloudflare project for its asset build.

The standalone member web page starts from `scripts/start.js` before FFmpeg setup begins. Kravn supplies `PORT`; the app binds to `0.0.0.0` and exposes `/healthz` for a health check. Do not set a fixed port or bind to `127.0.0.1`. The web page now includes first-time Discord OAuth2 account linking. The Grades container displays grades retrieved by an on-demand private Jupiter Ed check. Members save their student ID/username, password, school name, city, and region code inside the encrypted per-member credential envelope. A check starts only after the member presses **Check grades now** in the Jupiter connection settings; no browser is launched on the member's device or during normal bot startup. Vercel connects to Cloudflare Browser Run through Puppeteer/CDP using the server-only `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN` environment variables. It attempts to read the first four course percentages and updates saved grades only when all four valid rows are found. CAPTCHA/MFA/verification prompts stop the attempt without bypassing them. When Jupiter does not display letter grades, HSoCrack estimates them from a conventional percentage scale. The dashboard no longer offers screenshot uploads or manual grade entry. Configure `DISCORD_OAUTH_CLIENT_SECRET` and `WEB_DISCORD_REDIRECT_URI` privately in Kravn. When fronting the site through the Cloudflare Worker in `cloudflare/`, also set `WEB_CLOUDFLARE_PROXY_SECRET` to the same randomly generated value as the Worker secret `HSOCRACK_PROXY_SECRET`. Generate at least 32 random bytes with `openssl rand -hex 32`; keep the value out of GitHub. The Worker validates the browser origin before proxying mutations and supplies the actual visitor IP through this authenticated channel. Register both Discord OAuth callbacks in the Discord application's OAuth2 Redirects list: `https://hsocrack.palabokmagtiis.workers.dev/` (Cloudflare, with trailing slash) and `https://7df9da61.bots.kravn.org` (direct Kravn fallback, without trailing slash). Keep `WEB_DISCORD_REDIRECT_URI` set to the Kravn fallback. Requests through the authenticated Cloudflare Worker use the exact Workers.dev callback for both authorization and token exchange. Keep the four original members in `WEB_ALLOWED_DISCORD_USER_IDS` (preferred) or the legacy `WEB_ALLOWED_DISCORD_USERNAMES`; do not remove them. Entry is granted when an account is on that original allowlist **or** holds role `1585749786731225138` in the configured `DISCORD_GUILD_ID`. Existing linked accounts do not bypass this check, and role-based sessions are rechecked; removing the role revokes access. `WEB_ACCESS_ROLE_ID` defaults to `1585749786731225138`. Accounts meeting neither condition are denied and receive persistent hashed IP and browser-profile device bans in the encrypted member store. The device token is a long-lived HttpOnly cookie, not a hardware fingerprint. Set `WEB_TRUST_PROXY=true` only after confirming Kravn overwrites `X-Forwarded-For` with the real visitor IP and the app port cannot be reached around that proxy; otherwise leave it `false` because a client-supplied forwarded header must not be trusted for bans. For Jupiter credential encryption, configure `WEB_CREDENTIAL_ENCRYPTION_KEY` as a private 64-character hexadecimal key generated with `openssl rand -hex 32`. For post-quantum member database encryption, separately configure `WEB_POST_QUANTUM_ENCRYPTION_SEED` as a private 128-character hexadecimal seed generated with `openssl rand -hex 64`. Keep both stable and backed up securely; never commit either key or store it beside user data. Also set `WEB_APPROVED_GREETING_NAMES` to a JSON object that maps each approved Discord username to the preferred name for the dashboard greeting, for example `{"discord_username":"Preferred Name","another_username":"Another Name"}`. Match the keys to the usernames in `WEB_ALLOWED_DISCORD_USERNAMES`; matching is case-insensitive. The greeting uses this approved name (or the neutral label `Member` until a mapping is configured), while the account menu continues to show the actual Discord display name and username. Keep the private Kravn environment variable `WEB_DISCORD_REDIRECT_URI=https://7df9da61.bots.kravn.org` without a trailing slash as the direct-origin fallback. The Cloudflare callback is separately registered as `https://hsocrack.palabokmagtiis.workers.dev/`, including its trailing slash. The app will continue adding its one-time `state` and PKCE values automatically. The original-member allowlist and role gate use OR logic: the account must satisfy at least one of them. The site now uses account-bound AES-256-GCM encryption for saved Jupiter credentials and ML-KEM-768/HKDF-SHA-512/AES-256-GCM post-quantum hybrid encryption for the complete member database. Existing plaintext or legacy AES database files migrate automatically after the PQ seed is configured. It also uses immutable Discord user-ID enrollment when `WEB_ALLOWED_DISCORD_USER_IDS` is populated, strict same-origin checks for mutations, POST-only logout, request limits, per-member API throttles, and additional browser security headers. Members can save or delete their encrypted Jupiter login from the Grades container. Automatic Jupiter data retrieval remains disabled until an authorized provider integration is available; the browser automation boundary is designed to use disposable workspaces when such an adapter is approved.

The login page keeps its original layout and styles; only the Discord login button uses Discord blue and the Discord logo. Its background uses the repository SVG at `assets/web/d8680b1c1576ecc8.svg`, served at `/assets/web/d8680b1c1576ecc8.svg`. The original dark gradient overlay is preserved. Email magic-link sign-in, passkeys, full profiles, and messaging are still being built.

## FFmpeg audio playback

On Linux, HSoCrack installs a checksum-pinned BtbN FFmpeg 9.1 static build at startup and verifies it with a SHA-256 check, the DASH demuxer, and a local PCM smoke test. The installer looks up the `ffmpeg-linux-x64` asset by the stable `hsocrack-ffmpeg-dash-v1` release tag each time, so replacing the release asset does not leave a stale hard-coded asset ID. This avoids the DNS-related SIGSEGV found with the John Van Sickle binary bundled by `ffmpeg-static` on some container hosts. Windows and macOS continue using `ffmpeg-static`. Keep `FFMPEG_PATH` blank unless you have uploaded or installed a separate FFmpeg executable. A `GITHUB_RELEASE_TOKEN` is needed only if the repository is private.

## Start with the low-resource profile

Kravn's free plan currently lists 384 MB RAM, 1 GB disk, and 30% of one CPU core. Start with these features disabled:

```dotenv
AUTOMIX_ENABLED=false
VOICE_COMMANDS_ENABLED=false
```

Music playback, the Discord slash commands, BitChord party hosting/relay, and the synced `/lyrics` command remain available. The synced lyric provider chain does not rely on the AutoMix ONNX model.

AutoMix uses local ONNX beat analysis and FFmpeg transition processing. Voice control uses a local Vosk ONNX model and the Node.js `sherpa-onnx-node` native binding. Both can add memory and CPU load. Enable them only after watching Kravn's resource monitor while the bot is actively playing music.

To enable voice control later, first run `npm run install:voice-runtime`, then download the Vosk model with `npm run model:download` and set `VOICE_COMMANDS_ENABLED=true`. To enable AutoMix, first run `npm run install:automix-runtime`, then set `AUTOMIX_ENABLED=true`. For automated Jupiter checks, run `npm run install:jupiter-browser`; screenshot import and manual grade entry do not need it. Restart the bot after changing environment variables.

## Deploy and verify

1. Link `https://github.com/palabok13418/HSoCrack` in Kravn's Startup tab, select branch `main`, and provide the private-repository GitHub token.
2. Add the required environment variables privately.
3. Select Node.js 24 and start the bot with `npm start`.
4. Confirm the console reports a Discord login and a connection to the configured voice channel.
5. Run `/status` in Discord. Confirm the bot version, voice connection, addon health, and playback status.

Run `npm test` and `npm run check` before pushing future changes. The GitHub workflow tests both Node.js 22 and 24.

## Important hosting notes

- Kravn pulls the selected Git branch when the bot restarts. Push updates to `main`, then restart the bot from the panel.
- Keep `.env`, tokens, private addon URLs, and party credentials out of GitHub.
- The former Discord Activity remains removed. The new lightweight member web server runs alongside the bot and binds to Kravn's `PORT`; authentication and messaging are still being implemented.
- If the bot restarts or is killed, check the Kravn RAM/CPU monitor before enabling optional ONNX features.
