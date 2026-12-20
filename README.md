# HSoCrack — BitChord Discord Music Bot

A self-hostable Node.js Discord music bot that uses BitChord-compatible addon sources for playback and can host its own BitChord Listen Together party.

## Commands

The bot uses slash commands only. The old `!b` message-command system has been removed.

| Command | Behavior |
|---|---|
| `/play song:` | Search the configured addon and show a dropdown of matching songs. Selecting one adds it to the queue; if nothing is playing, it starts playback. |
| `/pause` | Pause playback. |
| `/resume` | Resume paused playback. |
| `/loop mode:` | Set repeat to Off, Current track, or Queue. |
| `/shuffle` | Shuffle upcoming songs. |
| `/seek time:` | Seek within the current song, such as `1:25` or `85`. |
| `/previous` | Play the previous song in playback history. |
| `/stop` | Stop playback and clear the queue. |
| `/queue` | Show the current song and up to 20 upcoming songs. While the bot hosts a BitChord party, this uses the live party queue shared by its devices. |
| `/end everything` | Stop playback, clear the queue and history, reset repeat mode, and end the BitChord party. |
| `/start party` | Create a standard, invite-code BitChord party (up to 8 devices) hosted by the bot, then post its QR code, party code, and app/site links in the configured announcement channel. |
| `/end party` | End the bot-hosted BitChord party. |
| `/status` | Probe all three addon slots (manifest, search, stream resolution), and show bot version, voice-call users, playback, party, and auto-reset status. |
| `/activity` | Launch the HSoCrack synchronized-lyrics Activity inside Discord. |
| `/save` | Any member of the configured server can protect the current playback state from automatic cleanup until the next midnight in the configured time zone. |

`/play` results are private to the person who ran the search, and only that person can use the resulting selection menu. Menus expire after two minutes.

## Discord Activity

HSoCrack includes an embedded Discord Activity for the live lyrics experience. It replaces the former `/lyrics` message command completely: there is no lyrics message panel, update timer, or stop-lyrics button in chat. Lyrics lookup stays on the bot's backend so provider credentials are not exposed to Activity clients.

The Activity displays the current track's artwork, title and artist, playback position, and synchronized lyrics with word highlighting when the source provides word timestamps. It refreshes from the bot's current playback state, so everyone who opens the Activity sees the same song and timing.

Launch it with `/activity`, or use the app's automatically-created **Launch** Entry Point command in Discord's App Launcher after Activities are enabled. The `/activity` command uses discord.js's native Activity launch interaction. The Activity runs as an embedded web application; it does not turn the bot into a screen-sharing or camera account.

### Required Discord and hosting setup

1. Add `DISCORD_CLIENT_SECRET` to the host environment from **Developer Portal → OAuth2 → Client Secret**. Keep it private. The Activity uses it only on the server to exchange the short-lived OAuth code.
2. In **Developer Portal → Activities → Settings**, enable **Activities**. Discord creates a default **Launch** Entry Point command.
3. Enable the public HTTPS web address for this app in your host. On FadeHost Bot Hosting, open the bot's **Settings → Web address** and enable it; FadeHost supplies `PORT` automatically. Under **Activities → URL Mappings**, map the prefix `/` to that public HTTPS address. HSoCrack listens on `0.0.0.0` and uses the host-provided `PORT` (defaults to `3000`).
4. Under **OAuth2 → Redirects**, add Discord's Activity placeholder redirect URI `https://127.0.0.1`.
5. Keep `DISCORD_CLIENT_ID` set to this same Discord application. The Activity requests only the `identify` OAuth scope.
6. Restart using `npm start`. Its prestart step builds the Activity bundle before starting the bot and web server.

The Activity checks that each participant belongs to the configured `DISCORD_GUILD_ID` and can be launched from any text or voice channel in that server. Its player reads the bot's current playback from the configured `DISCORD_VOICE_CHANNEL_ID`. It can be tested by the application owner and developer-team members while the app is in development; making it available to other users may require completing Discord's app distribution requirements.

