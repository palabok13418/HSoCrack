# Kravn deployment

HSoCrack is a Node.js-only Discord bot. Use the Node.js runtime in Kravn; do not select the Python image.

## Startup settings

- **Language:** Node.js
- **Version:** Node.js 24 (Node.js 22 is also supported)
- **Main file:** leave blank to use `package.json`'s `main` field, or set it to `scripts/start.js`
- **Start command:** `npm start`
- **Repository:** `https://github.com/palabok13418/HSoCrack`
- **Branch:** `main`
- **GitHub token:** leave empty while the repository remains public

Kravn installs dependencies from `package.json` on the first start and when the package metadata changes. Do not upload `node_modules`; it will be installed on the host.

## Required environment

Upload the private environment file in the same root folder as `package.json` for the remaining settings, or use the private environment settings in the panel. HSoCrack automatically recognizes `.env`, `env`, and `HSoCrack-Kravn.env`. To choose another filename, set `DOTENV_CONFIG_PATH` to that path. Never commit the real bot token or private addon URL to GitHub.

**Already configured in your Kravn website:** keep `DISCORD_TOKEN` and `DISCORD_GUILD_ID` in the panel. Do not duplicate either value in the private environment file. HSoCrack reads these exact environment variable names at runtime. The panel must expose them to the Node.js process as `DISCORD_TOKEN` and `DISCORD_GUILD_ID`.

Set these remaining required values in the private environment file or panel:

```dotenv
DISCORD_VOICE_CHANNEL_ID=your_fixed_voice_channel_id
ADDON_MANIFEST_URL=your_private_addon_manifest_url
```

The remaining settings have defaults in `.env.example`. In particular, the BitChord party API and the announcement/manual channel IDs are already configured for this bot unless you override them.

Kravn's Startup token field can provide the bot token; make sure it maps to `DISCORD_TOKEN`.

## FFmpeg audio playback

On Linux, HSoCrack installs a checksum-pinned BtbN FFmpeg 9.1 static build at startup and verifies it with a SHA-256 check plus a local PCM smoke test. This avoids the DNS-related SIGSEGV found with the John Van Sickle binary bundled by `ffmpeg-static` on some container hosts. Windows and macOS continue using `ffmpeg-static`. Keep `FFMPEG_PATH` blank unless you have uploaded or installed a separate FFmpeg executable. The first Linux startup downloads the verified build from the BtbN FFmpeg-Builds GitHub release.

## Start with the low-resource profile

Kravn's free plan currently lists 384 MB RAM, 1 GB disk, and 30% of one CPU core. Start with these features disabled:

```dotenv
AUTOMIX_ENABLED=false
VOICE_COMMANDS_ENABLED=false
```

Music playback, the Discord slash commands, BitChord party hosting/relay, and the synced `/lyrics` command remain available. The synced lyric provider chain does not rely on the AutoMix ONNX model.

AutoMix uses local ONNX beat analysis and FFmpeg transition processing. Voice control uses a local Vosk ONNX model and the Node.js `sherpa-onnx-node` native binding. Both can add memory and CPU load. Enable them only after watching Kravn's resource monitor while the bot is actively playing music.

To enable voice control later, install/download the Vosk model from the console with `npm run model:download`, then set `VOICE_COMMANDS_ENABLED=true`. To enable AutoMix, set `AUTOMIX_ENABLED=true`. Restart the bot after changing environment variables.

## Deploy and verify

1. Link the public GitHub repository in Kravn's Startup tab and select branch `main`.
2. Add the required environment variables privately.
3. Select Node.js 24 and start the bot with `npm start`.
4. Confirm the console reports a Discord login and a connection to the configured voice channel.
5. Run `/status` in Discord. Confirm the bot version, voice connection, addon health, and playback status.

Run `npm test` and `npm run check` before pushing future changes. The GitHub workflow tests both Node.js 22 and 24.

## Important hosting notes

- Kravn pulls the selected Git branch when the bot restarts. Push updates to `main`, then restart the bot from the panel.
- Keep `.env`, tokens, private addon URLs, and party credentials out of GitHub.
- The former Discord Activity frontend and its web server have been removed. This deployment currently starts the bot only; the replacement server-only messaging and personalized-account web app is planned separately and is not included yet.
- If the bot restarts or is killed, check the Kravn RAM/CPU monitor before enabling optional ONNX features.
