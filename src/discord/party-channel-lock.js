import { ChannelType, PermissionFlagsBits } from 'discord.js';

export const PARTY_ANNOUNCEMENT_CHANNEL_ID = '1583972980982030448';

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

function values(collection) {
  if (Array.isArray(collection)) return collection;
  if (collection && typeof collection.values === 'function') return [...collection.values()];
  return [];
}

export class PartyAnnouncementChannelLock {
  constructor({ client, config }) {
    this.client = client;
    this.config = config;
  }

  async enforce() {
    const guild = await this.client.guilds.fetch(this.config.guildId());
    const channelId = this.config.partyAnnouncementChannelId || PARTY_ANNOUNCEMENT_CHANNEL_ID;
    const channel = await guild.channels.fetch(channelId);

    if (!channel || channel.type !== ChannelType.GuildText || !channel.permissionOverwrites?.edit) {
      throw new Error('The configured BitChord announcement channel must be an accessible text channel.');
    }

    const me = await guild.members.fetchMe();
    if (!me.permissions.has(PermissionFlagsBits.ManageRoles)) {
      throw new Error('The bot needs Manage Roles (or Administrator) to lock the party announcement channel.');
    }

    const roleCollection = await guild.roles.fetch();
    const targets = new Map();
    for (const role of values(roleCollection)) targets.set(role.id, role);

    // Explicit member overwrites can supersede role denies, so resolve and deny
    // each existing member target as well. Fetching the member gives discord.js
    // an unambiguous member target when editing the overwrite.
    for (const overwrite of values(channel.permissionOverwrites.cache)) {
      if (overwrite.type !== 1 || targets.has(overwrite.id)) continue;
      const member = await guild.members.fetch(overwrite.id);
      targets.set(member.id, member);
    }

    const botId = this.client.user?.id;
    if (!botId) throw new Error('The bot user is unavailable; cannot preserve its posting permission.');

    for (const [targetId, target] of targets) {
      if (targetId === botId) continue;
      await channel.permissionOverwrites.edit(target, HUMAN_SEND_DENIES, {
        reason: 'Restrict the BitChord announcement channel to HSoCrack bot posts.',
      });
    }

    await channel.permissionOverwrites.edit(me, BOT_SEND_PERMISSIONS, {
      reason: 'Allow HSoCrack to post BitChord party QR codes and announcements.',
    });

    const administratorRoles = values(roleCollection).filter((role) =>
      role.id !== guild.id && role.permissions?.has(PermissionFlagsBits.Administrator));
    if (administratorRoles.length) {
      console.warn('[party-channel] Discord Administrators bypass channel permission overwrites; ' +
        'administrator accounts can still post in this channel.');
    }

    console.info('[party-channel] Locked channel ' + channelId +
      ' against member/role posting; HSoCrack can still publish party announcements.');
    return { channel, deniedTargets: [...targets.keys()].filter((id) => id !== botId).length,
      administratorRoles: administratorRoles.length };
  }
}
