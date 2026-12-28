import test from 'node:test';
import assert from 'node:assert/strict';
import { BOT_MANUAL_TITLE, BOT_MANUAL_LEGACY_TITLES, buildBotManualEmbeds } from '../src/discord/manual.js';
import { commandData } from '../src/discord/commands.js';

const EXPECTED_COMMANDS = ['/play', '/end everything', '/stop', '/fwd', '/lyrics', '/start party', '/end party', '/status'];

test('publishes a simple quick guide with one short embed per command', () => {
  const embeds = buildBotManualEmbeds().map((embed) => embed.toJSON());
  assert.equal(embeds.length, EXPECTED_COMMANDS.length + 1);
  assert.deepEqual(embeds.slice(0, EXPECTED_COMMANDS.length).map((embed) => embed.title), EXPECTED_COMMANDS);
  assert.equal(embeds.at(-1).title, 'Roles');
  assert.ok(embeds.at(-1).description.includes('1585217452701130833'));
  assert.equal(embeds.some((embed) => embed.title === 'BitChord Activity'), false);
  assert.equal(BOT_MANUAL_TITLE, 'HSoCrack — Quick Guide');
  assert.ok(BOT_MANUAL_LEGACY_TITLES.includes('/play'));
  for (const embed of embeds) {
    assert.ok(embed.description?.trim(), embed.title + ' should have an explanation');
    assert.ok(embed.title.length <= 256);
    assert.ok(embed.description.length <= 4096);
  }
});

test('keeps optional and internal commands out of the quick guide', () => {
  const content = buildBotManualEmbeds().map((embed) => embed.toJSON())
    .map((embed) => embed.title + '\n' + embed.description).join('\n');
  for (const command of ['/pause', '/resume', '/loop', '/shuffle', '/seek',
    '/previous', '/queue', '/mute', '/save']) {
    assert.ok(!content.includes(command), 'manual should omit ' + command);
  }
});


test('does not register the removed Minecraft connect slash command', () => {
  assert.equal(commandData.some((command) => command.name === 'minecraft'), false);
});
