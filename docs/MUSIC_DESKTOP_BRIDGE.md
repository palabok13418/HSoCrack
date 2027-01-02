# Native music player integration

## Decision

Treat the three linked repositories as **local playback engines** that HSoCrack controls, not as JavaScript libraries that can be imported into GitHub Pages. Their windows, audio devices, account sessions, and provider access stay on the member's computer. The HSoCrack website remains the catalogue and control surface.

The Vercel backend must not launch desktop binaries, stream a member's protected provider audio, or receive provider passwords, cookies, refresh tokens, or Music User Tokens.

## What each upstream project already provides

### Apple Music — apple-music-rust

The project already has an opt-in local-control protocol. On Windows it uses a same-user named pipe; on Linux and macOS it uses a same-user Unix socket. Its documented protocol currently reports the current song and favourite state, and supports:

- setting the current song as a favourite;
- listing playlists;
- starting a playlist.

It does **not** currently expose play/pause, next/previous, seek, shuffle/repeat, queue editing, or a complete player snapshot over that protocol. Those commands and the matching state fields need to be added to the Apple client before HSoCrack can provide full remote playback control. Keep the named-pipe/socket owner checks and the opt-in setting.

### Spotify — Mystify

Mystify's extension host already exposes a substantial native API to its own extensions. The player API includes live playback state, play/pause, next/previous, seek, volume/mute, shuffle/repeat, favourites, and URI playback. The extension bridge also contains Spotify library, playlist, and catalogue operations.

That JavaScript API is sandboxed inside Mystify; it is not a website API and cannot be called directly from HSoCrack. Add a narrowly scoped local companion transport to Mystify and map its requests to the existing player and extension-bridge operations. Do not expose the Spotify session or credentials to the extension or the website.

### YouTube Music — LastWave Desktop

LastWave already includes an opt-in HTTPS companion with pairing and bearer-token authentication. Its current API includes:

- player state and queue snapshots;
- track search and suggestions;
- play, pause, next, previous, seek, volume, shuffle, and repeat;
- queue replacement, selection, and add-to-queue;
- optional library export/synchronization behind a separate user preference.

The companion restricts requests to the selected local network and requires pairing. HSoCrack should adapt this existing interface rather than inventing a second unauthenticated control route.

## HSoCrack architecture

Build a small **HSoCrack Desktop Companion** as a separate Tauri application. It is the local adapter and pairing surface; it does not replace the three provider players or copy their audio engines into the website.

1. The companion detects the supported installed/running players and connects to each provider using its native local-control interface.
2. The user pairs HSoCrack with the companion using a short-lived one-time code. Pairing is revocable.
3. The HSoCrack dashboard running inside the companion's trusted WebView calls the companion through Tauri IPC. This avoids asking a normal browser page to connect to an arbitrary localhost HTTP service or accept a self-signed local certificate.
4. The companion normalizes provider state, catalogue rows, queues, and transport commands into one HSoCrack player contract. The native provider still performs the actual playback on the user's device.
5. The existing browser-only MusicKit, Spotify Web Playback SDK, and official YouTube embedded-player paths remain available when the user opens HSoCrack in an ordinary browser without the desktop companion.

### Normalized player contract

Each provider adapter should implement the same operations:

- status: linked/running state, account display name where available, current track, duration, position, playing/buffering, shuffle/repeat, and capabilities;
- search: tracks, albums, artists, and playlists supported by that provider;
- play: play a track, album, or playlist;
- transport: play, pause, next, previous, seek, volume, shuffle, repeat;
- queue: read, add, remove, reorder, and play a queue item when the provider supports it;
- library: read and mutate saved tracks/playlists only where the provider API supports it.

The UI must hide unsupported controls rather than show controls that silently do nothing. Poll or subscribe to provider state changes, and mark a provider unavailable when its desktop process exits.

## Account Center and source selection

Account Center → Connections should distinguish browser authorizations from locally paired desktop players. A local player is selectable only while the companion has paired with it and reports it available. Account Center → Audio then lists the connected providers; changing the source changes the active adapter in the Music page.

A provider disconnect/revoke action must revoke the HSoCrack pairing and clear only HSoCrack's local pairing record. It must not sign the member out of the provider's own application.

## Security and distribution

- Keep Apple Music and Mystify IPC owner-scoped and local-only. Keep LastWave's pairing, TLS, and network checks.
- Never upload native provider tokens or raw local IPC messages to Vercel.
- Do not create a public, unauthenticated localhost HTTP endpoint. Do not allow arbitrary origins, file paths, or shell commands through the bridge.
- Require explicit member pairing and a visible disconnect/revoke control.
- Initially have members install the providers from their official releases. Do not bundle, statically link, or silently redistribute their desktop executables from the HSoCrack website.
- Preserve each provider's license and third-party notices in its own repository. In particular, the Apple project identifies AGPL-3.0-covered authentication modules, and LastWave Desktop is GPL-3.0. Mystify's repository declares MIT. Any future redistribution or code-level integration must be reviewed against the exact modules and their third-party licenses.

## Delivery order

1. Add the HSoCrack Desktop Companion shell, pairing UI, provider detection, and normalized adapter interface.
2. Integrate LastWave first, because it already has the most complete authenticated companion API.
3. Extend Mystify with the local companion transport over its existing player and library APIs.
4. Extend apple-music-rust's existing local-control protocol with full transport, queue, and now-playing state.
5. Wire the Audio source selector and Music player to the companion contract; retain web playback as the fallback when the companion is not installed.

## Acceptance criteria

A member can pair each installed desktop player without pasting provider secrets into HSoCrack; see only available paired sources in Audio; play, pause, seek, skip, and view now-playing state from the Music page; disconnect a local player without signing out of its native app; and continue using browser playback when the companion is absent.
