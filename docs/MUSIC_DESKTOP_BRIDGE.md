# HSoCrack Audio Player

The Audio Player is part of the HSoCrack website. Members choose Apple Music, Spotify, or YouTube Music and play from the Music page. There is no separate desktop-launcher screen.

## Provider authorization

Each provider has its own independent Connect action. HSoCrack displays a themed pre-authorization overlay, then hands authentication to the provider:

- Apple Music uses MusicKit on the Web. After authorization, the Music User Token is associated with the signed-in HSoCrack account.
- Spotify uses OAuth Authorization Code with PKCE. Access and refresh tokens are stored in the member's encrypted account record.
- YouTube uses Google OAuth for the member's YouTube account and playlist data.

The overlay is a branded transition screen, not a recreated provider password form. Provider passwords stay with Apple, Spotify, or Google.

## Playback

The in-page player uses MusicKit for Apple Music, Spotify Web Playback SDK for eligible Spotify accounts, and the YouTube IFrame player for playable YouTube items. The three native desktop projects are credited as references; HSoCrack does not embed their native windows or bundle their desktop source code:

- [cheditx/apple-music-rust](https://github.com/cheditx/apple-music-rust)
- [Angelydapeely56/Mystify](https://github.com/Angelydapeely56/Mystify)
- [Clash-Projects/LastWave-Desktop](https://github.com/Clash-Projects/LastWave-Desktop)

## Account security

Spotify and Google OAuth tokens, plus the Apple Music User Token, are associated with the member's Discord account record. The Supabase web store encrypts the complete account payload with ML-KEM-768, HKDF-SHA-512, and AES-256-GCM before persisting it. Token endpoints return only the minimum required to initialize a browser provider SDK; connection-status responses never expose provider tokens.

This is layered protection, not a guarantee that the system can never be compromised. Keep the Supabase server secret and WEB_POST_QUANTUM_ENCRYPTION_SEED private and backed up.

## Offline files

The .music format is intended for HSoCrack-managed audio files that a member owns or is licensed to store offline. This implementation does not export subscription streams into offline files. Client-side playback requires decryption on the member's device, so the file format protects stored bytes but is not unbreakable DRM.
