# HSoCrack media pages

## Page structure

The dashboard keeps its existing Home view and adds Music, Games, and Movies routes in the top navigation. The Music page is a provider-backed catalogue shell with collection and artist detail renderers, local pinned/library state, a fixed mini-player, and an expanded-player surface. Games are loaded from `games/catalog.json`; Movies search is proxied through the authenticated HSoCrack API to Mus-API.

## Music connections and playback

Members do not enter developer keys or paste provider tokens into HSoCrack. Each provider's own sign-in flow authorizes the member's account and issues the user-scoped authorization HSoCrack needs. Each provider can be connected independently; there is no required sign-in order. Spotify uses OAuth Authorization Code with PKCE, Google uses OAuth for the member's YouTube account, and MusicKit obtains and manages the member's Apple Music User Token in the browser. The Apple Music API also requires an app-signed developer token; that is a HSoCrack application credential kept only on the backend, not a key the member supplies.

- **Spotify:** Authorization Code with PKCE, refresh-token renewal on the server, playlist/library reads and writes, recent listening history, personalized top tracks, playlist-track loading and playlist renaming. The Spotify Web Playback SDK is initialized in the browser; its playback capability requires an eligible Premium account. Spotify's general Recommendations endpoint is deprecated/restricted for many new applications, so HSoCrack uses the still-supported user's top items endpoint for its personalized shelf.
- **YouTube:** Google OAuth with PKCE and the YouTube Data API read-only scope for account-owned playlists. Content playback can use the official YouTube embedded player when the content is playable there. YouTube Music does not expose an official public API for direct Music CDN playback.
- **Apple Music:** MusicKit on the Web authorizes the subscriber in the browser and manages its Music User Token. HSoCrack signs short-lived Apple Music developer tokens on the server. The Music User Token is not uploaded to HSoCrack. The Music page uses Apple Music's library, recently played and Heavy Rotation catalogue methods where the user has authorized the library.

Spotify and Google refresh tokens are saved inside the member's encrypted web-account payload. Apple Music's Music User Token is also associated with that member's account after MusicKit authorization. The Supabase store seals the account payload with ML-KEM-768, HKDF-SHA-512, and AES-256-GCM before it leaves the backend. OAuth state and PKCE verifier records expire after ten minutes and are removed after callback. Users can disconnect each provider from the Connections panel.

Configure these environment variables on the HSoCrack backend:

| Provider | Environment variables | Callback / setup |
| --- | --- | --- |
| Spotify | `SPOTIFY_CLIENT_ID` | Register `https://hsocrack.vercel.app/auth/music/spotify/callback` as a redirect URI in the Spotify developer app. HSoCrack requests playlist read/edit, library read/write, recently played and Web Playback SDK scopes. |
| YouTube / Google | `YOUTUBE_CLIENT_ID`, `YOUTUBE_CLIENT_SECRET` | Register `https://hsocrack.vercel.app/auth/music/youtube/callback` as an authorized redirect URI in the Google OAuth client and enable YouTube Data API v3. |
| Apple Music | `APPLE_MUSIC_TEAM_ID`, `APPLE_MUSIC_KEY_ID`, `APPLE_MUSIC_PRIVATE_KEY` | Create a MusicKit key in the Apple Developer account. Store the complete private key on the backend; multiline PEM or literal `\\n` newlines are accepted. |

Optional `SPOTIFY_REDIRECT_URI`, `YOUTUBE_REDIRECT_URI`, and `GOOGLE_REDIRECT_URI` values can override the defaults, but must match the provider-console callback exactly. No provider client secret or signing key belongs in browser code.

The implementation deliberately does not accept `sp_dc`, `SAPISID`, or `__Secure-3PAPISID` browser cookies and does not extract private CDN stream URLs. Those cookies are browser sessions, not a supported authorization contract. Spotify Canvas availability is not promised because it is not exposed through the public playback API. Spotify artist pages list the artist profile and albums; the February 2026 platform update removed the former artist top-tracks endpoint, so HSoCrack does not call it.


## Audio preferences and AutoMix

`/api/audio/settings` reads and saves the signed-in account's quality preference, five EQ gain values, AutoMix toggles, playback options, and lyrics-provider order. Values are stored with the existing encrypted web-user record.

The existing AutoMix ONNX engine is a backend-side transition service used by HSoCrack's supported addon/Discord audio path, not a Web Audio processor for protected provider SDK streams. Its adaptive resource budget measures the backend host's available CPU and memory and selects 1–4 ONNX threads. The budget is re-evaluated before each serialized transition; when the selected thread count changes, the previous ONNX session is released and recreated with the new count. Browser `deviceMemory` or `hardwareConcurrency` values cannot safely change a remote Node process. The per-account AutoMix checkbox saves a preference but does not change the Discord bot's global server-level AutoMix setting or connect ONNX processing to the Spotify, Apple Music, or YouTube web players. The EQ and quality preferences are likewise persisted, but are not yet applied as DSP or provider-native format changes to protected SDK playback.