## Automatic empty-channel cleanup

The bot watches its configured, fixed voice channel. If the bot is the **only participant left** in the fixed voice channel and there is playback state or a hosted party, a **10-minute** countdown begins.

When the countdown expires, the bot:
- Stops the current stream.
- Clears the upcoming queue and playback history.
- Resets repeat mode to Off.
- Ends its BitChord party and removes its host membership.

If any other member joins the fixed voice channel before the countdown expires, the countdown is cancelled. If the bot is moved or disconnected from that channel, it does not count time while it is absent.

Set `EMPTY_VOICE_TIMEOUT_MINUTES` to a value from **5 to 10** (default `10`). The `/save` command is available to any member of the configured Discord server. It protects playback until the next midnight in `IDLE_SAVE_TIMEZONE`, which defaults to `America/Los_Angeles`. After that time, if the bot is still alone, a fresh empty-channel countdown begins. The save expiry is persisted across bot restarts.

## Voice commands

Voice recognition runs locally using `sherpa-onnx-node` with the small English Vosk ONNX int8 model. The only wake phrase is:

**“Hey Bit”**

Say the command after the wake phrase, for example:
- “Hey Bit, pause.”
- “Hey Bit, resume.”
- “Hey Bit, play Blinding Lights.”
- “Hey Bit, shuffle.”
- “Hey Bit, seek to one twenty-five.”
- “Hey Bit, start party.”
- “Hey Bit, end party.”
- “Hey Bit, end everything.”
- “Hey Bit, save.”
- “Hey Bit, status.”

If the wake phrase and command are spoken in two separate utterances, the command is accepted for nine seconds after the wake phrase. Voice commands use the same playback permissions as slash commands. Voice recognition is enabled with `VOICE_COMMANDS_ENABLED=true`; download the small ONNX model during deployment with:

```bash
npm run model:download
```

The recognizer uses one CPU thread. Audio is processed in memory and is not written to disk. Discord's voice receive API is undocumented and its stability is not guaranteed by `@discordjs/voice`; treat voice recognition as experimental.

## Playback and addon behavior

