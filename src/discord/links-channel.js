import { ChannelType, PermissionFlagsBits } from 'discord.js';

export const LINKS_CHANNEL_NAME = 'Links';
export const HSOCRACK_GITHUB_PAGES_URL = 'https://palabok13418.github.io/HSoCrack/';
export const MINECRAFT_SERVER_ADDRESS = 'hsocrack.play.jumphosting.cloud';
export const MINECRAFT_BEDROCK_PORT = 27327;

export function buildLinksMessages() {
  return [
    '🌐 **HSoCrack Website**\n' + HSOCRACK_GITHUB_PAGES_URL,
    '⛏️ **Minecraft Server**\n' +
      'Server address: `' + MINECRAFT_SERVER_ADDRESS + '`\n' +
      'Bedrock port: `' + MINECRAFT_BEDROCK_PORT + '`',
  ];
}

function collectionValues(collection) {
  if (Array.isArray(collection)) return collection;
  if (collection && typeof collection.values === 'function') return [...collection.values()];
  return [];
}

export class LinksChannelService {
  constructor({ client, config }) {
    this.client = client;
    this.config = config;
  }

  async getGuild() {
    return this.client.guilds.fetch(this.config.guildId());
  }

  async publish() {
    const guild = await this.getGuild();
    const me = await guild.members.fetchMe();
    if (!me.permissions.has(PermissionFlagsBits.ManageChannels)) {
      throw new Error('Give the bot the Manage Channels permission so it can create the Links channel.');
    }

    const channels = await guild.channels.fetch();
    let channel = collectionValues(channels).find((candidate) =>
      candidate.name?.toLowerCase() === LINKS_CHANNEL_NAME.toLowerCase() &&
      candidate.type === ChannelType.GuildText);

    let created = false;
    if (!channel) {
      channel = await guild.channels.create({
        name: LINKS_CHANNEL_NAME,
        type: ChannelType.GuildText,
        topic: 'Official HSoCrack website and Minecraft server details.',
        reason: 'Create the HSoCrack links channel.',
      });
      created = true;
    }

    if (channel.type !== ChannelType.GuildText || typeof channel.send !== 'function') {
      throw new Error('The Links channel exists but is not an accessible text channel.');
    }

    const recent = await channel.messages.fetch({ limit: 50 });
    const botId = this.client.user?.id;
    if (!botId) throw new Error('The bot user is not available yet; cannot verify existing Links messages.');
    const recentMessages = collectionValues(recent);
    const [websiteMessage, minecraftMessage] = buildLinksMessages();
    const botMessages = recentMessages.filter((message) => message.author?.id === botId);

    const existingWebsiteMessage = botMessages.find((message) =>
      String(message.content || '').includes(HSOCRACK_GITHUB_PAGES_URL));
    if (!existingWebsiteMessage) {
      await channel.send(websiteMessage);
    }

    const existingMinecraftMessage = botMessages.find((message) =>
      String(message.content || '').includes(MINECRAFT_SERVER_ADDRESS));
    if (!existingMinecraftMessage) {
      await channel.send(minecraftMessage);
    } else if (String(existingMinecraftMessage.content || '') !== minecraftMessage) {
      // Update the existing announcement so an old Bedrock port is not left visible.
      if (typeof existingMinecraftMessage.edit === 'function') {
        await existingMinecraftMessage.edit(minecraftMessage);
      } else {
        await channel.send(minecraftMessage);
      }
    }

    console.info('[links] ' + (created ? 'Created' : 'Verified') +
      ' the #' + LINKS_CHANNEL_NAME + ' channel and checked its two link messages.');
    return channel;
  }
}
