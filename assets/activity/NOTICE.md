# HSoCrack Discord Activity — third-party notices

**Modified on 2026-12-23.** The HSoCrack Discord Activity is a web-native adaptation of the Now Playing presentation in:

- TeamBitChord / BitChord-PC — https://github.com/TeamBitChord/BitChord-PC
- kushagrasinghx / BitChord — https://github.com/kushagrasinghx/BitChord

The player presentation is adapted for an embedded Discord call and omits BitChord-PC's playback, queue, favorite, device, and desktop window controls. The animated-cover lookup follows the provider approach in BitChord's CanvasRepository: Apple Music first, then Tidal, then the community canvas index. Spotify Canvas is not used because the upstream Android implementation requires a listener-specific Spotify session.

Both upstream projects are distributed under GNU GPL version 3.0. The derivative Activity component is provided under GPL-3.0-only; see [LICENSE-GPL-3.0.txt](./LICENSE-GPL-3.0.txt). The HSoCrack bot and unrelated web app code retain their existing repository terms.

This Activity is not affiliated with or endorsed by BitChord, Apple, Tidal, Spotify, or Discord.
