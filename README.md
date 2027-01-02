<p align="center">
  <img src="assets/web/hsocrack_logo.png" alt="HSoCrack logo" width="160" />
</p>

<h1 align="center">HSoCrack</h1>
<p align="center"><strong>Smart, Cracked at gaming, High Schoolers</strong></p>

<p align="center">
  <a href="https://palabok13418.github.io/HSoCrack/">Website</a>
  · <a href="https://github.com/palabok13418/HSoCrack">Repository</a>
  · <a href="LICENSE">License</a>
</p>

## What is HSoCrack?

HSoCrack brings together a Discord music bot and a web dashboard for music, games, movies, and community features.

## What it can do

- **Music in Discord** — Search for tracks, add public playlists, control playback, and view synced lyrics.
- **Listen together** — Start or end a shared BitChord listening party.
- **Web dashboard** — Explore the Music, Games, and Movies sections and personalize the app's appearance.
- **Community extras** — Server utilities and optional game-server integrations.

## Discord commands

A few commands to get started:

| Command | What it does |
| --- | --- |
| `/play query:` | Search for a song or provide a public playlist link. |
| `/pause` and `/resume` | Control playback. |
| `/queue` | View the current track and queue. |
| `/lyrics` | Show lyrics for the playing track. |
| `/start party` | Start a shared listening party. |
| `/end party` | End the shared listening party. |
| `/status` | Check the bot and playback status. |

Other commands include `/seek`, `/shuffle`, `/loop`, `/previous`, `/fwd`, `/stop`, `/mute`, `/save`, and `/end everything`.

## A look at the code

HSoCrack uses Discord slash commands. The `/play` command accepts a required search query or playlist link:

```js
new SlashCommandBuilder()
  .setName('play')
  .setDescription('Search for a song or paste a public playlist link.')
  .addStringOption((option) => option.setName('query')
    .setDescription('Song, artist, album, or Spotify / Apple Music / YouTube Music / Tidal playlist URL')
    .setRequired(true)
    .setMaxLength(500))
```

Playlist links are checked before they are processed. For example, the resolver only accepts public HTTPS URLs:

```js
function asHttpsUrl(raw) {
  let url;
  try {
    url = new URL(String(raw || '').trim());
  } catch {
    throw new Error('Paste a valid public playlist URL.');
  }
  if (url.protocol !== 'https:' || url.username || url.password) {
    throw new Error('Playlist links must use a public HTTPS URL.');
  }
  return url;
}
```

These are small excerpts from the project. See the full [slash-command definitions](src/discord/commands.js) and [playlist resolver](src/services/playlist-resolver.js) in the source.

## Run it yourself

You will need a supported Node.js version (see `package.json`), your own Discord application, and the configuration required by the features you plan to use.

```bash
git clone https://github.com/palabok13418/HSoCrack.git
cd HSoCrack
npm install
cp .env.example .env
```

Add your own settings to the private `.env` file, then start the bot:

```bash
npm start
```

Keep tokens, passwords, private URLs, and other credentials out of the README, screenshots, issues, and source control. Never commit a populated `.env` file.

## Development

Run the project's checks with:

```bash
npm test
npm run check
```

Some features also depend on external services and their own configuration, so local tests do not verify every live integration.

## More information

- [Deployment guides](deploy/)
- [Project documentation](docs/)
- [Security policy](SECURITY.md)
- [License](LICENSE)

