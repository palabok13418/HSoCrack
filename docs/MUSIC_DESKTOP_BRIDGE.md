# Native desktop player wrappers

HSoCrack's Music page is a private wrapper and launcher for three existing desktop applications. It does not copy their source code, bundle their player engines, recreate their authentication, proxy their protected streams, or store their provider credentials.

The dashboard's existing member-access gate controls who can see the wrapper controls. Each original player remains responsible for its own sign-in, account session, library, queue, audio output, and playback.

## Provider wrappers

### Apple Music Rust

Repository: https://github.com/cheditx/apple-music-rust

The application registers Windows URL schemes including music:, musics:, itms:, and itmss:. HSoCrack opens its Music browse route through musics://music.apple.com/us/browse. When an Apple Music track selected inside HSoCrack has a supported Apple Music share URL, the wrapper converts that URL to the application's musics: scheme.

Sign in and playback remain inside Apple Music Rust. Its optional local-control socket/pipe is not used as an authentication replacement or as a new HSoCrack playback service.

### Spotify — Mystify

Repository: https://github.com/Angelydapeely56/Mystify

Mystify registers the spotify: URL scheme and parses Spotify content URIs itself. HSoCrack opens a valid Spotify URI through spotify:user:spotify; for a currently selected Spotify track, it forwards the track's existing spotify:track: URI. Windows must have Mystify selected as the default handler for spotify: links for the URI to open in Mystify rather than another Spotify client.

Sign in, playback and the queue remain inside Mystify.

### YouTube Music — LastWave

Repository: https://github.com/Clash-Projects/LastWave-Desktop

LastWave registers lastwave: on first launch. HSoCrack opens the application through lastwave://open. The currently published deep-link handler only routes Jam invite links; it does not expose a general track, playlist, or search deep link. Therefore the wrapper launches LastWave and the member searches and plays inside the native app. HSoCrack does not pretend it can transfer a selected track to LastWave when the upstream app has no such route.

## Website behavior

- Account Center → Connections offers Open app and Get app links. These are launchers, not OAuth connection buttons.
- Account Center → Audio selects a preferred desktop wrapper.
- Music → Desktop players lists the three native apps, lets a member choose the preferred app, and opens it.
- The Music page can forward an existing Apple Music or Spotify track URL/URI only when it belongs to the chosen provider and the upstream app supports its scheme.
- No provider sign-in form, provider password, cookie, access token, refresh token, or Music User Token is added to HSoCrack by this wrapper implementation.
- A normal browser cannot reliably inspect whether an arbitrary custom URL handler is installed. The interface therefore does not claim that an app is connected or installed merely because its launch link is present.

## Limitations

These wrappers open the native applications; they do not embed a native desktop window inside GitHub Pages. Browser security and the upstream projects' current URL-handler contracts prevent HSoCrack from remotely controlling every part of their native UI. Mystify supports content links, Apple Music Rust supports Apple Music URL schemes, and LastWave currently exposes only its Jam deep link. LastWave's generic launcher consequently opens the app without forwarding a track.

A future upstream-supported track/search deep-link or browser-safe authenticated remote-control interface can expand those capabilities without replacing the applications' native authentication or playback.
