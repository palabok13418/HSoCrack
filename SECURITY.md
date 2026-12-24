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

The key must remain stable across restarts and deployments. Store it separately from `data/webapp.json`; never commit it, paste it into issues, or include it in logs. Losing or rotating the key without re-encrypting the stored records makes saved Jupiter credentials unrecoverable. Back up the key using the host's secure secret-management process.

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
- The key is loaded only from `WEB_CREDENTIAL_ENCRYPTION_KEY` and is zeroized when the web server closes.
- Automated Jupiter extraction is deliberately disabled until an authorized provider integration is supplied. Do not add undocumented scraping or bypass Jupiter access controls.
- The disposable browser-workspace helper creates a private temporary directory and removes it on success, failure, or timeout. Any future approved browser adapter must launch an isolated context, honour the supplied AbortSignal, avoid logging credentials/cookies, and close browser processes before returning.

## Browser and request protections

- Content Security Policy restricts scripts, workers, connections, images, fonts, frames, forms, and object embeds.
- Responses set HSTS, frame denial (except the separately configured Discord Activity policy), nosniff, no-referrer, restrictive Permissions Policy, COOP (`same-origin-allow-popups`), CORP (relaxed only for the Discord-embedded Activity), and other hardening headers.
- API mutations have per-member/IP rate limits. Authentication attempts are separately throttled.
- The Node HTTP server should be exposed only through the trusted HTTPS reverse proxy supplied by the hosting provider.

## Operational notes

- The current rate-limit maps are process-local. If HSoCrack is ever scaled to multiple web instances, move rate-limit state to a shared atomic store before relying on it across instances.
- Keep Kravn, Node.js, and dependencies patched. Review dependency changes and lockfile updates before deployment.
- Do not log request bodies, cookies, authorization headers, OAuth tokens, Jupiter passwords, or encryption keys.
- If a secret is exposed, rotate it in the hosting control panel and invalidate affected sessions/credentials as appropriate.
- Security tests live in `test/credential-vault.test.js`, `test/grades.test.js`, and `test/web-server.test.js`.
