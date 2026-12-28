import test from 'node:test';
import assert from 'node:assert/strict';
import { ChannelType, PermissionFlagsBits } from 'discord.js';
import {
  LINKS_CHANNEL_NAME,
  HSOCRACK_GITHUB_PAGES_URL,
  MINECRAFT_SERVER_ADDRESS,
  MINECRAFT_BEDROCK_PORT,
  buildLinksMessages,
  LinksChannelService,
} from '../src/discord/links-channel.js';

function makeHarness({ existingChannel = null, recentMessages = [] } = {}) {
  const sent = [];
  const created = [];
  const channel = existingChannel || {
    name: LINKS_CHANNEL_NAME,
    type: ChannelType.GuildText,
    messages: { fetch: async () => recentMessages },
    async send(content) { sent.push(content); return { content }; },
  };
  if (existingChannel) {
    channel.messages ||= { fetch: async () => recentMessages };
    channel.send ||= async (content) => { sent.push(content); return { content }; };
  }
  const guild = {
    members: {
      fetchMe: async () => ({
        permissions: { has: (permission) => permission === PermissionFlagsBits.ManageChannels },
      }),
    },
    channels: {
      fetch: async () => existingChannel ? [existingChannel] : [],
      create: async (options) => {
        created.push(options);
        return channel;
      },
    },
  };
  const service = new LinksChannelService({
    client: {
      user: { id: 'bot-123' },
      guilds: { fetch: async () => guild },
    },
    config: { guildId: () => 'guild-123' },
  });
  return { service, sent, created, channel };
}

test('builds the two requested link messages', () => {
  const messages = buildLinksMessages();
  assert.equal(messages.length, 2);
  assert.match(messages[0], new RegExp(HSOCRACK_GITHUB_PAGES_URL.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  assert.match(messages[1], new RegExp(MINECRAFT_SERVER_ADDRESS.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  assert.ok(messages[1].includes(String(MINECRAFT_BEDROCK_PORT)));
});

test('creates the Links text channel and posts two separate messages', async () => {
  const { service, sent, created, channel } = makeHarness();
  const result = await service.publish();

  assert.equal(result, channel);
  assert.equal(created.length, 1);
  assert.equal(created[0].name, 'Links');
  assert.equal(created[0].type, ChannelType.GuildText);
  assert.equal(sent.length, 2);
  assert.ok(sent[0].includes(HSOCRACK_GITHUB_PAGES_URL));
  assert.ok(sent[1].includes(MINECRAFT_SERVER_ADDRESS));
  assert.ok(sent[1].includes(String(MINECRAFT_BEDROCK_PORT)));
});

test('reuses an existing Links channel and does not duplicate its link messages', async () => {
  const existingChannel = {
    name: 'Links',
    type: ChannelType.GuildText,
    messages: {
      fetch: async () => [
        { author: { id: 'bot-123' }, content: buildLinksMessages()[0] },
        { author: { id: 'bot-123' }, content: buildLinksMessages()[1] },
      ],
    },
  };
  const { service, sent, created } = makeHarness({ existingChannel });
  await service.publish();

  assert.equal(created.length, 0);
  assert.equal(sent.length, 0);
});

test('restores only a missing link message in an existing Links channel', async () => {
  const existingChannel = {
    name: 'Links',
    type: ChannelType.GuildText,
    messages: {
      fetch: async () => [
        { author: { id: 'bot-123' }, content: buildLinksMessages()[0] },
      ],
    },
  };
  const { service, sent, created } = makeHarness({ existingChannel });
  await service.publish();

  assert.equal(created.length, 0);
  assert.equal(sent.length, 1);
  assert.ok(sent[0].includes(MINECRAFT_SERVER_ADDRESS));
});
