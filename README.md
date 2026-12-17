# BitChord Discord Bot

A self-hostable Node.js Discord music bot that uses the Serein Ephemera addon through BitChord's HTTP addon protocol and can create its own BitChord Listen Together party.

## What is implemented

- Fixed voice channel: joins the configured channel on startup and attempts to reconnect if moved or disconnected. There are deliberately no join, leave, voice-channel setup, text-channel setup, or 24/7 toggle commands.
- Slash commands and `!b` text aliases.
- Ordered addon chain: primary Ephemera plus up to two optional fallback addon manifests. Search falls through on errors/no results; stream failures trigger a fresh title-and-artist lookup on each fallback, and only a matching recording is played.
- BitChord-compatible addon transport: `BitChord/` User-Agent, manifest-declared setting defaults, encoded search/stream parameters, redirect handling, and bounded `429 Retry-After` backoff.
- Addon manifest, search, and stream requests (`/manifest.json`, `/search?q=`, `/stream/{id}`).
- FFmpeg decoding to Discord-compatible 48 kHz stereo PCM; Discord voice encodes the output for its voice connection.
- Ephemera quality selection automatically prefers the highest manifest-declared non-Atmos option (Hi-Res/Lossless where available). Atmos-only options/results are excluded, and the bot never sends an `atmos=auto` request. Discord playback is stereo voice output, not Dolby Atmos passthrough. Use `/settings quality` → `auto` to restore automatic highest-stereo selection after a manual quality override.
- Persistent queue and settings in `data/state.json`.
- BitChord party creation uses only `POST /api/parties`. It does not implement the party join endpoint. A saved membership can reconnect only to a party previously created by this bot. `/party end` attempts to kick connected listeners before removing the bot's host membership.
- Optional local Vosk ONNX voice commands (powered by sherpa-onnx-node) with wake phrases `Hey BitChord`, `BitChord`, and `Hey Clanker`. `Hey Clanker` spoken replies begin with `Yes, master.`
- Offline spoken replies through bundled `text2wav` (eSpeak NG compiled to JavaScript/WebAssembly). FadeHost does not need a separately installed TTS executable; WAV audio is converted directly to Discord-ready 48 kHz stereo PCM.
- Voice channel status: the bot updates its fixed voice channel to `{Song Name} • {Artist Name}` whenever the current track changes, and clears the status when playback becomes idle.

## Voice channel status

The bot publishes the current track directly in the fixed voice channel's status, using exactly this format:

```text
{Song Name} • {Artist Name}
```

The status is updated when playback changes and cleared when there is no current track. It uses Discord's official `PUT /channels/{channel.id}/voice-status` endpoint with the bot token. No Windows companion, desktop IPC, local polling service, RPC feed, Rich Presence application, or Now Playing message is required.

Grant the bot **Set Voice Channel Status** in the configured voice channel. The bot is designed to be connected to that channel; when it is connected, this permission is sufficient. If it is not connected, Discord additionally requires **Manage Channels**. The status is limited to 500 characters by Discord.

## Commands

| Command menu | Purpose |
|---|---|
| `/music play song:` | Search and add a track to the queue (with track autocomplete) |
| `/music playnow song:` | Interrupt the current track and play a result now |
| `/music search query:` | Search the Ephemera addon |
| `/music pause`, `/music resume` | Playback controls |
| `/music skip`, `/music previous`, `/music stop` | Track navigation and stop |
| `/music seek time:`, `/music replay` | Seek or restart the current track |
| `/music shuffle`, `/music loop`, `/music nowplaying` | Playback options and current track |
| `/queue show`, `/queue next song:` | View the queue and add a song to play next |
| `/queue remove`, `/queue clear`, `/queue move` | Queue editing |
| `/party create`, `/party status`, `/party end` | Create and manage the party hosted by this bot |
| `/voicecommands enable/disable` | Opt in/out of spoken command listening |
| `/setup dj-role` | Set the DJ role |
| `/settings quality` | Choose a declared stereo quality or `auto` for the highest non-Atmos option |
| `/settings permissions` | Playback permissions |
| `/status`, `/help` | Diagnostics and interactive command menu |

Text commands use the prefix from `COMMAND_PREFIX`, default `!b`. Examples: `!b play Blinding Lights`, `!b party create`, `!b pause`, `!b queue`, `!b voice-on`.

No volume command is included. The bot never exposes a command to join an existing BitChord party.

## Requirements

