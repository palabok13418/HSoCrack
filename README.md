# BitChord Discord Bot

A self-hostable Node.js Discord music bot that uses the Serein Ephemera addon through BitChord's HTTP addon protocol and can create its own BitChord Listen Together party.

## What is implemented

- Fixed voice channel: joins the configured channel on startup and attempts to reconnect if moved or disconnected. There are deliberately no join, leave, voice-channel setup, text-channel setup, or 24/7 toggle commands.
- Slash commands and `!b` text aliases.
- Ordered addon chain: primary Ephemera plus up to two optional fallback addon manifests. Search falls through on errors/no results; stream failures trigger a fresh title-and-artist lookup on each fallback, and only a matching recording is played.
- Addon manifest, search, and stream requests (`/manifest.json`, `/search?q=`, `/stream/{id}`).
- FFmpeg decoding to Discord-compatible 48 kHz stereo PCM; Discord voice encodes the output for its voice connection.
- Ephemera quality selection automatically prefers the highest manifest-declared non-Atmos option (Hi-Res/Lossless where available). Atmos-only options/results are excluded, and the bot never sends an `atmos=auto` request. Discord playback is stereo voice output, not Dolby Atmos passthrough. Use `/settings quality` → `auto` to restore automatic highest-stereo selection after a manual quality override.
- Persistent queue and settings in `data/state.json`.
- BitChord party creation uses only `POST /api/parties`. It does not implement the party join endpoint. A saved membership can reconnect only to a party previously created by this bot. `/party end` attempts to kick connected listeners before removing the bot's host membership.
- Optional local Vosk ONNX voice commands (powered by sherpa-onnx-node) with wake phrases `Hey BitChord`, `BitChord`, and `Hey Clanker`. `Hey Clanker` spoken replies begin with `Yes, master.`
- Offline spoken replies through bundled `text2wav` (eSpeak NG compiled to JavaScript/WebAssembly). FadeHost does not need a separately installed TTS executable; WAV audio is converted directly to Discord-ready 48 kHz stereo PCM.
- Bot activity follows the currently playing song and artist. An optional auto-updating Now Playing card provides Apple Music song/artist/album links, Mus-API static album art, a short animated GIF preview when Apple's motion artwork is available, and the `Play in BitChord` / `song.link` buttons.

## Discord profile Rich Presence

The bot account itself cannot display full custom music Rich Presence. Instead, this project includes a Windows desktop companion that connects to the signed-in Discord desktop client through Discord's local IPC RPC protocol. The hosted bot publishes its current playback state through an authenticated HTTPS endpoint; the companion polls that endpoint and updates the user's personal Discord profile. Official references: [Discord RPC over IPC](https://discord.com/developers/docs/topics/rpc) and [Rich Presence Activity fields](https://discord.com/developers/docs/events/gateway-events#activity-object).

The profile RPC displays:
- Listening activity using the Discord application's name, with the song title and artist/album in its activity fields.
- Dynamic album artwork using the matched Apple cover when available, otherwise the addon thumbnail or Mus-API fallback.
- Discord's native elapsed/remaining timer using start/end timestamps. Paused playback is held at its current position.
- Clickable title, artist/state, and artwork links. The hosted feed maps the title to the cross-service song.link URL, the state to the Play in BitChord URL, and the artwork to the Apple album/song URL when available.

**RPC limitation:** Discord's documented desktop `SET_ACTIVITY` IPC payload does not expose the separate two-button array used by other activity surfaces. Therefore this companion cannot create literal `Play in BitChord` and `song.link` buttons on the profile. It uses the documented clickable text and artwork URL fields instead. The former channel-based Now Playing embed is no longer updated by `RichPresenceService.sync()`; delete any old card message manually if one remains.

### FadeHost configuration

Set `RPC_COMPANION_TOKEN` to a private random token of at least 32 characters. Generate one on Windows with:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Put that same token in FadeHost's environment variables. Optionally set `DISCORD_RPC_CLIENT_ID` to a dedicated Discord application ID; otherwise the bot's existing `DISCORD_CLIENT_ID` is used. The RPC application name in the Discord Developer Portal is the label shown after “Listening to”, so a dedicated application named “BitChord Music” gives the cleanest profile label. The feed binds to `0.0.0.0` on the host-provided `PORT` (or `RPC_FEED_PORT`, default 3000) and exposes only authenticated `GET /rpc/state`.

### Windows companion setup

1. Clone or download this repository onto the Windows PC where the Discord desktop app is installed.
2. Install the same Node.js 22.12+ runtime used by the bot. The companion itself uses only Node built-in modules; it does not need the bot's npm dependencies.
3. Copy `companion/.env.example` to `companion/.env`.
4. Set `RPC_FEED_URL` to `https://YOUR-FADEHOST-DOMAIN/rpc/state` and set `RPC_COMPANION_TOKEN` to the exact same token configured on FadeHost.
5. Open the Windows Discord desktop app and sign in. Run `npm run companion` from the repository folder.

The companion scans Discord's Windows IPC pipes, reconnects when Discord restarts, and polls the hosted bot every 2.5 seconds. Keep the companion running while listening; closing it clears the desktop RPC when Discord notices the companion process has exited. The bot itself can remain hosted on FadeHost.

`MUS_API_BASE_URL` defaults to the project's Cloudflare Mus-API deployment. Static artwork lookup uses the Apple-only `GET /api/apple/animated` route and falls back to the addon thumbnail or `GET /api/cover`. Animated Canvas discovery remains available to the optional legacy channel-card renderer, but the profile RPC uses the static external album image because the desktop profile asset itself is what Discord renders.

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

Use your application ID from `.env` to generate an OAuth2 install link with scopes `bot` and `applications.commands`. Required bot permissions: View Channel, Send Messages, Embed Links, Read Message History, Attach Files, Connect, Speak. Avoid Administrator permission.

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

Official source reference: https://github.com/kushagrasinghx/BitChord (GPL-3.0). This is a separate Node.js bot that implements the public BitChord HTTP addon and Listen Together protocols; it does not compile or bundle the Android application. Discord voice output is decoded and re-encoded for Discord, so source quality options do not mean bit-perfect lossless or Atmos playback in Discord.

## Tests and caveats

Run `npm test` and `npm run check`. Live Discord login, addon search/stream availability, voice output, and the external BitChord party service require runtime credentials/network access and are not verified by the source package itself. No bot token is included.


**Private configuration:** `ADDON_MANIFEST_URL` and optional `ADDON_FALLBACK_1_MANIFEST_URL` / `ADDON_FALLBACK_2_MANIFEST_URL` are personal addon URLs. Set them only in FadeHost's private environment variables or a local `.env` file. Never commit these URLs, `.env`, Discord tokens, or party membership tokens.
