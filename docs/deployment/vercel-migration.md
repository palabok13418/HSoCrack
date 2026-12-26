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

## Implementation status

- [x] Added the asynchronous Supabase-backed `WebStore` adapter. User payloads remain ML-KEM-768 hybrid-encrypted before persistence; raw session tokens and IP/device identifiers are stored only as SHA-256 digests.
- [x] Added optimistic revision checks for concurrent account updates and a database-locked session creation RPC that enforces the eight-session limit.
- [x] Converted web-route and Jupiter account-storage call sites to await the store contract. The existing file-backed `WebStore` remains available for the persistent-host deployment.
- [x] Applied the SQL migrations to the dedicated Supabase project.
- [ ] Add the Vercel Node.js function entry point and deployment configuration.
- [ ] Move security rate limits, activity sessions, and media-token state out of process-local maps so separate Vercel instances share authoritative state.
- [ ] Separate bot startup from web startup and retain the bot on a persistent Node.js host.
- [ ] Add a verified importer for existing encrypted file-backed accounts. Do not overwrite or discard the existing account file during cutover.
- [ ] Run the complete test suite and a staging sign-in/session test before configuring production Vercel environment variables.

## Cutover safety

This commit only establishes the database schema and records the architecture. It does **not** make the web application Vercel-ready, configure a Vercel project, set deployment secrets, or move the Discord bot. Do not deploy the Vercel app until the implementation stages above are complete and tested.
