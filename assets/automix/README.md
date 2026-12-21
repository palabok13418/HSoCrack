# AutoMix model

The Beat This! model supplies frame-level beat and downbeat logits. It does not predict musical key or vocals and is not a complete AutoMix system by itself.

Expected filename: `model_beat_this_final0_q8.onnx`

Expected repository path: `assets/automix/model_beat_this_final0_q8.onnx`

HSoCrack builds the model's required 128-band log-mel input from mono 22.05 kHz PCM and runs CPU ONNX inference. A separate spectral pass estimates chroma-based musical key and vocal-band activity; these are conservative DSP heuristics, not neural source separation.

For normal queue playback, the planner checks beat confidence, Camelot-key compatibility, vocal-band overlap, and tempo compatibility. During the overlap it can apply up to 8% pitch-preserving tempo correction, a short equal-power crossfade, an outgoing reverb/delay tail, and temporary incoming ducking, then returns the incoming track to its original speed.

During a BitChord party, HSoCrack resolves and analyzes the next remote queue item while the current party track is playing and caches its stream URL. The party server remains authoritative for shared timing and song changes. When the party announces the next song, HSoCrack reuses its prepared match and cached URL, then adds a short decaying delay tail to the Discord mirror.


## Lyric Mixing

Lyric Mixing is an AutoMix sub-feature. For both tracks it tries timed-lyric providers in this order: lrc.red, PaxSenix, BiniLyrics, BetterLyrics, LyricsPlus, then Unison. It requires TTML with provider-supplied timed spans; line-only lyrics are ignored rather than assigned invented syllable timings. The analysis compares shared words and consecutive phrases against each track's distinct words, then uses lyric phrase boundaries and the Beat This! downbeat grids to select safer outgoing and incoming cues. It reports a call-and-response style when a phrase is shared, otherwise a phrase-contrast style. Lyrics are cached only in memory for the active process and are never written to persistent bot state or included in logs. If either track lacks suitable timed lyrics, the existing beat/key/vocal planner remains the fallback.
