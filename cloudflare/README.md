# HSoCrack Cloudflare edge deployment

This directory is a lightweight Cloudflare Worker front door for the HSoCrack Node.js web app on the active host.

The member dashboard's dynamic routes, OAuth, sessions, encrypted member storage, and APIs remain on the active Node.js backend. Public `/assets/*` files are copied into the Worker Static Assets directory and served from Cloudflare; missing assets fall back to the active backend so the transition remains backward-compatible. The Worker does not attempt to run the Discord bot, FFmpeg, ONNX, or the Node HTTP server inside the Cloudflare runtime.

## Cloudflare build settings

The supplied deployment log is from **Workers Builds**: it executes `npx wrangler deploy`. It is not a Pages static-site build. Wrangler failed because the repository had neither a Worker entrypoint nor a static-assets directory configured. Both are now explicit: the root `wrangler.jsonc` points at `cloudflare/worker.js`, and `cloudflare/wrangler.jsonc` is the optimized isolated-project config.

Before deployment, the Worker copies the repository's public `assets/` tree into `cloudflare/public/assets/` using `npm run build:assets`. The generated directory is a deployment artifact and is not committed. The build first bundles the supplied React background effects using dependencies installed only in this Cloudflare project, then stages the website's `assets/` tree and the ten required SVG icons. The Worker serves `/assets/*` and `/icons/*` directly from Cloudflare and falls back to the active backend for any asset not present yet.

Configure the connected Worker in **Cloudflare Dashboard → Workers & Pages → HSoCrack → Settings → Build** with these exact values:

- **Git repository:** `palabok13418/HSoCrack`
- **Branch:** `main`
- **Root directory:** `cloudflare` (important: do not leave this blank or set it to `/`)
- **Build command:** `npm run build:assets`
- **Deploy command:** `npx wrangler deploy`
- **Build watch paths / path includes**, when available: `cloudflare/**`, `assets/**`, and `src/web/backgrounds/**`

The root directory is the key correction: Workers Builds runs dependency installation, the build command, and the deploy command from that project directory. With `cloudflare` selected, it installs the Cloudflare package dependencies (Wrangler, React, esbuild, VGPU, and the icon package), not the root bot package (Discord.js, FFmpeg, and the music stack). The build command creates `cloudflare/public/` before Wrangler deploys the assets defined in `cloudflare/wrangler.jsonc`. Do not use the repository-root `wrangler.jsonc` for this Worker.

**Do not use the previous settings** (blank root directory, blank build command, `npx wrangler deploy` as the only step). Those settings caused the provided log: Cloudflare installed the bot's root package and Wrangler then failed because `cloudflare/public` had not been generated. The root bot package no longer installs React, React DOM, VGPU, or esbuild; keep future dashboard build dependencies in this Cloudflare project rather than adding them back to the active backend.

## Configure the active backend origin

After creating the active backend service (Render, DeployVera or Belmo), copy its HTTPS origin. In Cloudflare → Workers & Pages → HSoCrack → Settings → Variables and Secrets, add a plain-text variable named `BACKEND_ORIGIN` with that exact origin and no route path or query string. The Worker refuses to proxy dynamic requests until this value is configured. The backend host is intentionally not hard-coded in this repository.

## Configure the shared secret

Generate a secret with at least 32 random bytes:

```bash
openssl rand -hex 32
```

Set the exact same value in both places:

1. In the Cloudflare Worker project, add a secret named `HSOCRACK_PROXY_SECRET`. From this directory, this command also works:

   ```bash
   npx wrangler secret put HSOCRACK_PROXY_SECRET
   ```

2. In the active host's private Environment settings, set:

   ```dotenv
   WEB_CLOUDFLARE_PROXY_SECRET=the_same_secret_value
   ```

Do not put the secret in `wrangler.jsonc`, `vars`, or GitHub. The Worker refuses to proxy requests until its secret is configured. The HSoCrack app trusts the forwarded visitor IP and public origin only when this secret matches.

## Discord OAuth callback

The public Cloudflare Worker URL supplied for HSoCrack is exactly:

```text
https://hsocrack.palabokmagtiis.workers.dev/
```

Register that exact URL, **including the trailing slash**, in Discord Developer Portal → HSoCrack application → OAuth2 → Redirects. Do not substitute a `pages.dev` hostname or omit the slash.

The Cloudflare sign-in flow uses the following authorization URL as its base, exactly as supplied:

```text
https://discord.com/oauth2/authorize?client_id=1582977609359294616&response_type=code&redirect_uri=https%3A%2F%2Fhsocrack.palabokmagtiis.workers.dev%2F&scope=identify+email
```

The login button intentionally opens the app's `/auth/discord` route, which adds one-time `state` and PKCE parameters to this same request. Those parameters protect the OAuth callback and authorization-code exchange; do not replace the route with an unprotected static link.

On Render, `RENDER_EXTERNAL_URL` is the direct-origin fallback. On DeployVera and Belmo, set `WEB_DISCORD_REDIRECT_URI` to the exact service HTTPS origin only when direct-host login is required. Cloudflare-fronted login continues to use the fixed Workers.dev callback.

When requests arrive through the authenticated Cloudflare Worker, the active backend uses the validated `https://hsocrack.palabokmagtiis.workers.dev/` callback for both the Discord authorization request and the OAuth token exchange. The Worker-origin check is pinned to this supplied Workers.dev hostname and refuses other forwarded origins. Register the active provider's actual service URL in Discord only if direct access to that hostname should also support login.
## Verify

After deploying and configuring the secret:

- `GET /healthz` should return `{"ok":true,"service":"hsocrack-web"}`.
- Opening the public hostname should show the existing HSoCrack login page.
- Complete a Discord sign-in and verify that the browser remains on the Cloudflare hostname after the callback.
- Test dashboard APIs and logout. Same-origin mutations are allowed; cross-origin mutations are rejected at the edge.

The Worker streams request and response bodies and does not cache authenticated HTML or API responses. Static asset caching continues to follow the cache headers sent by the active backend app.
