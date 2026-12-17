# BitChord Discord Bot

Private repository for the BitChord-powered Discord music bot.

## Project status

The repository is initialized and private. The bot source package is being provided separately as a downloadable archive in the ChatGPT conversation; upload/extract that package here to populate the source tree.

## Intended deployment

The project is designed for Node.js 22.12+ or Docker. It uses the Serein Ephemera addon and the public BitChord Listen Together create protocol.

## Configured behavior

- Fixed Discord voice channel; reconnects automatically.
- Slash commands and `!b` text aliases.
- Creates its own BitChord Listen Together parties only.
- Does not join parties created by other users.
- Optional voice commands: `Hey BitChord`, `BitChord`, and `Hey Clanker`.
- `Hey Clanker` replies include "Yes, master."
- No volume command, 24/7 toggle, join/leave, or voice/text channel setup commands.

## Required private configuration

Set these in the host's secret/environment-variable panel after uploading the source package:

- `DISCORD_TOKEN`
- `DISCORD_CLIENT_ID`
- `DISCORD_GUILD_ID`
- `DISCORD_VOICE_CHANNEL_ID`

Never commit `.env`, Discord bot tokens, BitChord party membership tokens, or hosting credentials. The Discord token previously pasted into chat must be reset; only put its replacement into your host's private settings.

## References

- [Official BitChord repository](https://github.com/kushagrasinghx/BitChord)
- [Serein Ephemera addon manifest](https://serein.gaury.dev/addon/ephemera/c_9S_mkmYpFHx6CckJUW3Mw16yiaCOcaBT-PbtwpWYc5I/manifest.json)

This bot implements the public BitChord HTTP addon and Listen Together protocols; it does not bundle or compile the Android app. Review the official repository's GPL-3.0 license before redistributing adapted source.
