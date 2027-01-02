# HSoCrack Audio Player

The Music experience is part of the HSoCrack website. Spotify supplies read-only library and personalized recommendation data; YouTube Music is the playback provider, with BitChord add-ons tried before the official YouTube player fallback. Apple Music remains a separate catalogue/playback connection. There is no separate desktop-launcher screen.

## Provider authorization

Each provider has its own independent Connect action:

- Apple Music uses MusicKit on the Web. After authorization, the Music User Token is associated with the signed-in HSoCrack account.
- Spotify asks the member for their own `sp_dc` session cookie. HSoCrack validates it server-side and stores it only in that member's encrypted account record. This connection is read-only and is limited to saved library data, playlist contents, and personalized top-track recommendations. The cookie is a sensitive active session credential; members should never paste it into chat or logs.
- YouTube Music accepts the member's signed-in YouTube Music session for catalogue search and track matching. Google OAuth is separately used for account-owned YouTube playlist data where configured.

The Account Center connection overlay explains each provider's role. HSoCrack never asks for provider passwords.

## Playback

The in-page player keeps Apple Music playback in MusicKit. Spotify is never a playback source: a Spotify library/recommendation track is matched to a YouTube Music item, then the backend tries the configured BitChord add-on chain and returns a stream URL for the browser audio element. If add-on search or stream resolution fails, HSoCrack falls back to the official YouTube IFrame player for playable video IDs. The three native desktop projects are credited as references; HSoCrack does not embed their native windows or bundle their desktop source code:

- [cheditx/apple-music-rust](https://github.com/cheditx/apple-music-rust)
- [Angelydapeely56/Mystify](https://github.com/Angelydapeely56/Mystify)
- [Clash-Projects/LastWave-Desktop](https://github.com/Clash-Projects/LastWave-Desktop)

## Account security

The Spotify `sp_dc` session cookie and YouTube Music session cookie are associated with the member's Discord account record. Spotify's short-lived access token is requested on the backend and kept only in a short-lived in-memory cache; there is no Spotify browser-token endpoint or Spotify Web Playback SDK. The Supabase web store encrypts the complete account payload with ML-KEM-768, HKDF-SHA-512, and AES-256-GCM before persisting it. Connection-status responses never expose provider session credentials or access tokens.

This is layered protection, not a guarantee that the system can never be compromised. Keep the Supabase server secret and WEB_POST_QUANTUM_ENCRYPTION_SEED private and backed up.

## Offline files

The .music format is intended for HSoCrack-managed audio files that a member owns or is licensed to store offline. This implementation does not export subscription streams into offline files. Client-side playback requires decryption on the member's device, so the file format protects stored bytes but is not unbreakable DRM.
