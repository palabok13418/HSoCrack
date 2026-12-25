# HSoCrack — BitChord Discord Music Bot

A self-hostable Node.js Discord music bot that uses BitChord-compatible addon sources for playback and can host its own BitChord Listen Together party.

## Commands

The bot uses slash commands only. The old `!b` message-command system has been removed.

| Command | Behavior |
|---|---|
| `/play query:` | Enter a song name to search, or paste a public Spotify, Apple Music, YouTube Music, or Tidal playlist link. HSoCrack detects playlist links automatically. |
| `/pause` | Pause playback. |
| `/resume` | Resume paused playback. |
| `/loop mode:` | Set repeat to Off, Current track, or Queue. |
| `/shuffle` | Shuffle upcoming songs. |
| `/seek time:` | Seek within the current song, such as `1:25` or `85`. |
| `/previous` | Play the previous song in playback history. |
| `/stop` | Stop playback and clear the queue. |
| `/queue` | Show the current song and up to 20 upcoming songs. While the bot hosts a shared party, this uses the live party queue. |
| `/lyrics` | Open one private live lyrics message that advances the highlighted line using the song’s synced timing and follows playback, pauses, and seeks. Plain-text-only results are not shown. |
| `/mute` | During a shared BitChord party, silence HSoCrack's Discord audio output for everyone in the fixed voice channel without pausing party playback. Each caller's mute request clears when they leave the voice channel; running `/mute` again toggles their request off. |
| `/end everything` | Stop playback, clear the queue and history, reset repeat mode, and end the BitChord party. |
| `/start party` | Create a standard, invite-code BitChord party hosted by the bot, then post its QR code, party code, and app/site links in the configured announcement channel. |
| `/end party` | End the bot-hosted BitChord party. |
| `/status` | Probe all three addon slots (manifest, search, stream resolution), and show bot version, voice-call users, playback, party, and auto-reset status. |
| `/save` | Any member of the configured server can protect the current playback state from automatic cleanup until the next midnight in the configured time zone. |

`/play` song-search results are private to the person who ran the search, and only that person can use the resulting selection menu. Menus expire after two minutes. Playlist imports read public playlist metadata and resolve each track through the configured addon sources, so the playlist provider does not need to supply the audio stream. Imports respect the remaining queue capacity; entries that cannot be matched are skipped. Spotify's public embed lookup returns at most 100 tracks per playlist.

## Bot command guide\n\nHSoCrack keeps a pinned, automatically refreshed command guide in channel `1584767775778545734` by default. Set `BOT_MANUAL_CHANNEL_ID` to use another text channel. The guide is written for server members and contains the slash commands and voice-control examples without internal provider details. Give the bot **View Channel**, **Send Messages**, **Embed Links**, and **Read Message History** in that channel; **Manage Messages** lets it pin the guide.\n\n## Self-service roles

HSoCrack posts a pronoun and text-color picker in Discord channel `1585217452701130833` by default. Members can combine any of `he`, `him`, `she`, `her`, `they`, `them`, and `Elation` into one custom pronoun role (for example, `he/him/they/them`). Choices must be entered with slashes only, in any order; HSoCrack normalizes them and creates the combined role when it is first selected. `Nothing` is available as a standalone choice. Members can change their pronoun combination at any time and can also choose a name color from red through violet. Set `BOT_ROLES_CHANNEL_ID` to use another channel. The bot needs **Manage Roles**, and its highest role must be above the self-service roles it creates.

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

If the wake phrase and command are spoken in two separate utterances, the command is accepted for nine seconds after the wake phrase. Voice commands use the same playback permissions as slash commands. Voice recognition is disabled by default for low-memory hosts. On Kravn's small plan, keep `VOICE_COMMANDS_ENABLED=false`. On a host with enough memory, first install `sherpa-onnx-node@2.0.4`, then set `VOICE_COMMANDS_ENABLED=true` and download the small ONNX model with:

```bash
npm run model:download
```

The recognizer uses one CPU thread. Audio is processed in memory and is not written to disk. Discord's voice receive API is undocumented and its stability is not guaranteed by `@discordjs/voice`; treat voice recognition as experimental.

## Playback and addon behavior

