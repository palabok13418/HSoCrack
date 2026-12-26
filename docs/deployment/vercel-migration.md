# Vercel hosting migration

## Hosting decision

- **Vercel:** HSoCrack's web application and static web assets.
- **Supabase Postgres:** durable web-account, session, and access-ban storage.
- **Persistent Node.js host:** the Discord bot, voice connection, FFmpeg/audio pipeline, and bot playback state.

The Discord bot must remain a continuously running Node.js process. It must not be started from a Vercel Function.

## Database

The dedicated Supabase project is `HSoCrack` (project ref `xwtosaszqnluzvbcxfwk`, region `us-west-1`). The initial schema is in `supabase/migrations/20261226000000_initial_web_store.sql`.

The schema deliberately stores the user payload as an opaque JSONB encryption envelope. Application code must continue encrypting account payloads before writing them. Session tokens are never stored in plaintext; only their SHA-256 digests belong in the session table. IP and device ban values are also stored as digests.

All three tables have Row Level Security enabled and deny access to `anon` and `authenticated`. The web server must use a server-only Supabase credential; never ship a service-role key to browser code or commit it to Git.

## Required implementation stages

1. Implement an asynchronous Supabase-backed replacement for `WebStore`, preserving the existing post-quantum encryption envelope, session TTL/idle-touch behavior, eight-session cap, and access-ban semantics. Use database-side atomic operations where concurrent requests can race.
2. Make every web route and `JupiterAutomationService` call site await the store contract. Do not keep a process-local account/session cache as the source of truth.
3. Separate web startup from `scripts/start.js`; retain the latter as the persistent-host bot/web compatibility entry point until cutover is verified.
4. Add a Vercel Node.js function adapter for the existing HTTP request handler, plus explicit static-asset routing and security/cache headers. Keep per-request activity state and rate limits safe across function instances or move shared state to durable storage.
5. Add environment-variable validation and deployment documentation. Configure Vercel only after the database adapter and serverless behavior pass tests.
6. Migrate any existing encrypted file-backed accounts through an explicit, verified import path. Do not overwrite or discard the existing account file during cutover.

## Cutover safety

This commit only establishes the database schema and records the architecture. It does **not** make the web application Vercel-ready, configure a Vercel project, set deployment secrets, or move the Discord bot. Do not deploy the Vercel app until the implementation stages above are complete and tested.
