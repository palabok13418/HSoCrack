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

test('builds the two requested link messages with the current Bedrock port', () => {
  const messages = buildLinksMessages();
  assert.equal(messages.length, 2);
  assert.ok(messages[0].includes(HSOCRACK_GITHUB_PAGES_URL));
  assert.ok(messages[1].includes(MINECRAFT_SERVER_ADDRESS));
  assert.equal(MINECRAFT_BEDROCK_PORT, 27327);
  assert.ok(messages[1].includes('27327'));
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
  assert.ok(sent[1].includes('27327'));
});

test('reuses an existing Links channel and does not duplicate current link messages', async () => {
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
  assert.ok(sent[0].includes('27327'));
});

test('edits the existing Minecraft announcement when the Bedrock port changes', async () => {
  const edits = [];
  const oldMinecraftMessage = {
    author: { id: 'bot-123' },
    content: buildLinksMessages()[1].replace('27327', '19132'),
    async edit(content) {
      edits.push(content);
      this.content = content;
      return this;
    },
  };
  const existingChannel = {
    name: 'Links',
    type: ChannelType.GuildText,
    messages: {
      fetch: async () => [
        { author: { id: 'bot-123' }, content: buildLinksMessages()[0] },
        oldMinecraftMessage,
      ],
    },
  };
  const { service, sent, created } = makeHarness({ existingChannel });
  await service.publish();

  assert.equal(created.length, 0);
  assert.equal(sent.length, 0);
  assert.equal(edits.length, 1);
  assert.ok(edits[0].includes('27327'));
  assert.ok(!edits[0].includes('19132'));
});
