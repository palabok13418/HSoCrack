# BitChord Discord Bot

A private project archive for the BitChord-powered Discord music bot.

## Download the deployment package

Download **[BitChord-Discord-Bot-Quaxly.zip](./BitChord-Discord-Bot-Quaxly.zip)** and extract it before deploying to a Node.js/Docker host.

The archive includes the bot source, Dockerfile, Quaxly deployment notes, tests, and an `.env.example`.

## Bot configuration

Set these values in your hosting provider's private environment-variable settings:

- `DISCORD_TOKEN` — use a newly generated bot token. Never commit it.
- `DISCORD_CLIENT_ID` — Discord application ID.
- `DISCORD_GUILD_ID` — the one Discord server where the bot runs.
- `DISCORD_VOICE_CHANNEL_ID` — its fixed, permanent voice channel.

The project defaults to the supplied Serein Ephemera addon manifest and the public BitChord Listen Together service.

## Important behavior

- The bot stays in one configured voice channel and reconnects after disconnects.
- Supports slash commands and `!b` text aliases.
- Creates its own BitChord Listen Together parties only. It does not join parties created by others.
- Voice recognition is opt-in and supports `Hey BitChord`, `BitChord`, and `Hey Clanker`.
- `Hey Clanker` responses start with "Yes, master."
- No volume command, 24/7 toggle command, join/leave command, or channel setup commands.

## Runtime

- Node.js 22.12+
- `npm install`
- `npm start`
- Docker is supported; the included Dockerfile installs FFmpeg and espeak-ng.

Run `npm test` and `npm run check` before deployment.

## Security

**Do not commit `.env`, bot tokens, party membership tokens, or hosting credentials.** Use the hosting provider's secret/environment-variable panel. The token previously pasted into chat must be reset; only use the replacement token privately in your host.

## Project status

Automated local tests and source syntax checks passed at packaging time. A live Discord login, audio stream, voice receive path, and BitChord party connection still need verification after deployment.

## Protocol and licensing notes

This bot implements the public BitChord HTTP addon and Listen Together protocols; it does not compile the Android application. Refer to the [official BitChord repository](https://github.com/kushagrasinghx/BitChord) and its GPL-3.0 license when adapting or redistributing its source or protocol-related material.
