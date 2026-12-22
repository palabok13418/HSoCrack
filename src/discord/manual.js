import { EmbedBuilder } from 'discord.js';

export const BOT_MANUAL_TITLE = 'Shared sessions and useful extras';
export const BOT_MANUAL_LEGACY_TITLES = ['HSoCrack — Quick guide'];

export function buildBotManualEmbeds() {
  const make = (title, lines) => new EmbedBuilder()
    .setColor(0xfd3f57)
    .setTitle(title)
    .setDescription(lines.join('\\n'));
  return [
    make(BOT_MANUAL_TITLE, [
      '**/start party** — Start a shared listening session. The bot posts an invite and QR code in the party channel.',
      '**/mute** — During a shared session, silence HSoCrack in the Discord voice channel without stopping the session. Run `/mute` again to undo your mute.',
      '**/end party** — End the shared session.',
      '**/end everything** — Stop playback, clear the queue, and end the session.',
      '**/lyrics** — Show lyrics for the song that is playing, when they are available.',
      '**/status** — Check the bot, voice connection, current song, and queue.',
      '**/save** — Keep the session from automatically resetting until the next midnight.',
    ]),
  ];
}
