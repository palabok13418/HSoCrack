# HSoCrack media pages

## Page structure

The dashboard keeps its existing Home view and adds Music, Games, and Movies routes in the top navigation. The Music page is a provider-backed catalogue shell with collection and artist detail renderers, local pinned/library state, a fixed mini-player, and an expanded-player surface. Games are loaded from `games/catalog.json`; Movies search is proxied through the authenticated HSoCrack API to Mus-API.

## Music connections and playback

The Connections panel is the place for future YouTube Music, Spotify, and Apple Music authorizations. This branch deliberately does not accept `sp_dc`, `SAPISID`, or `__Secure-3PAPISID` browser cookies as account credentials and does not extract private CDN stream URLs. Those cookies are browser sessions, not a stable public authorization contract. Use provider-supported authorization instead:

- Apple Music: MusicKit on the Web with a server-signed Apple Music developer token; MusicKit handles the Music User Token after the user authorizes.
- Spotify: OAuth authorization and refresh tokens. The Web Playback SDK requires a suitable Spotify Premium account for playback; playlists and library data require the relevant OAuth scopes.
- YouTube: Google OAuth for supported YouTube APIs and an official embedded YouTube player where the selected content is playable. YouTube Music does not provide an official public web playback API for direct CDN streaming.

Provider OAuth is not yet wired to HSoCrack in this first UI/API slice. The Connections panel labels this accurately; no connect button claims success until OAuth credentials and callback routes exist. Spotify Canvas data is not promised by the public Spotify playback surface.

## Audio preferences and AutoMix

`/api/audio/settings` reads and saves the signed-in account's quality preference, five EQ gain values, AutoMix toggles, playback options, and lyrics-provider order. Values are stored with the existing encrypted web-user record.

The AutoMix ONNX model is currently run by the HSoCrack backend process, not in the user's browser. The adaptive budget therefore measures the backend host's CPU and memory headroom to select 1–4 ONNX threads. Browser `deviceMemory` or `hardwareConcurrency` values cannot safely change a remote Node process. The EQ and quality preferences are persisted now; actual DSP and provider format selection require the later authorized playback pipeline.

The lyrics-order setting preserves the requested priority list. Existing lyric services/adapters remain unchanged; adapters such as LastWave (an Android app/project rather than a hosted web endpoint) must be integrated through a real supported API before they can be queried.

## Games

Put each game and its static assets under `games/`, then add a catalogue entry to `games/catalog.json`. Paths are relative to the games folder and the client rejects absolute paths, parent traversal, and paths outside the same-origin games directory. The current catalogue is empty until you add your game files.

## Movies

The Movies UI calls `/api/movies/search`, which authenticates the signed-in HSoCrack user and proxies a bounded search request to Mus-API. It displays TMDB/IMDb metadata from Mus-API and sends availability discovery to JustWatch. It does not copy the legacy VidSrc/remote-proxy embedding path from Mus-API; that endpoint is intentionally not part of this dashboard surface.

The Mus-API origin can be overridden with `MUS_API_BASE_URL`; it must be HTTPS. The default is `https://mus-api.palabokmagtiis.workers.dev`.

## Remaining provider work

The next integration phase needs provider developer credentials, registered callback URLs, and provider-specific authorization handling. Keep all client secrets server-side, encrypt refresh tokens through the existing vault, refresh tokens server-side, and never ask users to paste session cookies into Account Center. The BitChord addon protocol client already exists in HSoCrack; expose a user-managed allowlisted addon catalogue in a separate integration step.