- Fixed voice channel: the bot joins the configured channel on startup and reconnects if moved or disconnected. There are no join, leave, voice-channel setup, text-channel setup, or 24/7 toggle commands.
- Ordered song-source chain: primary Ephemera plus up to two optional BitChord addon manifests, followed by optional Jamendo and Audius catalogue fallbacks. Search and party-title matching continue across sources; stream failures trigger a fresh title-and-artist lookup and only a matching recording is played.
- Jamendo: optional full-length MP3 VBR fallback using `JAMENDO_CLIENT_ID` from [Jamendo's developer portal](https://devportal.jamendo.com/). Only supported Creative Commons licences are selected. The API is for non-commercial use; follow each track's attribution/licence conditions. Its catalogue does not include every mainstream release.
- Audius: optional additional source. Discord voice redistribution is disabled by default; set `AUDIUS_RESTREAM_AUTHORIZED=true` only after verifying permission to relay selected tracks. A public stream URL is not itself redistribution permission.
- BitChord-compatible addon transport: BitChord-style User-Agent, manifest-declared setting defaults, encoded search/stream parameters, redirect handling, and bounded `429 Retry-After` backoff.
- FFmpeg decodes to Discord-compatible 48 kHz stereo PCM. Linux uses a checksum-pinned BtbN static build installed and smoke-tested at startup; Windows/macOS use `ffmpeg-static`. Discord voice encodes the output for its voice connection.
- Quality selection prefers the highest manifest-declared non-Atmos option. Atmos-only options are excluded. Discord voice playback is stereo output, not Dolby Atmos passthrough or bit-perfect lossless.
- Spoken replies use the bundled `text2wav` eSpeak NG WASM engine. The `postinstall` script and startup wrapper apply a small Node-specific loader guard so Node 22 reads the local WASM file through its filesystem loader instead of passing a filesystem path to browser `fetch()`. The startup check also covers hosts that retain `node_modules` across restarts.
- Persistent queue, playback history, settings, party membership, `/save` expiry, and the active track’s playback-position checkpoint are stored in `data/state.json`. The bot saves the current position every three seconds and resumes interrupted playback from the latest checkpoint after a restart.
- `/status` runs independent health checks against each configured addon; stream testing resolves a stream URL but does not start playback or expose signed stream URLs in chat.
- AutoMix analyzes 30-second outro/intro excerpts with the Beat This! ONNX beat/downbeat model plus a separate chroma-based musical-key estimate and vocal-band DSP pass. It only blends confident beat grids, rejects confidently distant Camelot keys, shortens overlaps when both excerpts have high vocal-band activity, and uses pitch-preserving FFmpeg tempo correction up to 8% during the overlap before restoring normal speed. The outgoing tail gets a decaying reverb/delay, and the incoming track is briefly ducked when vocal-band activity overlaps. Transition FFmpeg output is prebuffered for one second and aligned to the live outgoing playback clock before handoff; if setup drifts too far, the blend is canceled and the original stream continues to its natural end instead of switching to stale PCM. These key/vocal metrics are conservative spectral heuristics, not a second neural model or true vocal stem separation.
- `/lyrics` resolves genuinely synced TTML lyrics using the same provider chain as AutoMix—lrc.red, PaxSenix, BiniLyrics, Better Lyrics, LyricsPlus, then Unison—and displays them in one private live message. The highlighted line advances against the playback clock and responds to pause, resume, and seek changes. It does not fall back to plain-text lyrics. Unison results include the required song and contributor credit.
- Lyric Mixing is a sub-feature of AutoMix. For both songs, it tries syllable/rich-sync lyric sources in this order: lrc.red, PaxSenix, BiniLyrics, BetterLyrics, LyricsPlus, then Unison. It only accepts TTML with real timed spans; unsynced text and line-only results are rejected. The planner compares common words/phrases with each song's distinct words, looks for a safe end-of-phrase boundary in the outgoing song, and places the incoming lyric cue near a downbeat. Shared phrases can produce a call-and-response transition; otherwise it favors a phrase-contrast blend. Lyrics are processed transiently in memory and are not written to the bot's persistent state or printed in logs. If either song has no usable syllable timing, AutoMix keeps its existing beat/key/vocal plan rather than failing the transition.
- During a BitChord party, the bot does not change the party server's shared song timing or tempo. While the current party song plays, it resolves and analyzes the next remote queue item and caches its stream URL; when BitChord announces that song, HSoCrack reuses the prepared track and cached URL and adds a short delayed tail from the previous Discord audio. The party clients remain in control of the shared playback clock.

The bot updates the fixed voice channel status to `{Song Name} • {Artist Name}` when the current song changes, and clears it when playback becomes idle. Grant **Set Voice Channel Status** in the configured channel. The `/mute` command silences only the bot's Discord-facing PCM output; the BitChord party playback clock and remote party devices continue normally. Discord delivers one bot audio stream to the whole voice channel, so this mute is channel-wide rather than per-listener. Mute requests are in-memory and automatically cleared for a caller when they leave the configured Discord voice channel.

## Server web app

The member web server still runs beside the bot on Kravn during the staged migration. Cloudflare now builds and serves the public `/assets/*` website files and `/icons/*` SVGs from Workers Static Assets, while missing assets and dynamic routes temporarily fall back to Kravn. Kravn continues to expose `/healthz` and the read-only Now Playing Activity at `/activity`. OAuth, member APIs, and the encrypted member database have not yet moved to Cloudflare; do not remove their Kravn settings or data until the D1 migration is complete.

### Dashboard greeting

The dashboard uses a fixed library of exactly **200 handcrafted greetings**: ten variations for each of five weather categories across four Stockton local-time periods. The server selects a greeting using Stockton's current weather from Open-Meteo and the `America/Los_Angeles` time zone. Each greeting is 5–10 words and uses the member's first name. No local AI model, browser inference, Stockton news feed, or community-events feed is used. If live weather is unavailable, the dashboard uses a neutral time-based fallback rather than guessing the conditions.

### Discord Activity — Now Playing

The read-only Activity is served at the host root when Discord loads its iframe (detected by Discord's `frame_id`, `instance_id`, and `platform` query parameters), and can also be previewed directly at **https://7df9da61.bots.kravn.orgactivity**. Regular browser visits to `/` continue to show the existing member login/dashboard. It reads the active track from the bot's persisted `STATE_FILE`, shows the current track and progress, and displays syllable-synchronized TTML lyrics using the same provider chain as `/lyrics`. It does not expose playback, queue, favorite, or device controls.

Artwork lookup follows BitChord's provider order: Mus-API's Apple Music artwork resolver supplies the high-resolution static cover and Apple motion artwork first; Tidal video covers and the community canvas index are fallback animated sources. Static artwork already attached to the bot track is a last-resort still image. `MUS_API_BASE_URL` is optional; it defaults to `https://mus-api.palabokmagtiis.workers.dev`.

The Activity uses the existing `DISCORD_CLIENT_ID` (default `1582977609359294616`), `DISCORD_OAUTH_CLIENT_SECRET`, `DISCORD_GUILD_ID`, and `DISCORD_TOKEN`. No new secret or package dependency is required. Its backend exchanges the SDK authorization code, verifies the user belongs to the configured guild, and issues a short-lived Activity session. Playback snapshots are read from the same `STATE_FILE` path used by the bot process.

**Discord Developer Portal setup (required before launch):**

1. Under **Activities → URL Mappings**, add `/` → `7df9da61.bots.kravn.org`. Discord launches the Activity at the mapped root; the server detects the Activity iframe query parameters so the public member web app at the ordinary root is unchanged. This also maps same-origin API/media routes through Discord's proxy.
2. Add `/sdk` → `esm.sh`. The Activity loads the Embedded App SDK from `/sdk/@discord/embedded-app-sdk@2.5.0?bundle`.
3. Under **Activities → Settings**, enable **Activities**. Discord automatically creates the default **Launch** Entry Point command.
4. Under **OAuth2 → Redirects**, add the placeholder `https://127.0.0.1`. The Embedded App SDK handles returning the user to the Activity after authorization.
5. Test from the server's App Launcher in a voice call. During development, Discord limits non-distributed Activities to members of the application's developer team.

The Activity and its adapted BitChord presentation/provider logic are GPL-3.0-only. Open-source notices are accessible from the Activity footer at **Open-source notices**; see `assets/activity/NOTICE.md` and `assets/activity/LICENSE-GPL-3.0.txt`.

The current page supports first-time Discord account linking. The app remains restricted to the approved group from the one configured Discord server; it is not an open-registration site. Email magic-link sign-in, passkeys, full profiles, and member messaging are follow-on stages.

The login page keeps its original layout and styling; only the Discord login button uses Discord blue with the Discord logo. Its background uses the SVG already stored at **`assets/web/d8680b1c1576ecc8.svg`**, served at `/assets/web/d8680b1c1576ecc8.svg`. The existing dark gradient overlay remains unchanged.

### Grades and private Jupiter checks

The Grades container supports local screenshot OCR, manual editing, and an on-demand Jupiter Ed check. A member can save their student ID/username, password, school name, city, and region code in an account-bound encrypted credential envelope. Selecting **Check grades now** starts a fresh, one-use Lightpanda headless browser context; browser automation is not launched when the music bot starts. The checker attempts to read four course percentages and updates only that member's saved grades when all four are readable. CAPTCHA, MFA, and other verification prompts stop the run rather than being bypassed. When Jupiter does not provide letter grades, the app estimates them from a conventional percentage scale and flags them for review. Screenshot OCR and manual entry remain available. Lightpanda is an opt-in runtime dependency and is not installed by the default Kravn setup. Run `npm run install:jupiter-browser` only when automated Jupiter checks are needed; manual and screenshot entry continue to work without it.

### Account sign-in and profiles

The Discord OAuth2 authorization settings for the app are:

- **Client ID:** `1582977609359294616`
- **Response type:** `code` (authorization code grant)
- **Scopes:** `identify email`
- **Cloudflare callback URI to register:** `https://hsocrack.palabokmagtiis.workers.dev/` (including the trailing slash)
- **Direct Kravn fallback URI to keep registered:** `https://7df9da61.bots.kravn.org` (no trailing slash)
- The app creates the authorization URL dynamically and adds a one-time `state` value and PKCE S256 challenge.

The web app generates and validates a unique OAuth2 `state` value for every attempt and uses PKCE S256. Register both callback URLs in Discord Developer Portal > Applications > HSoCrack > OAuth2 > Redirects: `https://hsocrack.palabokmagtiis.workers.dev/` (Cloudflare, with trailing slash) and `https://7df9da61.bots.kravn.org` (direct Kravn fallback, without trailing slash). Keep Kravn's `WEB_DISCORD_REDIRECT_URI` set to `https://7df9da61.bots.kravn.org`. Requests arriving through the authenticated Cloudflare Worker use the exact Cloudflare callback for both authorization and token exchange. The server also accepts callbacks at `/` and `/auth/discord/callback`; the selected `redirect_uri` must match a URL registered in Discord. The app generates its own one-time state and PKCE parameters; do not replace the dynamic `/auth/discord` flow with a static authorization URL.

- First-time account linking uses Discord OAuth2 with the `identify` and `email` scopes. The app imports the Discord username, avatar, and email after the member authorizes access. Discord's `identify` scope provides the stable Discord user ID and basic profile; `email` adds the email field to the current-user response.
- Initial enrollment is restricted to the four Discord usernames approved by the server owner. After a successful first login, the app stores the account's immutable Discord user ID and uses that ID—not the changeable username—as the lasting identity.
- The backend checks the configured Discord server before granting role-based sessions. Access is granted to either the original approved members (immutable user IDs are preferred; username allowlist is a legacy fallback) **or** anyone holding role `1585749786731225138` in that server. Previously linked accounts do not bypass the check; role-based sessions are revalidated.
- There is exactly **one** private app-email override, for the server owner's account only. It replaces the email returned by Discord for that account; the other approved members use the email returned by their own Discord OAuth2 login. Keep the owner's single override, approved usernames, OAuth client secret, and other account settings in private server environment variables or the private database; never commit member names, usernames, email addresses, or OAuth secrets to this public repository.
- After a member has linked their Discord account once, later sign-ins use passwordless email magic links or a registered passkey. Magic links are sent to the verified email attached to the app account; an owner email override must be verified before it can be used for sign-in.
- Each account can register up to **five passkeys**. Passkeys are added after the initial Discord OAuth2 account link, can be individually renamed and revoked in account settings, and are tied to that account. A verified email magic link remains the recovery/sign-in fallback if a member loses access to a passkey.
- Accounts meeting neither access condition are denied and receive persistent hashed IP and browser-profile device bans. The device identifier is a long-lived HttpOnly cookie, not hardware fingerprinting; clearing cookies or switching browser profiles creates a different device token. IP bans use the TCP peer address unless `WEB_TRUST_PROXY=true` is enabled for a trusted one-hop proxy that overwrites `X-Forwarded-For` and does not expose the app port directly. Shared public IPs can affect multiple people, so proxy trust must be verified before enabling forwarded IPs.

### Messaging

The planned app will provide member-to-member messaging and personalized member accounts. The message model, profile customization fields, storage provider, account recovery, and moderation controls are not implemented yet.

The current listener serves the member-space page and `/healthz`. First-time Discord account linking is implemented. Passwordless email sign-in, passkeys, and member-to-member messaging remain follow-on work.

## Requirements and setup

- Node.js 22.23.4+ or Node.js 24.12+. Kravn's Node.js 24 image is the recommended choice.
- A Discord bot application and bot token.
- A fixed Discord server ID and voice-channel ID.
- FFmpeg (BtbN static build on Linux; `ffmpeg-static` on Windows/macOS).
- Local voice recognition is optional. It requires the `sherpa-onnx-node` native package and the small Vosk ONNX model; neither is installed by the base Kravn setup. Run `npm run install:voice-runtime` and `npm run model:download` only when enabling voice commands.
- The `assets/automix/model_beat_this_final0_q8.onnx` model and opt-in `onnxruntime-node` native runtime for CPU beat/downbeat detection. Run `npm run install:automix-runtime` before setting `AUTOMIX_ENABLED=true`; without it, AutoMix reports that the runtime is unavailable and ordinary playback continues.
- HSoCrack is built to run with the Node.js runtime; no second language runtime or helper process is needed.

1. Copy `.env.example` to a private environment file and place it in the same root folder as `package.json`. HSoCrack reads `.env`, `env`, or `HSoCrack-Kravn.env`; you can also set `DOTENV_CONFIG_PATH` to a different filename. On Kravn, upload that private file through the Files tab or configure its values in the panel.
2. On Kravn, keep `DISCORD_TOKEN` and `DISCORD_GUILD_ID` in the website's private environment settings; do not duplicate them in `.env`. The bot reads those exact environment variable names. On other hosts, provide both as private environment variables.
3. Set `DISCORD_VOICE_CHANNEL_ID` to the bot's permanent voice channel.
4. Set the private addon URL in `ADDON_MANIFEST_URL`; optional fallback URLs can be set in `ADDON_FALLBACK_1_MANIFEST_URL` and `ADDON_FALLBACK_2_MANIFEST_URL`. Each field accepts either the addon root URL or its full `/manifest.json` URL. HSoCrack normalises root URLs to `/manifest.json` and preserves query-string access credentials for `/search` and `/stream`. Keep these private URLs in Kravn's panel or private `.env` file; never paste them into chat or commit them.
5. Add `JAMENDO_CLIENT_ID` to enable Jamendo. Leave Audius relay disabled unless you have the required redistribution rights; only then set `AUDIUS_RESTREAM_AUTHORIZED=true`. Apple Music playlists are read directly from the public `music.apple.com` playlist page; no developer token or Apple Music account credentials are required. The Apple playlist must be public/shareable and its page must expose the track list.
6. Install dependencies with `npm install`.
7. Start with `npm start`.

The bot registers these slash commands automatically to the one configured server on startup. The OAuth2 install link needs the `bot` and `applications.commands` scopes. Required bot permissions include View Channel, Connect, Speak, and Set Voice Channel Status. The BitChord announcement channel also needs View Channel, Send Messages, Embed Links, and Attach Files. It does not need Message Content Intent because text commands have been removed.

## Addon troubleshooting

- **Connection failed / fetch failed:** HSoCrack retries transient network failures twice. If the source remains unreachable, check that the addon host resolves and is reachable from Kravn, and that its DNS, TLS certificate, and service are healthy.
- **HTTP 403 / access denied:** HSoCrack requests the protocol's `/manifest.json` route even when you paste an addon root URL, and carries private query-string credentials through to `/search` and `/stream`. If the manifest still returns 403, the addon host or its access gateway is refusing the request; check that the private URL is current and that the host permits requests from Kravn. A 403 HTML page is reported as an access error rather than an invalid-JSON error.
- **Ephemera HTTP 404:** Serein says personal Ephemera URLs expire after seven days or when your Discord authorisation expires, whichever comes first. Sign in again at [Serein Ephemera](https://serein.gaury.dev/ephemera), generate a fresh personal URL, and replace `ADDON_MANIFEST_URL` in Kravn.
- **`bitchordAuth` / Android attestation required:** This is not a public addon-protocol source for a headless bot. HSoCrack intentionally does not spoof or forge Android hardware-backed attestation. Remove that addon from the configured fallback list unless its provider offers an official server-side authentication method intended for bots.

Use only sources that explicitly permit server-side/headless clients. Search continues to the next configured source when a previous source is unreachable, denied, or unsupported.

## BitChord party behavior

The configured default party API is `https://api.bitchord.kushagrasingh.in`. The bot creates a standard BitChord party through the normal `POST /api/parties` endpoint and joins as its host device. After a new party is created, HSoCrack posts a PNG QR code and an embed containing one clickable link to that party's invite page plus **[Download BitChord App](https://github.com/kushagrasinghx/BitChord/releases)** in Discord channel `1583972980982030448` by default. The QR embed has no heading or image alt text, and the invite link appears only once (there is no duplicate invite button). Discord does not support assigning a custom link directly to the embedded QR image. Set `BITCHORD_PARTY_ANNOUNCEMENT_CHANNEL_ID` to override it. The bot needs View Channel, Send Messages, Embed Links, and Attach Files permissions in that channel. The announcement is recorded in party state so repeated `/start party` commands do not post duplicates; when an announcement fails, running the command again retries it. The slash command's temporary success reply is deleted after the announcement is posted. Its BitChord member name is **HSoCrack**, and its member avatar is taken directly from the Discord bot account's current profile picture. The avatar is requested as a 256 px PNG; when HSoCrack reconnects to a saved party, it refreshes the same member identity using the saved party token rather than adding another device. The returned invite link opens the regular BitChord invite page and deep-links into the BitChord app, so you can join the room with its code. HSoCrack reconnects only to the party it created; it does not take over or join a party created by another user. Party members' devices must be able to resolve the track ID through an installed source for synchronized playback to work on those devices.

When another BitChord member starts or changes the party's current song, HSoCrack reads the party playback state, searches each configured addon using title-plus-artist and title-only queries, and tolerates standard featured-artist/version metadata, and plays that audio into its fixed Discord voice channel. Remote pause, resume, and seek changes are mirrored when the matching track is loaded. Queue snapshots and queue changes are also read from the hosted party, so `/queue` reflects additions and reordering made on BitChord devices; playback state updates keep the active queue index current. HSoCrack does not send an empty `setQueue` frame when a party starts: the current Go backend can serialise that as `items: null` instead of the required empty array. When clearing an existing remote queue, HSoCrack uses BitChord's `queueClear` action so the backend retains an array. The bot ignores its own echoed BitChord updates so the Discord-to-party and party-to-Discord paths do not loop. The bot does not capture or relay BitChord's device audio; it resolves a separate stream through the configured addons.

The bot can end a party by removing its host membership and kicking current listeners. The public API does not provide a targeted ownership-transfer operation, so HSoCrack does not expose one.

## Kravn private FFmpeg asset access

The Linux DASH-capable FFmpeg executable is stored as a release asset in this private repository. The startup installer downloads it through GitHub's authenticated release-assets API and checks its pinned SHA-256. Set `GITHUB_RELEASE_TOKEN` in Kravn's private environment to the same fine-grained personal access token used by Kravn to clone the repository. It needs only **Contents: Read** for `HSoCrack`. The installer also checks `GIT_TOKEN` as a fallback if the host exposes that variable to the app process. Never print or commit this token.

## Kravn hosting

At startup, HSoCrack verifies the local `ffmpeg-static` executable and retries that package's installer if the binary is missing. The verified absolute path is passed to the bot, avoiding reliance on a host-level `ffmpeg` command or an invalid `FFMPEG_BIN` override. If the download cannot complete, the console reports the installer failure; set `FFMPEG_PATH` only when you have a separate FFmpeg executable installed.


HSoCrack is a Node.js-only project. On Kravn, select **Node.js 24**, deploy the public GitHub repository from the `main` branch, and let Kravn install the `package.json` dependencies. The package main entry is `scripts/start.js`, and the configured start command is `npm start`. Do not upload `node_modules`.

Kravn's free plan provides 384 MB RAM, 1 GB disk, and 30% of one CPU core. For that reason, `AUTOMIX_ENABLED=false` and `VOICE_COMMANDS_ENABLED=false` are the starter defaults. The React, React DOM, VGPU, and esbuild website-build dependencies now install only in the Cloudflare project; Cloudflare builds the supplied background bundle and static assets. The Lightpanda/Puppeteer browser runtime and AutoMix ONNX runtime are also excluded from the default dependency install. After Kravn installs the updated root `package.json`, run `npm run storage:trim` once to prune removed packages and clear npm's package cache. This does not delete bot state or configuration. OAuth, member APIs, and encrypted account storage are still temporarily on Kravn until the next migration stage.

See [the Kravn deployment guide](deploy/KRAVN.md) for the exact startup settings and environment variables.

## Tests and hosting

Run `npm test` and `npm run check`. Live Discord login, addon search/stream availability, voice output, optional speech recognition, and the external BitChord party server require runtime credentials or network access and are not verified by source-level tests. Keep personal addon URLs, `.env`, Discord tokens, and party membership tokens private.
