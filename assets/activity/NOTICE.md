# HSoCrack Discord Activity — third-party notices

**Modified on 2026-12-23.** The HSoCrack Discord Activity directly adapts the full-screen Now Playing composition and artwork presentation from:

- TeamBitChord / BitChord-PC — https://github.com/TeamBitChord/BitChord-PC
  - Adapted source: `app/src/shell/FullScreenPlayer.tsx`, `app/src/shell/MeshBackdrop.tsx`, and `app/src/lib/meshPalette.ts`.
- kushagrasinghx / BitChord — https://github.com/kushagrasinghx/BitChord
  - Animated-artwork provider order and source matching.

The source composition retains BitChord-PC's two-column layout, artwork sizing and treatment, artwork-derived animated WebGL mesh backdrop, track metadata hierarchy, scrubber proportions, and full-screen lyric presentation. Unrelated playback, queue, favorite, device, desktop, and window controls are omitted for the Discord Activity.

Lyrics are rendered with [am-lyrics](https://github.com/uimaxbai/am-lyrics) (MPL-2.0). HSoCrack supplies its existing syllable-timed provider results as TTML; the Activity does not use the lyric component's provider search.

The BitChord-PC-derived Activity component is provided under GPL-3.0-only; see [LICENSE-GPL-3.0.txt](./LICENSE-GPL-3.0.txt). am-lyrics remains under its separate MPL-2.0 license; see the upstream project and its license file. The HSoCrack bot and unrelated web app code retain their existing repository terms.

This Activity is not affiliated with or endorsed by BitChord, Apple, Tidal, Spotify, or Discord.
