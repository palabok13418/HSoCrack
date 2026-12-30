# Jupiter private browser service

The dashboard runs on Vercel and does not launch Chromium inside a serverless
function. Grade checks are delegated to a dedicated Render web service that
runs isolated, headless Chromium. The browser service does not connect to
Supabase and does not receive a Discord account ID.

## Deploy

1. Apply the updated Render Blueprint. It adds the `hsocrack-jupiter-browser`
   Docker web service from `jupiter-browser/Dockerfile`.
2. Set `JUPITER_BROWSER_SERVICE_SECRET` on the new Render service to a fresh
   64-character hexadecimal secret (generate one with `openssl rand -hex 32`).
3. In the Vercel project serving `hsocrack.vercel.app`, set:
   - `JUPITER_BROWSER_SERVICE_URL` to the new Render service's HTTPS origin.
   - `JUPITER_BROWSER_SERVICE_SECRET` to the exact same secret configured in
     Render.
4. Redeploy the Vercel project so the new environment variables are loaded.

The existing `WEB_CREDENTIAL_ENCRYPTION_KEY` remains on Vercel. Do not copy it
to Render. The browser service needs no Supabase credentials, Discord bot token,
or database access.

## Request and privacy model

- Only the signed `POST /v1/check` endpoint can start a browser job. The
  `GET /healthz` endpoint exposes only service health.
- Requests are HTTPS-only outside localhost tests and use an HMAC-SHA256
  signature over the timestamp, one-time nonce, method, path, and body digest.
  The browser service checks signatures in constant time, rejects stale
  timestamps and replayed nonces, limits request bodies, and serializes jobs.
- The Vercel backend decrypts one Discord account's credentials from its
  encrypted store and sends them directly to Render over TLS. Credentials and
  browser cookies are never sent to dashboard JavaScript or written to logs.
- Chromium creates an isolated browser context for each job and closes it
  before returning. No browser profile or cookies are persisted.
- Only class names, percentages, and letter grades are returned. CAPTCHA,
  multi-factor, and other provider verification challenges are surfaced to the
  user rather than bypassed.
- A failed check does not overwrite the last saved grades.

The service uses the existing Jupiter Ed login page and page structure. Jupiter
Ed may change that page; a changed login form or grade layout will fail closed
and require an adapter update rather than guessing at grades.
