import test from 'node:test';
import assert from 'node:assert/strict';
import { ChannelType, PermissionFlagsBits } from 'discord.js';
import { ReadOnlyChannelsService } from '../src/discord/read-only-channels.js';

function harness({ canManageRoles = true } = {}) {
  const edits = [];
  const channelIds = ['manual-1', 'roles-1', 'links-1'];
  const channelNames = ['Manual', 'Roles', 'Links'];
  const channels = channelIds.map((id, index) => ({
    id,
    name: channelNames[index],
    type: ChannelType.GuildText,
    permissionOverwrites: {
      cache: [{ id: 'regular-role', type: 0 }, { id: 'member-override', type: 1 }],
      edit: async (target, permissions, options) => edits.push({ channelId: id, target, permissions, options }),
    },
  }));
  const guild = {
    id: 'guild-1',
    members: {
      fetchMe: async () => ({
        id: 'bot-1',
        permissions: { has: (permission) => canManageRoles && permission === PermissionFlagsBits.ManageRoles },
      }),
      fetch: async (id) => ({ id }),
    },
    roles: {
      fetch: async () => [
        { id: 'guild-1', permissions: { has: () => false } },
        { id: 'regular-role', permissions: { has: () => false } },
      ],
    },
    channels: {
      fetch: async (id) => id ? channels.find((channel) => channel.id === id) : channels,
    },
  };
  const service = new ReadOnlyChannelsService({
    client: { user: { id: 'bot-1' }, guilds: { fetch: async () => guild } },
    config: { guildId: () => 'guild-1', manualChannelId: 'manual-1', rolesChannelId: 'roles-1' },
  });
  return { service, edits, channels };
}

test('locks Manual, Roles, and Links while preserving bot posting and role component interactions', async () => {
  const { service, edits } = harness();
  const result = await service.enforce();

  assert.deepEqual(result.lockedChannels, ['manual-1', 'roles-1', 'links-1']);
  assert.equal(edits.length, 12);
  for (const channelId of result.lockedChannels) {
    const channelEdits = edits.filter((edit) => edit.channelId === channelId);
    assert.deepEqual(channelEdits.map((edit) => edit.target.id), ['guild-1', 'regular-role', 'member-override', 'bot-1']);
    for (const edit of channelEdits.slice(0, -1)) {
      assert.equal(edit.permissions.SendMessages, false);
      assert.equal(edit.permissions.SendMessagesInThreads, false);
      assert.equal(edit.permissions.CreatePublicThreads, false);
      assert.equal(edit.permissions.CreatePrivateThreads, false);
    }
    const bot = channelEdits.at(-1);
    assert.equal(bot.permissions.SendMessages, true);
    assert.equal(bot.permissions.EmbedLinks, true);
    assert.equal(bot.permissions.AttachFiles, true);
  }
});

test('requires Manage Roles before changing channel permissions', async () => {
  const { service, edits } = harness({ canManageRoles: false });
  await assert.rejects(service.enforce(), /Manage Roles/);
  assert.equal(edits.length, 0);
});
