# Quaxly deployment (free tier)

Quaxly advertises a free tier with no credit card, up to three bots sharing 512 MB RAM, encrypted environment secrets, and 24/7 hosting. Those are provider claims, not a guarantee that this particular bot will fit or that voice receive is supported by every host network. Test it before relying on it.

## Deploy

1. Create a Quaxly account at https://quaxly.com/.
2. Upload this project folder (do not upload `.env`, `node_modules`, `models`, or `data/state.json`).
3. Set the start command to `npm start` and install/build command to `npm install`.
4. Add the required environment variables from `.env.example` in Quaxly's encrypted secrets panel.
5. Set `DISCORD_TOKEN` to the newly reset bot token. Never commit it to a repository or send it in chat.
6. Set `DISCORD_GUILD_ID` and `DISCORD_VOICE_CHANNEL_ID` for the main server. For each additional server (up to 10), set a matching `DISCORD_GUILD_ID_N` and `DISCORD_VOICE_CHANNEL_ID_N` pair. The optional `BITCHORD_PARTY_ANNOUNCEMENT_CHANNEL_ID_N` controls where that server's party QR code is posted.
7. Keep the `data` directory persistent: the main server uses `state.json`, and additional servers use one state file per guild ID.
8. Deploy and read the live logs. The bot registers slash commands and joins the fixed voice channel in every configured server.

## Voice recognition caveat

Spoken commands are optional and disabled by default. Voice recognition uses the sherpa-onnx-node native addon and a small Vosk ONNX model. The model is downloaded during the build with `npm run model:download`; set `VOICE_COMMANDS_ENABLED=true` to enable listening automatically after each restart. The model uses additional memory and CPU. If the model or binding cannot load, slash and text commands still work. Do not enable voice recognition until you are comfortable with the bot processing live audio in that voice channel; utterances are processed in memory and are not saved by this project.

## Required Discord setup

Enable the **Message Content Intent** in the Discord Developer Portal if you want `!b` text aliases. Slash commands do not need that privileged intent. Invite the bot with scopes `bot` and `applications.commands`, and grant View Channel, Send Messages, Embed Links, Read Message History, Connect, and Speak. The bot must be allowed to connect to each configured voice channel and to post in any configured party-announcement channel.
