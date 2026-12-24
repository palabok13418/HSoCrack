# HSoCrack security

HSoCrack uses layered controls for the private member website. These controls reduce risk; they do not replace a professional security review, host hardening, backups, or incident response.

## Required deployment secrets

Configure these only in Kravn's private environment settings:

- `DISCORD_OAUTH_CLIENT_SECRET`
- `DISCORD_TOKEN`
- `WEB_CREDENTIAL_ENCRYPTION_KEY` — required before Jupiter credentials can be saved.
- `WEB_POST_QUANTUM_ENCRYPTION_SEED` — required for ML-KEM-768 post-quantum protection of the complete web account database.

Generate the Jupiter credential key and independent post-quantum seed separately:

```sh
openssl rand -hex 32
openssl rand -hex 64
```

Keep both values private, stable across deployments, and outside the repository and data directory. Never paste them into issues or logs. Losing the Jupiter key makes saved Jupiter credentials unrecoverable. Losing the post-quantum seed makes the encrypted member database unrecoverable. Back up both through Kravn's secure secret-management process.

## Account and session protections

- Discord OAuth uses one-time state, PKCE, server-side guild membership verification, and an enrollment allowlist for first-time accounts. The configured root redirect is `https://7df9da61.bots.kravn.org` (no trailing slash); register it exactly in Discord Developer Portal and set the same value in Kravn's `WEB_DISCORD_REDIRECT_URI`. Prefer `WEB_ALLOWED_DISCORD_USER_IDS`; the legacy username allowlist is used only when the immutable ID list is empty.
- Browser sessions use cryptographically random tokens; only SHA-256 token digests are persisted.
- Each Discord account can hold at most eight active web sessions; creating a ninth evicts the least-recently-used session. The account menu's **Sign out all web sessions** action revokes every web session for that Discord ID.
- Session cookies are HttpOnly, Secure, host-only, and SameSite=Lax (required for the Discord OAuth top-level callback). Short-lived OAuth state cookies remain SameSite=Lax so the provider callback can complete.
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
- Jupiter username/password envelopes retain separate account-bound AES-256-GCM encryption under `WEB_CREDENTIAL_ENCRYPTION_KEY`.
- The credential vault and post-quantum key material are cleared when the web server closes.
- Browser sessions expire after 12 hours of inactivity or 14 days absolute, whichever comes first.
- Automated Jupiter extraction is deliberately disabled until an authorized provider integration is supplied. Do not add undocumented scraping or bypass Jupiter access controls.
- The disposable browser-workspace helper creates a private temporary directory and removes it on success, failure, or timeout. Any future approved browser adapter must launch an isolated context, honour the supplied AbortSignal, avoid logging credentials/cookies, and close browser processes before returning.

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

- Production startup now fails closed unless `WEB_POST_QUANTUM_ENCRYPTION_SEED` is configured; this prevents a production deployment from silently using plaintext or legacy-only account-store protection. Local development and explicitly injected test stores may still use the compatibility path. Configure the independent seed in Kravn before deploying. If `WEB_CREDENTIAL_ENCRYPTION_KEY` is missing, Jupiter credential storage is unavailable.
- The current rate-limit maps and Discord Activity sessions are process-local. Web session records are persisted in the encrypted account store, while Activity request windows are per-process. If HSoCrack is ever scaled to multiple web instances, move rate-limit state and Activity session-ticket validation to a shared atomic store before relying on it across instances.
- Activity media tickets remain bearer capabilities for up to two minutes and are scoped to one currently playing track; keep HTTPS enabled.
- Keep Kravn, Node.js, and dependencies patched. Dependabot checks npm dependencies and GitHub Actions weekly; CodeQL analyzes JavaScript/TypeScript on pushes to `main`.
- CI runs `npm audit --omit=dev --audit-level=high` against the installed dependency tree. The repository does not currently commit a dependency lockfile, so review dependency changes carefully.
- Do not log request bodies, cookies, authorization headers, OAuth tokens, Jupiter passwords, or encryption keys.
- If a secret is exposed, rotate it in the hosting control panel and invalidate affected sessions/credentials as appropriate.
- Security tests live in `test/credential-vault.test.js`, `test/grades.test.js`, and `test/web-server.test.js`.
