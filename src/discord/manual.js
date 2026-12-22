import { EmbedBuilder } from 'discord.js';

export const BOT_MANUAL_TITLE = 'HSoCrack — Quick guide';

export function buildBotManualEmbeds() {
  const make = (title, lines) => new EmbedBuilder()
    .setColor(0xfd3f57)
    .setTitle(title)
    .setDescription(lines.join('\n'));
  return [
    make(BOT_MANUAL_TITLE, [
      'Welcome to HSoCrack! Use the slash commands below to control music and shared listening sessions.',
      '',
      'To get started, run **/play** with a song, artist, or album. Pick the version you want from the results and HSoCrack will play it or place it in the queue.',
      '',
      'When something is already playing, adding another song will not interrupt it. New picks wait in the queue.',
      '',
      'Some playback controls may be limited to members with the DJ role or server management permissions.',
    ]),
    make('Finding and controlling music', [
      '**/play song:** Search for a song, artist, or album, then choose a result from the menu.',
      '**/pause** — Pause the current song.',
      '**/resume** — Continue where playback stopped.',
      '**/previous** — Return to the previous song.',
      '**/seek time:** Jump to a position. Use a format like `1:25` or enter seconds like `85`.',
      '**/stop** — Stop playback and clear the upcoming queue.',
    ]),
    make('Managing the queue', [
      '**/queue** — See what is playing and what is coming up next.',
      '**/shuffle** — Randomize the upcoming songs.',
      '**/loop mode:** Choose `Off`, `Current track`, or `Queue`.',
      '',
      'The current song keeps playing while you add tracks. The selected song is placed after anything already waiting.',
    ]),
    make('Shared sessions and useful extras', [
      '**/start party** — Start a shared listening session. The bot posts an invite and QR code in the party channel.',
      '**/mute** — During a shared session, silence HSoCrack in the Discord voice channel without stopping the session. Run `/mute` again to undo your mute.',
      '**/end party** — End the shared session.',
      '**/end everything** — Stop playback, clear the queue, and end the session.',
      '**/lyrics** — Show lyrics for the song that is playing, when they are available.',
      '**/status** — Check the bot, voice connection, current song, and queue.',
      '**/save** — Keep the session from automatically resetting until the next midnight.',
    ]),
    make('Hands-free controls', [
      'Voice control starts with **“Hey Bit”**. Say the wake phrase followed by a command, or say “Hey Bit” first and give the command within nine seconds.',
      '',
      'Try saying:',
      '• “Hey Bit, play Blinding Lights.”',
      '• “Hey Bit, pause.” or “Hey Bit, resume.”',
      '• “Hey Bit, shuffle.”',
      '• “Hey Bit, seek to 1:25.”',
      '• “Hey Bit, start party.” or “Hey Bit, end party.”',
      '• “Hey Bit, status.”',
    ]),
  ];
}
