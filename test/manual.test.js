import test from 'node:test';
import assert from 'node:assert/strict';
import { BOT_MANUAL_TITLE, BOT_MANUAL_LEGACY_TITLES, buildBotManualEmbeds } from '../src/discord/manual.js';

const EXPECTED_COMMANDS = [
  '/play',
  '/end everything',
  '/stop',
  '/fwd',
  '/lyrics',
  '/start party',
  '/end party',
  '/status',
];

test('publishes exactly the requested commands as separate embeds', () => {
  const embeds = buildBotManualEmbeds().map((embed) => embed.toJSON());

  assert.equal(embeds.length, EXPECTED_COMMANDS.length + 1);
  assert.deepEqual(embeds.slice(0, EXPECTED_COMMANDS.length).map((embed) => embed.title), EXPECTED_COMMANDS);
  assert.equal(embeds.at(-1).title, 'Activities');
  assert.ok(embeds.at(-1).description.includes('ported BitChord frontend'));
  assert.ok(embeds.at(-1).description.includes('https://7df9da61.bots.kravn.org/'));
  assert.ok(!embeds.at(-1).description.includes('0.0.0.0'));
  assert.equal(BOT_MANUAL_TITLE, '/play');
  assert.ok(BOT_MANUAL_LEGACY_TITLES.includes('Shared sessions and useful extras'));

  for (const embed of embeds) {
    assert.ok(embed.description?.trim(), embed.title + ' should have an explanation');
    assert.ok(embed.title.length <= 256);
    assert.ok(embed.description.length <= 4096);
  }
});

test('does not include unrequested commands in the pinned guide', () => {
  const content = buildBotManualEmbeds()
    .map((embed) => embed.toJSON())
    .map((embed) => embed.title + '\n' + embed.description)
    .join('\n');

  for (const command of [
    '/pause', '/resume', '/loop', '/shuffle', '/seek',
    '/previous', '/queue', '/mute', '/save',
  ]) {
    assert.ok(!content.includes(command), 'manual should omit ' + command);
  }
});
