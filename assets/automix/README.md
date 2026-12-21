# AutoMix model

The Beat This! model supplies frame-level beat and downbeat logits. It does not predict musical key or vocals and is not a complete AutoMix system by itself.

Expected filename: `model_beat_this_final0_q8.onnx`

Expected repository path: `assets/automix/model_beat_this_final0_q8.onnx`

HSoCrack builds the model's required 128-band log-mel input from mono 22.05 kHz PCM and runs CPU ONNX inference. A separate spectral pass estimates chroma-based musical key and vocal-band activity; these are conservative DSP heuristics, not neural source separation.

For normal queue playback, the planner checks beat confidence, Camelot-key compatibility, vocal-band overlap, and tempo compatibility. During the overlap it can apply up to 8% pitch-preserving tempo correction, a short equal-power crossfade, an outgoing reverb/delay tail, and temporary incoming ducking, then returns the incoming track to its original speed.

During a BitChord party, HSoCrack resolves and analyzes the next remote queue item while the current party track is playing and caches its stream URL. The party server remains authoritative for shared timing and song changes. When the party announces the next song, HSoCrack reuses its prepared match and cached URL, then adds a short decaying delay tail to the Discord mirror.
