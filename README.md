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
| `/end everything` | Stop playback, clear the queue and history, reset repeat mode, and end the BitChord party. |
| `/start party` | Create a BitChord party hosted by the bot. |
| `/end party` | End the bot-hosted BitChord party. |
| `/transfer ownership` | Show a selection menu of the current BitChord party members. |
| `/status` | Show voice, addon, playback, queue, voice-recognition, party, and auto-reset status. |
| `/save` | Any member of the configured server can protect the current playback state from automatic cleanup until the next midnight in the configured time zone. |

`/play` results are private to the person who ran the search, and only that person can use the resulting selection menu. Menus expire after two minutes.

### BitChord ownership handoff limitation

The public BitChord party protocol currently provides host succession when the host leaves, but does not provide a direct action to nominate a particular member. The bot therefore only completes a selected handoff when that person is the **only other member** in the party; the server then has exactly one possible member to promote. When multiple other members remain, the menu explains that the requested target cannot be guaranteed and the bot leaves the party unchanged.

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
- Ordered addon chain: primary Ephemera plus up to two optional fallback addon manifests. Search falls through on errors/no results; stream failures trigger a fresh title-and-artist lookup on each fallback, and only a matching recording is played.
- BitChord-compatible addon transport: BitChord-style User-Agent, manifest-declared setting defaults, encoded search/stream parameters, redirect handling, and bounded `429 Retry-After` backoff.
- FFmpeg decodes to Discord-compatible 48 kHz stereo PCM. Discord voice encodes the output for its voice connection.
- Quality selection prefers the highest manifest-declared non-Atmos option. Atmos-only options are excluded. Discord voice playback is stereo output, not Dolby Atmos passthrough or bit-perfect lossless.
- Persistent queue, playback history, settings, party membership, and `/save` expiry are stored in `data/state.json`.

The bot updates the fixed voice channel status to `{Song Name} • {Artist Name}` when the current song changes, and clears it when playback becomes idle. Grant **Set Voice Channel Status** in the configured channel.

## Requirements and setup

- Node.js 22.12 or newer.
- A Discord bot application and bot token.
- A fixed Discord server ID and voice-channel ID.
- FFmpeg (provided by `ffmpeg-static` by default).
- `sherpa-onnx-node` and the small Vosk ONNX model for local voice recognition.

1. Copy `.env.example` to `.env`.
2. Put your newly reset bot token in `DISCORD_TOKEN`. Do not share or commit it.
3. Set `DISCORD_GUILD_ID` and `DISCORD_VOICE_CHANNEL_ID`.
4. Set the private addon URL in `ADDON_MANIFEST_URL`; optional fallback URLs can be set in `ADDON_FALLBACK_1_MANIFEST_URL` and `ADDON_FALLBACK_2_MANIFEST_URL`.
5. Install dependencies with `npm install`.
6. Start with `npm start`.

The bot registers these slash commands automatically to the one configured server on startup. The OAuth2 install link needs the `bot` and `applications.commands` scopes. Required bot permissions include View Channel, Connect, Speak, and Set Voice Channel Status. It does not need Message Content Intent because text commands have been removed.

## BitChord party behavior

The configured default party API is `https://api.bitchord.kushagrasingh.in`. The bot can create its own party and reconnect only to a party it created. It does not join a party created by another user. Party members' devices must be able to resolve the track ID through an installed source for synchronized playback to work on those devices.

The bot can end a party by removing its host membership and kicking current listeners. Ownership transfer uses the protocol's host-leaves succession behavior as described above; the bot does not claim to support a targeted handoff when multiple members could inherit host status.

## Tests and hosting

Run `npm test` and `npm run check`. Live Discord login, addon search/stream availability, voice output, speech recognition on the hosting machine, and the external BitChord party server require runtime credentials or network access and are not verified by source-level tests.

For deployment notes, see [deploy/QUAXLY.md](deploy/QUAXLY.md). Keep personal addon URLs, `.env`, Discord tokens, and party membership tokens private.
