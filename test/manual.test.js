import test from 'node:test';
import assert from 'node:assert/strict';
import { BOT_MANUAL_TITLE, BOT_MANUAL_LEGACY_TITLES, buildBotManualEmbeds } from '../src/discord/manual.js';
import { commandData } from '../src/discord/commands.js';
import { OBSOLETE_ROLES_MANUAL_DESCRIPTION, isObsoleteRolesManualMessage } from '../src/discord/manual.js';

const EXPECTED_COMMANDS = ['/play', '/end everything', '/stop', '/fwd', '/lyrics', '/start party', '/end party', '/status'];

test('publishes a simple quick guide with one short embed per command', () => {
  const embeds = buildBotManualEmbeds().map((embed) => embed.toJSON());
  assert.equal(embeds.length, EXPECTED_COMMANDS.length);
  assert.deepEqual(embeds.map((embed) => embed.title), EXPECTED_COMMANDS);
  assert.equal(embeds.some((embed) => embed.title === 'Roles'), false);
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


test('identifies and removes only the obsolete standalone Roles manual post', () => {
  const oldPost = {
    author: { id: 'bot-1' },
    content: '',
    embeds: [{ title: 'Roles', description: OBSOLETE_ROLES_MANUAL_DESCRIPTION }],
    components: [],
  };
  assert.equal(isObsoleteRolesManualMessage(oldPost, 'bot-1'), true);
  assert.equal(isObsoleteRolesManualMessage(oldPost, 'another-bot'), false);

  const currentManualWithOldEmbed = {
    ...oldPost,
    embeds: [
      { title: '/play', description: 'Play music.' },
      { title: 'Roles', description: OBSOLETE_ROLES_MANUAL_DESCRIPTION },
    ],
  };
  assert.equal(isObsoleteRolesManualMessage(currentManualWithOldEmbed, 'bot-1'), false);

  const currentRolesPanel = {
    ...oldPost,
    embeds: [{ title: 'HSoCrack Roles', description: 'Self-service role buttons.' }],
  };
  assert.equal(isObsoleteRolesManualMessage(currentRolesPanel, 'bot-1'), false);
});
