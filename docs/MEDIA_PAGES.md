# HSoCrack media pages

## Page structure

The dashboard keeps its existing Home view and adds Music, Games, and Movies routes in the top navigation. The Music page is a provider-backed catalogue shell with collection and artist detail renderers, local pinned/library state, a fixed mini-player, and an expanded-player surface. Games are loaded from `games/catalog.json`; Movies search is proxied through the authenticated HSoCrack API to Mus-API.

## Music connections and playback

Each provider can be connected independently. Spotify uses a member-supplied `sp_dc` session cookie only for read-only library data and personalized top-track recommendations. YouTube Music is the web playback provider: the member can connect a signed-in YouTube Music session for catalogue search and matching, while the playback adapter tries the configured BitChord add-on chain first and falls back to the authenticated YouTube Music audio resolver when no add-on stream is available. YouTube Google OAuth can also provide account-owned playlist data when configured. MusicKit authorizes the member's Apple Music account in the browser. The Apple Music API requires an app-signed developer token, which is a HSoCrack application credential kept only on the backend, not a key the member supplies.

- **Spotify:** The member supplies their own `sp_dc` session cookie through the Account Center connection dialog. HSoCrack validates it server-side, stores it in that member's encrypted account record, and uses it only for saved tracks, saved albums, playlists, playlist contents, and the member's personalized top tracks. Spotify is read-only: no Spotify library or playlist edits, Spotify search, listening-history reads, Web Playback SDK, or Spotify playback are used.
- **YouTube Music:** A member-owned signed-in YouTube Music session is used for catalogue search and for matching tracks from Spotify library/recommendations to YouTube Music items. Playback tries the backend-configured BitChord add-on chain first. If a matching add-on source cannot be found or streamed, HSoCrack resolves a direct audio stream through the member's connected YouTube Music session and plays it through the same hidden HTML audio element. The Google OAuth path remains available for account-owned YouTube playlist data.
- **Apple Music:** MusicKit on the Web authorizes the subscriber in the browser and manages its Music User Token. HSoCrack signs short-lived Apple Music developer tokens on the server. The Music User Token is not uploaded to HSoCrack. The Music page uses Apple Music's library, recently played and Heavy Rotation catalogue methods where the user has authorized the library.

The Spotify `sp_dc` session cookie and YouTube Music session cookie are saved only in the member's encrypted web-account payload. Spotify's short-lived access token is acquired on the backend and held only in a short-lived in-memory cache; it is never returned to the browser or persisted as a provider token. Google OAuth refresh tokens and Apple Music's Music User Token are also associated with the member's encrypted account payload. The Supabase store seals the account payload with ML-KEM-768, HKDF-SHA-512, and AES-256-GCM before it leaves the backend. OAuth state and PKCE verifier records expire after ten minutes and are removed after callback. Users can disconnect each provider from the Connections panel.

Configure these environment variables on the HSoCrack backend:

| Provider | Environment variables | Callback / setup |
| --- | --- | --- |
| Spotify | No app client ID. Each member supplies their own `sp_dc` value in Account Center → Connections. | No OAuth callback is used. Treat `sp_dc` as a highly sensitive active session credential; never paste it into chat or logs. |
| YouTube / Google | `YOUTUBE_CLIENT_ID`, `YOUTUBE_CLIENT_SECRET` | Register `https://hsocrack.vercel.app/auth/music/youtube/callback` as an authorized redirect URI in the Google OAuth client and enable YouTube Data API v3. YouTube Music session connection is separate from this OAuth flow. |
| Apple Music | `APPLE_MUSIC_TEAM_ID`, `APPLE_MUSIC_KEY_ID`, `APPLE_MUSIC_PRIVATE_KEY` | Create a MusicKit key in the Apple Developer account. Store the complete private key on the backend; multiline PEM or literal `\\n` newlines are accepted. |
| BitChord add-ons | `ADDON_MANIFEST_URL`; optional `ADDON_FALLBACK_1_MANIFEST_URL`, `ADDON_FALLBACK_2_MANIFEST_URL`, `JAMENDO_CLIENT_ID`, `AUDIUS_RESTREAM_AUTHORIZED` | Configure these on the web backend (including Vercel) to enable add-on search and stream resolution for the Music page. These settings are separate from the bot's Render environment. |

Optional `YOUTUBE_REDIRECT_URI` and `GOOGLE_REDIRECT_URI` values can override the YouTube callback default, but must match the Google OAuth client. No provider client secret or signing key belongs in browser code.

Spotify's `sp_dc` value is accepted only for the member's read-only Spotify library and personalized top-track shelf. It is never used for Spotify playback or account changes. The YouTube Music session cookie is used only for YouTube Music search and track matching; HSoCrack does not extract private Google video-CDN media URLs. The BitChord add-on stream adapter accepts only server-resolved HTTP(S) URLs, and the browser attempts secure HTTPS playback before using the YouTube Music audio resolver fallback. Spotify Canvas is not used.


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

The Spotify library connection and YouTube Music + BitChord playback routing are implemented. Provider sessions and the playback add-ons still need their respective user connection and server-side configuration.

- **BitChord add-ons:** The web backend uses the configured primary and fallback manifests, plus optional permitted catalogue sources, through authenticated Music endpoints. These environment values must also be set on the Vercel web deployment; the Render bot environment is not automatically shared with Vercel. If no add-on manifest is configured or no stream can be resolved, the player falls back to `/api/music/youtube/resolve`, which resolves direct audio using the member's saved YouTube Music session.
- **Audio processing:** the selected quality label and five-band EQ are saved preferences. The player does not claim that EQ, normalization, gapless playback, or lossless/Atmos forcing is applied to protected provider playback.
- **Spotify playback and Canvas:** Spotify is not a playback provider in HSoCrack. Canvas and Spotify's playback SDK are not used.
- **Additional lyric sources:** Spotify, YouTube Music, Genius, LastWave and KuGou remain in the user-visible priority list but are skipped until a supported lyric-text adapter is available. Apple Music itself still does not expose a general public lyric-text endpoint; the AMLL, Zarz and PaxSenix adapters are independent third-party TTML sources indexed by Apple Music catalog ID.

All provider client secrets, Google refresh tokens, the Spotify short-lived access token, and Apple Music signing keys remain server-side. HSoCrack stores the member-supplied Spotify `sp_dc` value only in the encrypted account payload, never returns it to the browser after connection, and never logs it.

## Audio Player providers and local files

The Music page separates library/recommendation data from playback:

- **Apple Music:** MusicKit authorization and playback remain in the browser. The Music User Token is saved to the signed-in HSoCrack member's encrypted account record. The Apple Account password is never collected by HSoCrack.
- **Spotify:** A member's `sp_dc` session connection provides read-only saved tracks, albums, playlists, playlist contents, and personalized top tracks. Spotify is not used to play audio, alter saved music, edit playlists, search the full Spotify catalogue, or fetch listening history.
- **YouTube Music + BitChord:** YouTube Music is the playback provider and resolves the matching track. HSoCrack attempts a configured BitChord add-on stream first, then falls back to direct audio resolution through the member's YouTube Music session when the add-on path is unavailable.

The three upstream projects are credited as references, but are not embedded as desktop windows or bundled as player source code:

- [apple-music-rust](https://github.com/cheditx/apple-music-rust)
- [Mystify](https://github.com/Angelydapeely56/Mystify)
- [LastWave Desktop](https://github.com/Clash-Projects/LastWave-Desktop)

The .music format is reserved for HSoCrack-managed offline audio files. This implementation does not package protected subscription streams into downloadable files. The container can be used for member-owned or otherwise licensed audio imported into HSoCrack.
