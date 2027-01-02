import { ChannelType, PermissionFlagsBits } from 'discord.js';
import { LINKS_CHANNEL_NAME } from './links-channel.js';

const HUMAN_SEND_DENIES = Object.freeze({
  SendMessages: false,
  SendMessagesInThreads: false,
  CreatePublicThreads: false,
  CreatePrivateThreads: false,
  SendTTSMessages: false,
  SendVoiceMessages: false,
  SendPolls: false,
});

const BOT_SEND_PERMISSIONS = Object.freeze({
  ViewChannel: true,
  ReadMessageHistory: true,
  SendMessages: true,
  EmbedLinks: true,
  AttachFiles: true,
  SendMessagesInThreads: false,
  CreatePublicThreads: false,
  CreatePrivateThreads: false,
});

function collectionValues(collection) {
  if (Array.isArray(collection)) return collection;
  if (collection && typeof collection.values === 'function') return [...collection.values()];
  return [];
}

export class ReadOnlyChannelsService {
  constructor({ client, config }) {
    this.client = client;
    this.config = config;
  }

  async enforce() {
    const guild = await this.client.guilds.fetch(this.config.guildId());
    const me = await guild.members.fetchMe();
    if (!me.permissions.has(PermissionFlagsBits.ManageRoles)) {
      throw new Error('The bot needs Manage Roles (or Administrator) to lock the Manual, Roles, and Links channels.');
    }

    const [roleCollection, channelCollection] = await Promise.all([
      guild.roles.fetch(),
      guild.channels.fetch(),
    ]);
    const channelsById = new Map(collectionValues(channelCollection).map((channel) => [channel.id, channel]));
    const channels = [
      channelsById.get(this.config.manualChannelId) || await guild.channels.fetch(this.config.manualChannelId),
      channelsById.get(this.config.rolesChannelId) || await guild.channels.fetch(this.config.rolesChannelId),
      collectionValues(channelCollection).find((channel) =>
        channel.name?.toLowerCase() === LINKS_CHANNEL_NAME.toLowerCase() &&
        channel.type === ChannelType.GuildText),
    ];

    const uniqueChannels = [...new Map(channels.filter(Boolean).map((channel) => [channel.id, channel])).values()];
    if (uniqueChannels.length !== 3 || uniqueChannels.some((channel) =>
      channel.type !== ChannelType.GuildText || !channel.permissionOverwrites?.edit)) {
      throw new Error('Manual, Roles, and Links must all exist as accessible text channels in the configured server.');
    }

    const roles = collectionValues(roleCollection);
    const botId = this.client.user?.id;
    if (!botId) throw new Error('The bot user is unavailable; cannot preserve its posting permission.');
    const administratorRoles = roles.filter((role) =>
      role.id !== guild.id && role.permissions?.has(PermissionFlagsBits.Administrator));

    let deniedTargets = 0;
    for (const channel of uniqueChannels) {
      const targets = new Map(roles.map((role) => [role.id, role]));
      for (const overwrite of collectionValues(channel.permissionOverwrites.cache)) {
        if (overwrite.type !== 1 || targets.has(overwrite.id) || overwrite.id === botId) continue;
        const member = await guild.members.fetch(overwrite.id);
        targets.set(member.id, member);
      }

      for (const [targetId, target] of targets) {
        if (targetId === botId) continue;
        await channel.permissionOverwrites.edit(target, HUMAN_SEND_DENIES, {
          reason: 'Make HSoCrack information channels read-only for members while preserving component interactions.',
        });
        deniedTargets++;
      }

      await channel.permissionOverwrites.edit(me, BOT_SEND_PERMISSIONS, {
        reason: 'Allow HSoCrack to publish and maintain its pinned information messages.',
      });
    }

    if (administratorRoles.length) {
      console.warn('[channels] Administrator roles bypass channel permission overwrites; administrators can still post.');
    }
    console.info('[channels] Locked Manual, Roles, and Links against member posting; self-service role buttons remain interactive.');
    return { lockedChannels: uniqueChannels.map((channel) => channel.id), deniedTargets, administratorRoles: administratorRoles.length };
  }
}
