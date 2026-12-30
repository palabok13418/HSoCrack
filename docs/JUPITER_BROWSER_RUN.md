# Jupiter Ed Browser Run setup

HSoCrack uses Cloudflare Browser Run for private Jupiter Ed grade checks. The browser is hosted by Cloudflare; Vercel keeps the Jupiter credential vault and calls Browser Run through Puppeteer's Chrome DevTools Protocol client.

## Cloudflare setup

1. Sign in to the Cloudflare account that owns the existing HSoCrack Worker.
2. Copy the account ID from the account overview.
3. Create an account API token with the **Browser Run - Edit** permission. Scope it to the HSoCrack account and do not grant unrelated permissions.
4. Keep the token private. Do not add it to GitHub, the browser frontend, Render, or a public Worker variable.

## Vercel environment variables

Add these variables to the HSoCrack Vercel project for Production (and Preview only if testing there):

- `CLOUDFLARE_ACCOUNT_ID`: the 32-character Cloudflare account ID.
- `CLOUDFLARE_API_TOKEN`: the API token with Browser Run - Edit permission.

Redeploy Vercel after saving the variables. The existing `WEB_CREDENTIAL_ENCRYPTION_KEY` and post-quantum account-store settings stay on Vercel; do not move them to Cloudflare.

## Render cleanup

The Render Blueprint contains only the existing `hsocrack` Discord bot service. If an earlier sync already created `hsocrack-jupiter-browser`, it is obsolete and can be deleted. Do not delete or modify `hsocrack`.

The old `JUPITER_BROWSER_SERVICE_URL` and `JUPITER_BROWSER_SERVICE_SECRET` variables are no longer used by this integration.

## Free-plan limits

Cloudflare's published Workers Free allowance for Browser Run is 10 browser minutes per day and up to 3 concurrent Browser Sessions. Browser time is shared across Browser Run methods. Monitor usage in the Cloudflare dashboard; requests can be rejected when the daily browser-time or concurrency limit is reached.

## Privacy and failure behavior

- Jupiter credentials are decrypted server-side for an individual check and sent only over the authenticated Vercel-to-Cloudflare HTTPS/WebSocket connection.
- Credentials and browser cookies are not returned to the dashboard or written to logs.
- Each check uses a fresh isolated browser context and closes the Browser Run session afterward.
- CAPTCHA, MFA, and other verification challenges are not bypassed.
- A failed or incomplete check does not overwrite the last saved grades.
