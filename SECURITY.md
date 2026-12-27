# HSoCrack security

HSoCrack uses layered controls for the private member website. These controls reduce risk; they do not replace a professional security review, host hardening, backups, or incident response.

## Runtime security floor

- The supported Node.js ranges are pinned in `package.json` to the December 9, 2026 patched release floors: Node.js 22.24.0+, 24.24.0+, or 26.15.0+ (within the corresponding major line).
- The official December 9, 2026 Node.js security release fixed multiple high- and medium-severity issues affecting the 22.x, 24.x, and 26.x lines, including HTTP/2 resource-lifetime handling, TLS certificate authorization/hostname verification, and networking authorization. See the [official Node.js security release](https://nodejs.org/en/blog/vulnerability/december-2026-security-releases) for the complete CVE list and affected configurations.
- Do not rely on the previously documented CVE-2026-143945 / Node.js 26.15.1 claim. That claim was not present in the official December 9 advisory; the published release versions are 22.24.0, 24.24.0, and 26.15.0.
- The Dockerfile uses the Node.js 24 Bookworm slim image tag. Rebuild with `--pull` and redeploy regularly so the image receives current Node.js and OS security updates. Verify the actual deployed runtime with `node --version`; the `engines` field does not itself upgrade a hosting runtime.

## Required deployment secrets

Configure these only in the hosting provider's private Environment settings or another private secret manager:

- `DISCORD_OAUTH_CLIENT_SECRET`
- `DISCORD_TOKEN`
- `WEB_CREDENTIAL_ENCRYPTION_KEY` — required before Jupiter credentials can be saved.
- `WEB_POST_QUANTUM_ENCRYPTION_SEED` — required for ML-KEM-768 post-quantum protection of the complete web account database.

Generate the Jupiter credential key and independent post-quantum seed separately:

```sh
openssl rand -hex 32
openssl rand -hex 64
```

Keep both values private, stable across deployments, and outside the repository and data directory. Never paste them into issues or logs. Losing the Jupiter key makes saved Jupiter credentials unrecoverable. Losing the post-quantum seed makes the encrypted member database unrecoverable. Back up both through the host's secure secret-management process.

## Account and session protections

- Discord OAuth uses one-time state, PKCE, server-side guild membership verification, and an enrollment allowlist for first-time accounts. The direct-host redirect uses the host's external URL (or an explicit `WEB_DISCORD_REDIRECT_URI` override); register that URL in Discord Developer Portal when direct-host login is enabled. The Cloudflare callback remains `https://hsocrack.palabokmagtiis.workers.dev/` with its trailing slash. Prefer `WEB_ALLOWED_DISCORD_USER_IDS`; the legacy username allowlist is used only when the immutable ID list is empty.
- Browser sessions use cryptographically random tokens; only SHA-256 token digests are persisted.
- Each Discord account can hold at most eight active web sessions; creating a ninth evicts the least-recently-used session. The account menu's **Sign out all web sessions** action revokes every web session for that Discord ID.
- Session and OAuth cookies are HttpOnly, Secure, host-only, and SameSite=None to support the separately hosted Pages frontend/API deployment and embedded Discord Activity contexts. Because SameSite=None permits cross-site cookie sending, all authenticated state-changing endpoints must retain strict Origin/Fetch Metadata validation and appropriate request-method/content-type checks. Do not move session tokens into browser storage.
- Logout is POST-only and validates the request Origin or same-origin Fetch Metadata.
- Authenticated state-changing JSON APIs require a same-origin Origin check, JSON content type, and bounded request body. Declared oversized bodies are rejected before buffering; JSON must be valid UTF-8 and a JSON object. Request targets are capped at 8 KiB.
- Grade and Jupiter endpoints scope data to the Discord ID resolved from the active server-side session. A caller cannot choose another account ID.

## Jupiter credential handling

- Credentials are encrypted with AES-256-GCM using a fresh random IV and the member's Discord ID as authenticated additional data.
- The username and password are never returned by an API and are not logged.
- The encryption envelope is stored on the member record; it is not plaintext.
- Disconnect clears the encrypted credential envelope and connection timestamp.
- The complete `data/webapp.json` account database (grades, profile data, session records, and Jupiter credential envelopes) uses ML-KEM-768 key encapsulation, HKDF-SHA-512 key derivation, and AES-256-GCM authenticated encryption when `WEB_POST_QUANTUM_ENCRYPTION_SEED` is configured.
- Node.js 24.15+ uses the native OpenSSL ML-KEM-768 implementation. Node.js 22 and Node.js 24.12-24.14 use the pinned `@noble/post-quantum` compatibility implementation. The fallback package is not independently audited and does not claim constant-time JavaScript execution; use the native Node 24.15+ provider for the preferred production path.
- Existing plaintext and legacy AES-encrypted account files are automatically migrated to the post-quantum envelope when the new seed is configured. A post-quantum encrypted store fails closed if the seed is missing or incorrect; do not remove or rotate the seed without a migration.
- Jupiter login details (student ID/username, password, school name, city, and region code) are encrypted together in an account-bound AES-256-GCM envelope under `WEB_CREDENTIAL_ENCRYPTION_KEY`.
- The Jupiter checker launches Lightpanda only after a signed-in member explicitly selects **Check grades now**. It uses a fresh browser context and closes the context and browser runtime after each check; the music bot does not launch a browser at startup.
- The checker accepts only the Jupiter login host and a same-domain credential form action. Unexpected top-level redirects or credential form destinations stop the run.
- At most one Jupiter browser check runs at a time in the HSoCrack process. The check endpoint is same-origin POST-only and limited to three attempts per five minutes per member/IP.
- Each check gets a mode-0700 temporary workspace that is removed after success, failure, or timeout. The browser adapter honours AbortSignal, does not persist a browser profile, and does not log credentials, cookies, or page content.
- CAPTCHA, MFA, verification codes, and other Jupiter access controls are not bypassed. A challenge stops the check and leaves previously saved grades unchanged.
- The checker reads up to four course percentages. When Jupiter does not expose a letter grade, HSoCrack estimates one from a conventional percentage scale and flags it for review. Screenshot OCR and manual grade editing remain available.
- The credential vault and post-quantum key material are cleared when the web server closes.
- Browser sessions expire after 12 hours of inactivity or 14 days absolute, whichever comes first.

## Browser and request protections

- Content Security Policy restricts scripts, workers, connections, images, fonts, frames, forms, and object embeds.
- Responses set HSTS, frame denial (except the separately configured Discord Activity policy), nosniff, no-referrer, restrictive Permissions Policy, COOP (`same-origin-allow-popups`), CORP (relaxed only for the Discord-embedded Activity), and other hardening headers.
- API mutations have per-member/IP rate limits. Authentication attempts are separately throttled.
- Discord Activity playback polling is limited to 15 requests per 10 seconds per Activity session, above the Activity's normal one-request-per-second polling rate.
- Same-origin checks compare against the actual Host header and do not trust client-supplied `X-Forwarded-Host` values.
- Discord Activity artwork URLs use short-lived, track-scoped media tickets rather than exposing the full Activity session bearer token.
- Activity artwork requests validate every HTTPS redirect hop and reject non-public IP literals, private hostnames, nonstandard ports, and unexpected media content types. DNS resolution is still delegated to the host resolver.
- Unexpected web request-handler exceptions return a generic error and do not log request URLs, headers, or bodies.
- The Node HTTP server should be exposed only through the trusted HTTPS reverse proxy supplied by the hosting provider.

## Operational notes

- Production startup now fails closed unless `WEB_POST_QUANTUM_ENCRYPTION_SEED` is configured; this prevents a production deployment from silently using plaintext or legacy-only account-store protection. Local development and explicitly injected test stores may still use the compatibility path. Configure the independent seed in the host's secure secret manager. If `WEB_CREDENTIAL_ENCRYPTION_KEY` is missing, Jupiter credential storage is unavailable.
- The current rate-limit maps and Discord Activity sessions are process-local. Web session records are persisted in the encrypted account store, while Activity request windows are per-process. If HSoCrack is ever scaled to multiple web instances, move rate-limit state and Activity session-ticket validation to a shared atomic store before relying on it across instances.
- Activity media tickets remain bearer capabilities for up to two minutes and are scoped to one currently playing track; keep HTTPS enabled.
- Keep the hosting image, Node.js, and dependencies patched. Dependabot checks npm dependencies and GitHub Actions weekly; CodeQL analyzes JavaScript/TypeScript on pushes to `main`.
- CI runs `npm audit --omit=dev --audit-level=high` against the installed dependency tree. The repository does not currently commit a dependency lockfile, so review dependency changes carefully.
- Do not log request bodies, cookies, authorization headers, OAuth tokens, Jupiter passwords, or encryption keys.
- If a secret is exposed, rotate it in the hosting control panel and invalidate affected sessions/credentials as appropriate.
- Security tests live in `test/credential-vault.test.js`, `test/grades.test.js`, and `test/web-server.test.js`.
