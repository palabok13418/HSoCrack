import test from 'node:test';
import assert from 'node:assert/strict';
import { BOT_MANUAL_TITLE, buildBotManualEmbeds } from '../src/discord/manual.js';

test('builds a human-readable manual containing every current slash command', () => {
  const embeds = buildBotManualEmbeds().map((embed) => embed.toJSON());
  const content = embeds.map((embed) => embed.title + '\n' + embed.description).join('\n');

  assert.equal(embeds[0].title, BOT_MANUAL_TITLE);
  for (const command of [
    '/play', '/pause', '/resume', '/previous', '/seek', '/stop',
    '/queue', '/shuffle', '/loop', '/start party', '/mute',
    '/end party', '/end everything', '/lyrics', '/status', '/save',
  ]) {
    assert.ok(content.includes(command), 'manual should explain ' + command);
  }
  assert.doesNotMatch(content, /\baddons?\b|Ephemera|Audius|Jamendo|YouTube Music|LRCLIB/i);
  assert.match(content, /Hey Bit/);
});

test('manual content fits Discord embed description limits', () => {
  for (const embed of buildBotManualEmbeds()) {
    const json = embed.toJSON();
    assert.ok(json.title.length <= 256);
    assert.ok(json.description.length <= 4096);
  }
});