- Node.js 22.12 or newer.
- A Discord bot application and bot token.
- A fixed Discord server ID and voice-channel ID.
- FFmpeg (provided by the `ffmpeg-static` dependency by default).
- `sherpa-onnx-node` and the Vosk ONNX model for local voice recognition. Spoken replies use the bundled JavaScript/WebAssembly TTS package.

## Local setup

1. Copy `.env.example` to `.env`.
2. Put your *newly reset* bot token in `DISCORD_TOKEN` in the local `.env` file. Do not share or commit this file.
3. Fill in `DISCORD_GUILD_ID` and `DISCORD_VOICE_CHANNEL_ID`.
4. In the Discord Developer Portal, enable Message Content Intent for the `!b` prefix commands.
5. Install packages with `npm install`.
6. Start with `npm start`.

The bot registers slash commands automatically to the one fixed server (`DISCORD_GUILD_ID`) on startup. It does not register globally or operate across multiple servers.

## Bot invite

Use your application ID from `.env` to generate an OAuth2 install link with scopes `bot` and `applications.commands`. Required bot permissions: View Channel, Connect, Speak, and Set Voice Channel Status. Other permissions are needed only for the commands/features you use. Avoid Administrator permission.

## Voice commands

Voice recognition uses `sherpa-onnx-node` with the small English Vosk ONNX model. During deployment, download the model with:

```bash
npm run model:download
```

To keep voice recognition enabled automatically after every restart, set `VOICE_COMMANDS_ENABLED=true` in the hosting environment. An explicit environment value takes precedence over the saved setting in `data/state.json`. Without that variable, run `/voicecommands enable` to enable it and save the preference. Supported wake phrases:

- `Hey BitChord`
- `BitChord`
- `Hey Clanker`

At the start of an utterance, common recognition variants such as `Bit Coin`, `Bitcoin`, `Bit-Cord`, `Bit Core`, and `Bit Chored` are normalized to the BitChord wake phrase. The recognizer still logs the raw transcript (so you may see `bit coin`) and then logs whether it accepted that utterance as BitChord. These aliases improve wake-phrase matching after transcription; they do not change the acoustic model or establish a measured 80–90% speech-recognition accuracy. Actual accuracy depends on the voice sample, microphone, noise, and host audio path and needs testing with real clips.

`Hey Clanker` responses include `Yes, master.` and never say `Okay, master.`. Voice audio is processed in memory only; this app does not write received speech to disk. Discord's voice receive API is undocumented and its stability is not guaranteed by `@discordjs/voice`; treat this feature as experimental. See https://discord.js.org/docs/packages/voice/main.

## Hosting on Quaxly

See [`deploy/QUAXLY.md`](deploy/QUAXLY.md). Quaxly currently advertises a no-card, free tier with 512 MB shared across up to three bots and 24/7 hosting. Speech recognition may exceed the available memory depending on runtime overhead and model behavior; start with voice commands disabled.

## BitChord party behavior and limitation

The configured default party API is https://api.bitchord.kushagrasingh.in. Its create endpoint issues a six-character party code and host token. The bot maintains its own created membership over the party WebSocket and uses the documented `durationMs`, `thumbnailUrl`, `setQueue`, and `queueAdd.tracks` wire fields. There is no endpoint call in this project to join a party created by somebody else. Addon track IDs are passed through as BitChord party `videoId` values, but a BitChord listener's device must be able to resolve that ID through an installed source for synchronized playback to work on that device. The interactive `/help` command includes a category dropdown, while `/music` and `/queue` expose native Discord subcommand menus and autocomplete.

Official source reference: https://github.com/kushagrasinghx/BitChord (GPL-3.0). This is a separate Node.js bot that implements the public BitChord HTTP addon and Listen Together protocols; it does not compile or bundle the Android application. Addons that declare `bitchordAuth` or return a BitChord authentication challenge require genuine Android hardware-backed key attestation; HSoCrack deliberately does not forge that proof and will report the requirement clearly. Discord voice output is decoded and re-encoded for Discord, so source quality options do not mean bit-perfect lossless or Atmos playback in Discord.

## Tests and caveats

Run `npm test` and `npm run check`. Live Discord login, addon search/stream availability, voice output, and the external BitChord party service require runtime credentials/network access and are not verified by the source package itself. No bot token is included.


**Private configuration:** `ADDON_MANIFEST_URL` and optional `ADDON_FALLBACK_1_MANIFEST_URL` / `ADDON_FALLBACK_2_MANIFEST_URL` are personal addon URLs. Set them only in FadeHost's private environment variables or a local `.env` file. Never commit these URLs, `.env`, Discord tokens, or party membership tokens.
