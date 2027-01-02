# HSoCrack Music Playback

HSoCrack's Music page owns the player UI and playback controls. YouTube Music and source add-ons supply **direct audio files or audio streams** to one hidden native HTML audio element owned by HSoCrack. The website does not embed YouTube, Spotify, BitChord, BitChord PC, or LastWave player interfaces.

## Provider responsibilities

- **YouTube Music** is the playback provider. Its member-specific authenticated session is stored in the encrypted HSoCrack account record and used only on the server to search and resolve audio.
- **Spotify** is a read-only library and recommendation source. Its `sp_dc` connection is used to read saved tracks, albums, playlists, and recommendations. Spotify audio is never played through a Spotify SDK or Spotify playback endpoint. A Spotify library selection is matched to a YouTube Music track and played by the HSoCrack audio engine.
- **Apple Music** remains a separate supported provider through the existing MusicKit/private playback path.

## Audio-only playback

The YouTube Music and add-on playback path uses one hidden `HTMLAudioElement` in `assets/web/music.js`. HSoCrack resolves the source before assigning its URL to that element. The visible mini-player and expanded player are HSoCrack UI only.

The following are intentionally not used for YouTube Music or add-on playback:

- YouTube IFrame API, YouTube embeds, or YouTube player iframes.
- Spotify Web Playback SDK or Spotify remote playback.
- Embedded BitChord, BitChord PC, or LastWave desktop/player interfaces.
- External player windows, WebViews, or an audio player supplied by an addon.

The server-side `POST /api/music/youtube/resolve` route uses the connected member's saved YouTube Music session. It accepts only direct, unencrypted audio format URLs returned by the player response. If YouTube returns only ciphered, DRM-protected, SABR, HLS, or DASH formats, HSoCrack refuses that response; it does not decrypt signatures or bypass DRM.

## Audio source chain

The existing BitChord-compatible addon protocol is used for BitChord and BitChord PC. LastWave uses a dedicated adapter for its signed addon protocol. All sources enter the same server-side search/stream chain and must return a direct HTTPS audio URL before the browser player will accept the stream.

Configure BitChord and the BitChord-PC-compatible source independently in the private backend environment. The existing `ADDON_*` names remain supported for older deployments:

```dotenv
BITCHORD_ADDON_MANIFEST_URL=
BITCHORD_PC_ADDON_MANIFEST_URL=
ADDON_FALLBACK_2_MANIFEST_URL=
```

BitChord PC is a desktop client, not a hosted API. HSoCrack uses its compatible addon manifest/search/stream interface; the value must point to a reachable addon host, not a local desktop installation.

Configure LastWave separately. Use the LastWave addon URL/token supplied by the LastWave addon host, and keep its shared signing secret private:

```dotenv
LASTWAVE_ADDON_MANIFEST_URL=
LASTWAVE_ADDON_FALLBACK_1_MANIFEST_URL=
LASTWAVE_ADDON_FALLBACK_2_MANIFEST_URL=
LASTWAVE_ADDON_CLIENT_SECRET=
```

The LastWave adapter signs requests with HMAC-SHA256 using the LastWave request format (`X-LW-TS`, `X-LW-Sign`, and `X-LW-Intent`). Do not put the LastWave URL token or client secret in GitHub Pages variables, browser JavaScript, or client-visible configuration. These settings belong only in the private server environment.

Addon search and stream calls use the authenticated HSoCrack member session and the existing same-origin, request-size, and rate-limit checks. Stream responses must contain a direct file URL. Protected streams, Atmos-only streams, encrypted results, manifest URLs, and non-HTTPS URLs are rejected rather than passed into the browser.

## Credentials and account security

YouTube Music session cookies and provider authorization credentials stay in the encrypted HSoCrack account record and are read by backend code only. The browser receives only track metadata and the resolved short-lived audio URL needed by the audio element. Never log, commit, or put session cookies, Spotify `sp_dc` values, OAuth tokens, LastWave URL tokens, or addon signing secrets in client-side files.

The Supabase web store encrypts account payloads before persisting them. Keep the Supabase server secret and `WEB_POST_QUANTUM_ENCRYPTION_SEED` private and backed up.

## Offline files

The `.music` format is intended for HSoCrack-managed audio files that a member owns or is licensed to store offline. This implementation does not export subscription streams into offline files. Client-side playback requires decryption on the member's device, so the file format protects stored bytes but is not unbreakable DRM.

## Upstream projects

- [BitChord](https://github.com/TeamBitChord/BitChord)
- [BitChord PC](https://github.com/TeamBitChord/BitChord-PC)
- [LastWave Desktop](https://github.com/Clash-Projects/LastWave-Desktop)
