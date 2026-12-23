import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PRONOUN_OPTIONS,
  TEXT_COLOR_OPTIONS,
  parsePronounInput,
  buildPronounRoleName,
  isPronounRoleName,
  RolesPanelService,
} from '../src/discord/roles-panel.js';

test('accepts individual pronoun tokens and combines them into one normalized role name', () => {
  assert.deepEqual(parsePronounInput('he/him'), ['he', 'him']);
  assert.deepEqual(parsePronounInput('SHE, her, They/Them'), ['she', 'her', 'they', 'them']);
  assert.deepEqual(parsePronounInput('Elation'), ['Elation']);
  assert.deepEqual(parsePronounInput('Nothing'), ['Nothing']);
  assert.deepEqual(parsePronounInput('them, he, Elation, they, him'),
    ['he', 'him', 'they', 'them', 'Elation']);
  assert.deepEqual(parsePronounInput('he, him, she, her, they, them, Elation'),
    ['he', 'him', 'she', 'her', 'they', 'them', 'Elation']);
  assert.equal(
    buildPronounRoleName(parsePronounInput('them, he, Elation, they, him')),
    'he/him/they/them/Elation',
  );
});

test('does not impose the old four-choice limit', () => {
  const selected = parsePronounInput('he/him/she/her/they/them/Elation');
  assert.equal(selected.length, 7);
  assert.equal(buildPronounRoleName(selected), 'he/him/she/her/they/them/Elation');
});

test('rejects unsupported, duplicated, and empty entries', () => {
  for (const input of ['', 'he//him', 'he,,him', 'ze/zir', 'he/he', 'he, HIM']) {
    assert.throws(() => parsePronounInput(input));
  }
});

test('Nothing remains a standalone choice', () => {
  assert.deepEqual(parsePronounInput('Nothing'), ['Nothing']);
  assert.throws(() => parsePronounInput('Nothing, he'), /by itself/);
  assert.throws(() => parsePronounInput('he/Nothing'), /by itself/);
});

test('recognizes generated combined pronoun roles and prior single-pair roles', () => {
  assert.equal(isPronounRoleName('he/him'), true);
  assert.equal(isPronounRoleName('he/him/they/them/Elation'), true);
  assert.equal(isPronounRoleName('Nothing'), true);
  assert.equal(isPronounRoleName('Pronoun · he/him'), false);
  assert.equal(isPronounRoleName('he/ze'), false);
  assert.equal(isPronounRoleName('he/he'), false);
  assert.equal(isPronounRoleName('he/Nothing'), false);
});

test('uses the intended pronoun tokens and rainbow color names', () => {
  assert.deepEqual(PRONOUN_OPTIONS, ['he', 'him', 'she', 'her', 'they', 'them', 'Elation', 'Nothing']);
  assert.deepEqual(TEXT_COLOR_OPTIONS.map((item) => item.name),
    ['Red', 'Orange', 'Yellow', 'Green', 'Blue', 'Indigo', 'Violet']);
});

test('assigns one combined pronoun role and removes the previous pronoun role', async () => {
  const combinedRole = { id: 'combined', name: 'he/him/they' };
  const roleById = new Map([[combinedRole.id, combinedRole]]);
  let assigned = [
    { id: 'previous', name: 'she/her' },
    { id: 'unrelated', name: 'Community Member' },
  ];
  const member = {
    roles: {
      get cache() { return assigned; },
      async remove(ids) { assigned = assigned.filter((role) => !ids.includes(role.id)); },
      async add(id) { assigned.push(roleById.get(id)); },
    },
  };
  const service = new RolesPanelService({
    client: {},
    config: { guildId: () => 'guild-1' },
  });
  service.getGuild = async () => ({
    id: 'guild-1',
    members: { fetch: async () => member },
  });
  service.ensureRoles = async () => ({ colors: new Map() });
  service.getOrCreatePronounRole = async () => combinedRole;

  const selected = await service.applyPronouns({
    user: { id: 'member-1' },
    fields: { getTextInputValue: () => 'he, him, they' },
  });
  assert.deepEqual(selected, ['he', 'him', 'they']);
  assert.deepEqual(assigned, [
    { id: 'unrelated', name: 'Community Member' },
    combinedRole,
  ]);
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
