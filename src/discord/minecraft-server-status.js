import dgram from 'node:dgram';
import { randomBytes } from 'node:crypto';
import { ChannelType, PermissionFlagsBits } from 'discord.js';

export const MC_SERVER_STATUS_CHANNEL_NAME = 'mc-server-status';
export const MC_SERVER_HOST = 'hsocrack.play.jumphosting.cloud';
export const MC_SERVER_BEDROCK_PORT = 27327;
export const MC_STATUS_POLL_INTERVAL_MS = 60_000;
export const MC_STATUS_SNOOZE_MS = 10 * 60_000;

const RAKNET_MAGIC = Buffer.from('00ffff00fefefefefdfdfdfd12345678', 'hex');

export function buildRakNetUnconnectedPing(now = Date.now(), clientGuid = randomBytes(8)) {
  const packet = Buffer.alloc(1 + 8 + 16 + 8);
  packet[0] = 0x01;
  packet.writeBigInt64BE(BigInt(now), 1);
  RAKNET_MAGIC.copy(packet, 9);
  Buffer.from(clientGuid).copy(packet, 25, 0, 8);
  return packet;
}

export function isRakNetUnconnectedPong(packet) {
  return Buffer.isBuffer(packet) && packet.length >= 35 && packet[0] === 0x1c &&
    packet.subarray(17, 33).equals(RAKNET_MAGIC);
}

export function probeBedrockServer({ host = MC_SERVER_HOST, port = MC_SERVER_BEDROCK_PORT,
  timeoutMs = 4500, socketFactory = () => dgram.createSocket('udp4') } = {}) {
  return new Promise((resolve) => {
    let socket;
    let settled = false;
    let timer;
    const finish = (online) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      try { socket?.close(); } catch { /* Socket may already be closed. */ }
      resolve(online);
    };
    try {
      socket = socketFactory();
      socket.once('error', () => finish(false));
      socket.once('message', (packet) => finish(isRakNetUnconnectedPong(packet)));
      timer = setTimeout(() => finish(false), timeoutMs);
      timer.unref?.();
      socket.bind(() => {
        const packet = buildRakNetUnconnectedPing();
        socket.send(packet, port, host, (error) => {
          if (error) finish(false);
        });
      });
    } catch {
      finish(false);
    }
  });
}

function channelValues(collection) {
  if (Array.isArray(collection)) return collection;
  if (collection && typeof collection.values === 'function') return [...collection.values()];
  return [];
}

export class MinecraftServerStatusService {
  constructor({ client, config, probe = probeBedrockServer, now = Date.now,
    setTimer = setTimeout, clearTimer = clearTimeout, pollIntervalMs = MC_STATUS_POLL_INTERVAL_MS,
    host = MC_SERVER_HOST, port = MC_SERVER_BEDROCK_PORT }) {
    Object.assign(this, { client, config, probe, now, setTimer, clearTimer, pollIntervalMs, host, port });
    this.channel = null;
    this.timer = null;
    this.running = false;
    this.stopped = false;
    this.pausedUntil = 0;
    this.lastProbe = null;
    this.candidate = null;
    this.candidateCount = 0;
    this.announcedState = null;
  }

  async ensureChannel() {
    const guild = await this.client.guilds.fetch(this.config.guildId());
    const me = await guild.members.fetchMe();
    if (!me.permissions.has(PermissionFlagsBits.ManageChannels) || !me.permissions.has(PermissionFlagsBits.ManageRoles)) {
      throw new Error('The bot needs Manage Channels and Manage Roles (or Administrator) to create and lock #mc-server-status.');
    }
    const channels = await guild.channels.fetch();
    this.channel = channelValues(channels).find((channel) =>
      channel.name?.toLowerCase() === MC_SERVER_STATUS_CHANNEL_NAME &&
      channel.type === ChannelType.GuildText) || null;
    if (!this.channel) {
      this.channel = await guild.channels.create({
        name: MC_SERVER_STATUS_CHANNEL_NAME,
        type: ChannelType.GuildText,
        topic: 'Automatic HSoCrack Minecraft Bedrock server online and deep-sleep status updates.',
        reason: 'Create the HSoCrack Minecraft server status channel.',
      });
    }
    if (this.channel.type !== ChannelType.GuildText || typeof this.channel.send !== 'function') {
      throw new Error('The MC Server Status channel is not an accessible text channel.');
    }
    const roles = channelValues(await guild.roles.fetch());
    const targets = new Map(roles.map((role) => [role.id, role]));
    for (const overwrite of channelValues(this.channel.permissionOverwrites?.cache)) {
      if (overwrite.type !== 1 || targets.has(overwrite.id) || overwrite.id === this.client.user?.id) continue;
      const member = await guild.members.fetch(overwrite.id);
      targets.set(member.id, member);
    }
    for (const [id, target] of targets) {
      if (id === this.client.user?.id) continue;
      await this.channel.permissionOverwrites.edit(target, {
        SendMessages: false,
        SendMessagesInThreads: false,
        CreatePublicThreads: false,
        CreatePrivateThreads: false,
      }, { reason: 'Keep Minecraft server status announcements bot-only.' });
    }
    await this.channel.permissionOverwrites.edit(me, {
      ViewChannel: true,
      ReadMessageHistory: true,
      SendMessages: true,
      EmbedLinks: true,
      SendMessagesInThreads: false,
      CreatePublicThreads: false,
      CreatePrivateThreads: false,
    }, { reason: 'Allow HSoCrack to publish Minecraft server status updates.' });
    return this.channel;
  }

  async start() {
    if (this.running) return;
    await this.ensureChannel();
    this.running = true;
    this.stopped = false;
    await this.check();
    this.schedule(this.pollIntervalMs);
  }

  stop() {
    this.stopped = true;
    this.running = false;
    if (this.timer) this.clearTimer(this.timer);
    this.timer = null;
  }

  snoozeForTenMinutes() {
    this.pausedUntil = this.now() + MC_STATUS_SNOOZE_MS;
    console.info('[mc-status] Status announcements paused for 10 minutes by the owner.');
    return this.pausedUntil;
  }

  schedule(delay) {
    if (this.stopped) return;
    if (this.timer) this.clearTimer(this.timer);
    this.timer = this.setTimer(() => {
      this.timer = null;
      this.check().catch((error) => {
        console.warn('[mc-status] Status check failed: ' + error.message);
      }).finally(() => this.schedule(this.pollIntervalMs));
    }, delay);
    this.timer.unref?.();
  }

  async check() {
    if (this.stopped) return null;
    const online = Boolean(await this.probe({ host: this.host, port: this.port }));
    this.lastProbe = { online, checkedAt: this.now() };
    const state = online ? 'online' : 'deep_sleep';
    if (state === this.candidate) this.candidateCount += 1;
    else {
      this.candidate = state;
      this.candidateCount = 1;
    }
    const required = state === 'deep_sleep' ? 2 : 1;
    if (this.candidateCount < required || state === this.announcedState) return state;
    if (this.now() < this.pausedUntil) {
      console.info('[mc-status] State changed while announcements were paused; latest state will be announced after the pause.');
      return state;
    }
    await this.announce(state);
    this.announcedState = state;
    return state;
  }

  async announce(state) {
    if (!this.channel) await this.ensureChannel();
    if (state === 'online') {
      await this.channel.send('🟢 **HSoCrack Minecraft server is online.** Bedrock players can connect at `hsocrack.play.jumphosting.cloud` with port `27327`.');
    } else {
      await this.channel.send('💤 **HSoCrack Minecraft server has entered deep sleep or is unreachable.** It will be checked automatically and an update will be posted when it comes back online.');
    }
  }
}