The Lyrics action in the Music player calls the authenticated `/api/music/lyrics` endpoint. It uses the saved Audio → Lyrics provider order and the existing HSoCrack timed-lyrics resolver. Active server-side adapters include lrc.red, PaxSenix, BiniLyrics, BetterLyrics (including the BetterLyrics Portato alias), LyricsPlus, Unison, AMLL TTML DB, Zarz, and LRCLIB. PaxSenix, AMLL TTML DB, and Zarz use public Apple Music catalog IDs; they do not require the member to connect Apple Music or provide an Apple Music developer token. If the playing track already carries an Apple Music ID, HSoCrack uses it directly; otherwise it resolves a candidate through Apple's public iTunes Search catalog and checks title, artist, and duration before requesting TTML. AMLL and Zarz JSON responses and PaxSenix raw TTML are normalized through the same parser. LRCLIB returns line-synchronized LRC timing, while TTML-backed sources may return finer-grained timing. Only provider-supplied word/syllable timestamps are used; line-only TTML is not upgraded with invented word timings. The player highlights and scrolls the active line in sync with playback.

The other requested provider names remain visible in the priority list but are not treated as working lyric-text APIs without a supported endpoint: Apple Music MusicKit exposes song metadata such as `hasLyrics`, not a general lyric-text endpoint; Spotify and YouTube's public playback/catalogue APIs do not return lyrics text; Genius offers song pages/annotations rather than the synchronized lyric API used here; LastWave is an Android app/project rather than a hosted endpoint; KuGou needs a separately supported adapter. Unsupported entries are skipped when the resolver builds its provider sequence.

HSoCrack does **not** overlay third-party synchronized lyrics while Spotify, Apple Music, or YouTube playback is active. Spotify's [Developer Policy](https://developer.spotify.com/policy) prohibits integrating Spotify streams with third-party lyric content and prohibits synchronizing recordings with visual media. Apple's [Developer Program License Agreement](https://developer.apple.com/support/terms/apple-developer-program-license-agreement/) prohibits synchronizing MusicKit Content with other content unless Apple explicitly permits it. For Apple Music, HSoCrack can show the catalog's `hasLyrics` availability flag, but cannot retrieve lyric text through the public MusicKit API. The synced-lyrics panel is therefore available for compatible BitChord/add-on sources only, subject to their own rights and terms.

## Games

Put each game and its static assets under `games/`, then add a catalogue entry to `games/catalog.json`. Paths are relative to the games folder and the client rejects absolute paths, parent traversal, and paths outside the same-origin games directory. The current catalogue is empty until you add your game files.

## Movies

The Movies UI calls `/api/movies/search`, which authenticates the signed-in HSoCrack user and proxies a bounded search request to Mus-API. It displays TMDB/IMDb metadata from Mus-API and sends availability discovery to JustWatch. It does not copy the legacy VidSrc/remote-proxy embedding path from Mus-API; that endpoint is intentionally not part of this dashboard surface.

The Mus-API origin can be overridden with `MUS_API_BASE_URL`; it must be HTTPS. The default is `https://mus-api.palabokmagtiis.workers.dev`.

## Remaining integration boundaries

Provider authorization and the initial playback adapters are implemented, but the provider applications still need to be configured with the environment variables and exact callback URLs above. Until those credentials are present on the deployed backend, the Connections panel correctly reports that a provider is not configured.

The following items remain intentionally separate from this first integration:

- **BitChord add-ons:** HSoCrack preserves its existing BitChord-compatible addon foundation. A user-managed, allowlisted add-on catalogue and enable/disable controls still need a dedicated integration step.
- **Audio processing:** the selected quality label and five-band EQ are saved preferences. The current protected Spotify, Apple Music, and YouTube player SDKs do not expose their underlying audio streams for arbitrary HSoCrack DSP, so the UI does not claim that EQ, normalization, gapless playback, or lossless/Atmos forcing is already applied.
- **Spotify Canvas:** Canvas is not exposed by the public Spotify Web Playback SDK/API used here.
- **Additional lyric sources:** Spotify, YouTube Music, Genius, LastWave and KuGou remain in the user-visible priority list but are skipped until a supported lyric-text adapter is available. Apple Music itself still does not expose a general public lyric-text endpoint; the AMLL, Zarz and PaxSenix adapters are independent third-party TTML sources indexed by Apple Music catalog ID.
- **Games:** the grid and secure same-origin launcher are ready, but `games/catalog.json` remains empty until game files and catalogue entries are added.

All provider client secrets, Google refresh tokens, Spotify refresh tokens and Apple Music signing keys remain server-side. HSoCrack never requests or stores `sp_dc`, `SAPISID`, or `__Secure-3PAPISID` browser-session cookies.


## Audio Player providers and local files

The Music page is presented as Audio Player and uses each provider's own sign-in and browser playback integration:

- **Apple Music:** MusicKit authorization and playback remain in the browser. The Music User Token is saved to the signed-in HSoCrack member's encrypted account record. The Apple Account password is never collected by HSoCrack.
- **Spotify:** OAuth Authorization Code with PKCE stores provider tokens in the member's encrypted account record. The Spotify Web Playback SDK runs as the player in the HSoCrack page.
- **YouTube Music:** Google OAuth links the member's YouTube account data and playlists. Playback is handed to the in-page YouTube player for playable video IDs; no direct YouTube Music audio-only stream adapter is included in this implementation.

The three upstream projects are credited as references, but are not embedded as desktop windows or bundled as player source code:

- [apple-music-rust](https://github.com/cheditx/apple-music-rust)
- [Mystify](https://github.com/Angelydapeely56/Mystify)
- [LastWave Desktop](https://github.com/Clash-Projects/LastWave-Desktop)

The .music format is reserved for HSoCrack-managed offline audio files. This implementation does not package protected subscription streams into downloadable files. The container can be used for member-owned or otherwise licensed audio imported into HSoCrack.