- Fixed voice channel: the bot joins the configured channel on startup and reconnects if moved or disconnected. There are no join, leave, voice-channel setup, text-channel setup, or 24/7 toggle commands.
- Ordered song-source chain: primary Ephemera plus up to two optional BitChord addon manifests, followed by Jamendo and Audius when enabled. Search and party-title matching continue across sources; stream failures trigger a fresh title-and-artist lookup and only a matching recording is played.
- Jamendo: optional full-length MP3 VBR fallback using `JAMENDO_CLIENT_ID` from [Jamendo's developer portal](https://devportal.jamendo.com/). Only supported Creative Commons licences are selected. The API is for non-commercial use; follow each track's attribution/licence conditions. Its catalogue does not include every mainstream release.
- Audius: optional additional source. Discord voice redistribution is disabled by default; set `AUDIUS_RESTREAM_AUTHORIZED=true` only after verifying permission to relay selected tracks. A public stream URL is not itself redistribution permission.
- BitChord-compatible addon transport: BitChord-style User-Agent, manifest-declared setting defaults, encoded search/stream parameters, redirect handling, and bounded `429 Retry-After` backoff.
- FFmpeg decodes to Discord-compatible 48 kHz stereo PCM. Discord voice encodes the output for its voice connection.
- Quality selection prefers the highest manifest-declared non-Atmos option. Atmos-only options are excluded. Discord voice playback is stereo output, not Dolby Atmos passthrough or bit-perfect lossless.
- Spoken replies use the bundled `text2wav` eSpeak NG WASM engine. The `postinstall` script and startup wrapper apply a small Node-specific loader guard so Node 22 reads the local WASM file through its filesystem loader instead of passing a filesystem path to browser `fetch()`. The startup check also covers hosts that retain `node_modules` across restarts.
- Persistent queue, playback history, settings, party membership, and `/save` expiry are stored in `data/state.json`.
- `/status` runs independent health checks against each configured addon; stream testing resolves a stream URL but does not start playback or expose signed stream URLs in chat.
- The Discord Activity uses the synchronized lyrics provider chain `lrc.red → PaxSenix → BiniLyrics → BetterLyrics → LyricsPlus → Unison`. It parses LRC, TTML, and word-timed LyricsPlus/Apple Music responses server-side; no lyrics are posted as bot messages.
- `LRC_RED_CONTACT_EMAIL` is sent in the lrc.red client identity header; the Activity shows a clickable lrc.red source-credit link when lyrics come from lrc.red. `PAXSENIX_API_KEY` is required for that fallback and may be left blank to skip it. The other fallback providers need no additional secret.

The bot updates the fixed voice channel status to `{Song Name} • {Artist Name}` when the current song changes, and clears it when playback becomes idle. Grant **Set Voice Channel Status** in the configured channel. The Activity is a normal embedded web experience inside Discord, not a camera feed or native Go Live screen share.

## Requirements and setup

- Node.js 22.12 or newer.
- A Discord bot application and bot token.
- A fixed Discord server ID and voice-channel ID.
- FFmpeg (provided by `ffmpeg-static` by default).
- `sherpa-onnx-node` and the small Vosk ONNX model for local voice recognition.

1. Copy `.env.example` to `.env`.
2. Put your newly reset bot token in `DISCORD_TOKEN`. Do not share or commit it.
3. Set `DISCORD_GUILD_ID` and `DISCORD_VOICE_CHANNEL_ID`.
4. Set the private addon URL in `ADDON_MANIFEST_URL`; optional fallback URLs can be set in `ADDON_FALLBACK_1_MANIFEST_URL` and `ADDON_FALLBACK_2_MANIFEST_URL`. Each field accepts either the addon root URL or its full `/manifest.json` URL. HSoCrack normalises root URLs to `/manifest.json` and preserves query-string access credentials for `/search` and `/stream`. Keep these private URLs in FadeHost environment variables; never paste them into chat or commit them.
5. Set `DISCORD_CLIENT_SECRET` for Activity OAuth, `LRC_RED_CONTACT_EMAIL`, and optionally `PAXSENIX_API_KEY`. Add `JAMENDO_CLIENT_ID` to enable Jamendo. Leave Audius relay disabled unless you have the required redistribution rights; only then set `AUDIUS_RESTREAM_AUTHORIZED=true`.
6. Install dependencies with `npm install`.
7. Set the host's public HTTP port in `PORT` (normally supplied by the host).
8. Start with `npm start`; the Activity frontend is built automatically before the bot starts.

The bot registers these slash commands automatically to the one configured server on startup. The OAuth2 install link needs the `bot` and `applications.commands` scopes. Required bot permissions include View Channel, Connect, Speak, and Set Voice Channel Status. The BitChord announcement channel also needs View Channel, Send Messages, Embed Links, and Attach Files. The Activity also needs Activities enabled in the Developer Portal and the public URL mapping described above. It does not need Message Content Intent because text commands have been removed.

## Addon troubleshooting

- **Connection failed / fetch failed:** HSoCrack retries transient network failures twice. If the source remains unreachable, check that the addon host resolves and is reachable from FadeHost, and that its DNS, TLS certificate, and service are healthy.
- **HTTP 403 / access denied:** HSoCrack requests the protocol's `/manifest.json` route even when you paste an addon root URL, and carries private query-string credentials through to `/search` and `/stream`. If the manifest still returns 403, the addon host or its access gateway is refusing the request; check that the private URL is current and that the host permits requests from FadeHost. A 403 HTML page is reported as an access error rather than an invalid-JSON error.
- **Ephemera HTTP 404:** Serein says personal Ephemera URLs expire after seven days or when your Discord authorisation expires, whichever comes first. Sign in again at [Serein Ephemera](https://serein.gaury.dev/ephemera), generate a fresh personal URL, and replace `ADDON_MANIFEST_URL` in FadeHost.
- **`bitchordAuth` / Android attestation required:** This is not a public addon-protocol source for a headless bot. HSoCrack intentionally does not spoof or forge Android hardware-backed attestation. Remove that addon from the configured fallback list unless its provider offers an official server-side authentication method intended for bots.

Use only sources that explicitly permit server-side/headless clients. Search continues to the next configured source when a previous source is unreachable, denied, or unsupported.

## BitChord party behavior

The configured default party API is `https://api.bitchord.kushagrasingh.in`. The bot creates a standard BitChord party through the normal `POST /api/parties` endpoint and joins as its host device. After a new party is created, HSoCrack posts a PNG QR code, the six-character party code, an invite link, **[Download BitChord App](https://github.com/kushagrasinghx/BitChord/releases)**, and **[Visit BitChord](https://bitchord-8bw.pages.dev/home)** in Discord channel `1583972980982030448` by default. The QR embed has no heading or image alt text; the **Open Party Invite** link and button open that party's invite page. Discord does not support assigning a custom link directly to the embedded QR image. Set `BITCHORD_PARTY_ANNOUNCEMENT_CHANNEL_ID` to override it. The bot needs View Channel, Send Messages, Embed Links, and Attach Files permissions in that channel. The announcement is recorded in party state so repeated `/start party` commands do not post duplicates; when an announcement fails, running the command again retries it. The slash command's temporary success reply is deleted after the announcement is posted. Its BitChord member name is **HSoCrack**, and its member avatar is taken directly from the Discord bot account's current profile picture. The avatar is requested as a 256 px PNG; when HSoCrack reconnects to a saved party, it refreshes the same member identity using the saved party token rather than adding another device. The returned invite link opens the regular BitChord invite page and deep-links into the BitChord app, so you can join the room with its code. HSoCrack reconnects only to the party it created; it does not take over or join a party created by another user. Party members' devices must be able to resolve the track ID through an installed source for synchronized playback to work on those devices.

Every new or reused bot-hosted BitChord party is enforced at a fixed capacity of **8 devices**, including HSoCrack's host device. The bot sends the limit at creation and updates previously saved rooms through BitChord's host-only capacity control. This is independent of the number of people currently in the Discord voice channel.

When another BitChord member starts or changes the party's current song, HSoCrack reads the party playback state, searches each configured addon using title-plus-artist and title-only queries, and tolerates standard featured-artist/version metadata, and plays that audio into its fixed Discord voice channel. Remote pause, resume, and seek changes are mirrored when the matching track is loaded. Queue snapshots and queue changes are also read from the hosted party, so `/queue` reflects additions and reordering made on BitChord devices; playback state updates keep the active queue index current. HSoCrack does not send an empty `setQueue` frame when a party starts: the current Go backend can serialise that as `items: null` instead of the required empty array. When clearing an existing remote queue, HSoCrack uses BitChord's `queueClear` action so the backend retains an array. The bot ignores its own echoed BitChord updates so the Discord-to-party and party-to-Discord paths do not loop. The bot does not capture or relay BitChord's device audio; it resolves a separate stream through the configured addons.

The bot can end a party by removing its host membership and kicking current listeners. The public API does not provide a targeted ownership-transfer operation, so HSoCrack does not expose one.

## Tests and hosting

Run `npm test` and `npm run check`. Live Discord login, addon search/stream availability, voice output, speech recognition on the hosting machine, and the external BitChord party server require runtime credentials or network access and are not verified by source-level tests.

For deployment notes, see [deploy/QUAXLY.md](deploy/QUAXLY.md). Keep personal addon URLs, `.env`, Discord tokens, and party membership tokens private.
