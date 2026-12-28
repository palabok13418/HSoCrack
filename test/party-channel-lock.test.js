import test from 'node:test';
import assert from 'node:assert/strict';
import { ChannelType, PermissionFlagsBits } from 'discord.js';
import { PartyAnnouncementChannelLock } from '../src/discord/party-channel-lock.js';

function harness() {
  const edits = [];
  const guild = {
    id: 'guild-1',
    channels: {
      fetch: async (id) => {
        assert.equal(id, '1583972980982030448');
        return {
          id,
          type: ChannelType.GuildText,
          permissionOverwrites: {
            cache: [
              { id: 'role-allow', type: 0 },
              { id: 'member-allow', type: 1 },
            ],
            edit: async (target, permissions, options) => edits.push({ target, permissions, options }),
          },
        };
      },
    },
    members: {
      fetchMe: async () => ({
        permissions: { has: (permission) => permission === PermissionFlagsBits.ManageRoles },
        id: 'bot-1',
      }),
      fetch: async (id) => ({ id }),
    },
    roles: {
      fetch: async () => [
        { id: 'guild-1', permissions: { has: () => false } },
        { id: 'role-allow', permissions: { has: () => false } },
        { id: 'bot-role', permissions: { has: () => false } },
      ],
    },
  };
  const service = new PartyAnnouncementChannelLock({
    client: { user: { id: 'bot-1' }, guilds: { fetch: async () => guild } },
    config: { guildId: () => 'guild-1', partyAnnouncementChannelId: '1583972980982030448' },
  });
  return { service, edits };
}

test('denies role and member posting overrides while preserving bot announcements', async () => {
  const { service, edits } = harness();
  const result = await service.enforce();

  assert.equal(result.deniedTargets, 4);
  assert.deepEqual(edits.map((edit) => edit.target.id), ['guild-1', 'role-allow', 'bot-role', 'member-allow', 'bot-1']);
  for (const edit of edits.slice(0, -1)) {
    assert.equal(edit.permissions.SendMessages, false);
    assert.equal(edit.permissions.SendMessagesInThreads, false);
    assert.equal(edit.permissions.CreatePublicThreads, false);
    assert.equal(edit.permissions.CreatePrivateThreads, false);
  }
  assert.equal(edits.at(-1).permissions.SendMessages, true);
  assert.equal(edits.at(-1).permissions.EmbedLinks, true);
  assert.equal(edits.at(-1).permissions.AttachFiles, true);
  assert.equal(edits.at(-1).permissions.SendMessagesInThreads, false);
});

test('requires Manage Roles before changing channel permissions', async () => {
  const { service } = harness();
  service.client.guilds.fetch = async () => ({
    id: 'guild-1',
    channels: { fetch: async () => ({
      type: ChannelType.GuildText,
      permissionOverwrites: { cache: [], edit: async () => {} },
    }) },
    members: { fetchMe: async () => ({
      permissions: { has: () => false },
    }) },
  });
  await assert.rejects(service.enforce(), /Manage Roles/);
});
