# BitChord Activity frontend

This directory contains the web frontend from [TeamBitChord/BitChord-PC](https://github.com/TeamBitChord/BitChord-PC), pinned to upstream commit [36bc8d4d158772dfaee53840d02e828d2913e8a2](https://github.com/TeamBitChord/BitChord-PC/commit/36bc8d4d158772dfaee53840d02e828d2913e8a2).

The frontend is licensed under GNU GPL v3. The upstream license is included as [LICENSE](LICENSE). The source is kept under `activity/` so the HSoCrack Discord bot's own files retain their existing license. The Activity dependencies are isolated from the root bot install.

**HSoCrack modifications:** the isolated Activity build workspace and workflow, Discord Embedded App SDK initialization (`discordSdk.ready()`), and the static Activity server integration. The SDK handshake runs only when the page is hosted on a Discord `*.discordsays.com` Activity origin. The source frontend's companion browser extension is not included in this port.

Two optional upstream ONNX model files (`beat_this_final0_q8.onnx` and `vocals_umxhq_int8.onnx`) are not vendored into this repository to avoid adding approximately 32 MB of model binaries. Features that depend on those optional models will remain unavailable until the corresponding models are supplied.

The SDK's `ready()` handshake does not authorize additional OAuth scopes and does not by itself proxy BitChord's external API requests. Those API domains must be configured separately in the Discord Developer Portal's Activity URL Mappings. The compiled static app is built and committed by GitHub Actions; the Kravn bot install does not install the Activity frontend toolchain.
