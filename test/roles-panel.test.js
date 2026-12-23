import test from 'node:test';
import assert from 'node:assert/strict';
import { PRONOUN_OPTIONS, TEXT_COLOR_OPTIONS, parsePronounInput, RolesPanelService } from '../src/discord/roles-panel.js';

test('accepts combined pronoun roles separated by commas, up to four', () => {
  assert.deepEqual(parsePronounInput('he/him'), ['he/him']);
  assert.deepEqual(parsePronounInput('SHE/HER, They/Them'), ['she/her', 'they/them']);
  assert.deepEqual(parsePronounInput('Elation'), ['Elation']);
  assert.deepEqual(parsePronounInput('Nothing'), ['Nothing']);
  assert.deepEqual(parsePronounInput('he/him, she/her, they/them, Elation'),
    ['he/him', 'she/her', 'they/them', 'Elation']);
});

test('rejects unsupported, duplicated, empty, and more than four entries', () => {
  for (const input of ['', 'he/him,,they/them', 'he/him,', 'ze/zir', 'he/him, HE/HIM',
    'he/him, she/her, they/them, Elation, Nothing']) {
    assert.throws(() => parsePronounInput(input));
  }
});

test('Nothing is an exclusive selection', () => {
  assert.throws(() => parsePronounInput('Nothing, he/him'), /by itself/);
});

test('uses the intended role labels and provides the rainbow colors in spectrum order', () => {
  assert.deepEqual(PRONOUN_OPTIONS, ['he/him', 'she/her', 'they/them', 'Elation', 'Nothing']);
  assert.deepEqual(TEXT_COLOR_OPTIONS.map((item) => item.name),
    ['Red', 'Orange', 'Yellow', 'Green', 'Blue', 'Indigo', 'Violet']);
});


test('color changes stay exclusive when a member changes colors rapidly', async () => {
  const roleById = new Map(TEXT_COLOR_OPTIONS.map((choice) => [
    'color-' + choice.value,
    { id: 'color-' + choice.value, name: choice.name },
  ]));
  const colorRoles = new Map(TEXT_COLOR_OPTIONS.map((choice) => [
    choice.value,
    roleById.get('color-' + choice.value),
  ]));
  let assigned = [{ id: 'legacy', name: 'Text Color · Violet' }];
  const member = {
    roles: {
      get cache() { return assigned; },
      async remove(ids) {
        await new Promise((resolve) => setTimeout(resolve, 8));
        assigned = assigned.filter((role) => !ids.includes(role.id));
      },
      async add(id) {
        await new Promise((resolve) => setTimeout(resolve, 8));
        assigned.push(roleById.get(id));
      },
    },
  };

  const service = new RolesPanelService({
    client: {},
    config: { guildId: () => 'guild-1' },
  });
  service.getGuild = async () => ({ members: { fetch: async () => member } });
  service.ensureRoles = async () => ({ colors: colorRoles });
  const interaction = { guildId: 'guild-1', user: { id: 'member-1' } };

  await Promise.all([
    service.applyTextColor(interaction, 'red'),
    service.applyTextColor(interaction, 'blue'),
  ]);
  assert.deepEqual(assigned.map((role) => role.name), ['Blue']);

  await service.applyTextColor(interaction, 'default');
  assert.deepEqual(assigned, []);
});
