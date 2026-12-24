# HSoCrack security

HSoCrack uses layered controls for the private member website. These controls reduce risk; they do not replace a professional security review, host hardening, backups, or incident response.

## Required deployment secrets

Configure these only in Kravn's private environment settings:

- `DISCORD_OAUTH_CLIENT_SECRET`
- `DISCORD_TOKEN`
- `WEB_CREDENTIAL_ENCRYPTION_KEY` — required before Jupiter credentials can be saved.

Generate a 256-bit credential-encryption key with:

```sh
openssl rand -hex 32
```

The key must remain stable across restarts and deployments. Store it separately from `data/webapp.json`; never commit it, paste it into issues, or include it in logs. Losing or rotating the key without re-encrypting the stored records makes saved Jupiter credentials and encrypted member data unrecoverable. Back up the key using the host's secure secret-management process. The same high-entropy master value is domain-separated to derive an independent AES-256-GCM key for the web account database.

## Account and session protections

- Discord OAuth uses one-time state, PKCE, server-side guild membership verification, and an enrollment allowlist for first-time accounts.
- Browser sessions use cryptographically random tokens; only SHA-256 token digests are persisted.
- Session cookies are HttpOnly, Secure, host-only, and SameSite=Lax (required for the Discord OAuth top-level callback). Short-lived OAuth state cookies remain SameSite=Lax so the provider callback can complete.
- Logout is POST-only and validates the request Origin or same-origin Fetch Metadata.
- Authenticated state-changing JSON APIs require a same-origin Origin check, JSON content type, and bounded request body.
- Grade and Jupiter endpoints scope data to the Discord ID resolved from the active server-side session. A caller cannot choose another account ID.

## Jupiter credential handling

- Credentials are encrypted with AES-256-GCM using a fresh random IV and the member's Discord ID as authenticated additional data.
- The username and password are never returned by an API and are not logged.
- The encryption envelope is stored on the member record; it is not plaintext.
- Disconnect clears the encrypted credential envelope and connection timestamp.
- The complete `data/webapp.json` account database (including grades, profile data, session records, and the encrypted Jupiter envelope) is AES-256-GCM encrypted when `WEB_CREDENTIAL_ENCRYPTION_KEY` is configured. A separate key is derived for database encryption using domain separation.
- Existing plaintext web account files are automatically migrated to the encrypted envelope on startup when the key is present. An encrypted store fails closed if the key is missing or incorrect; do not remove the key after migration.
- The credential vault key and derived database key are zeroized when the web server closes.
- Browser sessions expire after 12 hours of inactivity or 14 days absolute, whichever comes first.
- Automated Jupiter extraction is deliberately disabled until an authorized provider integration is supplied. Do not add undocumented scraping or bypass Jupiter access controls.
- The disposable browser-workspace helper creates a private temporary directory and removes it on success, failure, or timeout. Any future approved browser adapter must launch an isolated context, honour the supplied AbortSignal, avoid logging credentials/cookies, and close browser processes before returning.

## Browser and request protections

- Content Security Policy restricts scripts, workers, connections, images, fonts, frames, forms, and object embeds.
- Responses set HSTS, frame denial (except the separately configured Discord Activity policy), nosniff, no-referrer, restrictive Permissions Policy, COOP (`same-origin-allow-popups`), CORP (relaxed only for the Discord-embedded Activity), and other hardening headers.
- API mutations have per-member/IP rate limits. Authentication attempts are separately throttled.
- Same-origin checks compare against the actual Host header and do not trust client-supplied `X-Forwarded-Host` values.
- Discord Activity artwork URLs use short-lived, track-scoped media tickets rather than exposing the full Activity session bearer token.
- Activity artwork requests validate every HTTPS redirect hop and reject non-public IP literals, private hostnames, nonstandard ports, and unexpected media content types. DNS resolution is still delegated to the host resolver.
- Unexpected web request-handler exceptions return a generic error and do not log request URLs, headers, or bodies.
- The Node HTTP server should be exposed only through the trusted HTTPS reverse proxy supplied by the hosting provider.

## Operational notes

- If `WEB_CREDENTIAL_ENCRYPTION_KEY` is not configured, the web account store remains plaintext and Jupiter credential storage is unavailable. Configure the key in Kravn to enable both protections.
- The current rate-limit maps and Discord Activity sessions are process-local. If HSoCrack is ever scaled to multiple web instances, move rate-limit state and session-ticket validation to a shared atomic store before relying on it across instances.
- Activity media tickets remain bearer capabilities for up to two minutes and are scoped to one currently playing track; keep HTTPS enabled.
- Keep Kravn, Node.js, and dependencies patched. Review dependency changes and lockfile updates before deployment.
- Do not log request bodies, cookies, authorization headers, OAuth tokens, Jupiter passwords, or encryption keys.
- If a secret is exposed, rotate it in the hosting control panel and invalidate affected sessions/credentials as appropriate.
- Security tests live in `test/credential-vault.test.js`, `test/grades.test.js`, and `test/web-server.test.js`.
