# AutoMix model

The Beat This! beat/downbeat model is stored here for local CPU inference by HSoCrack.

Expected filename:

`model_beat_this_final0_q8.onnx`

Expected path:

`assets/automix/model_beat_this_final0_q8.onnx`

The model produces frame-level beat and downbeat logits. HSoCrack builds the required 128-band log-mel input from mono 22.05 kHz PCM and uses the resulting grid to plan safe, equal-power queue transitions. The model is loaded lazily; it is not downloaded at runtime.

The Beat This! model is based on the MIT-licensed research release. The model alone is not an AutoMix engine; transition planning and FFmpeg crossfading are implemented by HSoCrack.
