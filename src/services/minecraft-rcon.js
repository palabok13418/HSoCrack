import net from 'node:net';
import { randomInt } from 'node:crypto';

const MAX_PACKET_BYTES = 16 * 1024;

export function encodeMinecraftRconPacket(requestId, type, payload = '') {
  const text = Buffer.from(String(payload), 'utf8');
  const length = 4 + 4 + text.length + 2;
  const packet = Buffer.allocUnsafe(4 + length);
  packet.writeInt32LE(length, 0);
  packet.writeInt32LE(requestId, 4);
  packet.writeInt32LE(type, 8);
  text.copy(packet, 12);
  packet[packet.length - 2] = 0;
  packet[packet.length - 1] = 0;
  return packet;
}

export class MinecraftRconClient {
  constructor({ host, port = 25575, password, timeoutMs = 6000, socketFactory = () => new net.Socket() }) {
    this.host = String(host || '').trim();
    this.port = Number(port);
    this.password = String(password || '');
    this.timeoutMs = timeoutMs;
    this.socketFactory = socketFactory;
  }

  get configured() {
    return Boolean(this.host && Number.isInteger(this.port) && this.port > 0 &&
      this.port <= 65535 && this.password.length >= 8);
  }

  command(command) {
    if (!this.configured) return Promise.reject(new Error('Minecraft RCON is not configured.'));
    const text = String(command || '');
    if (!text || text.length > 2048 || /[\r\n\0]/.test(text)) {
      return Promise.reject(new Error('Invalid Minecraft RCON command.'));
    }

    return new Promise((resolve, reject) => {
      const socket = this.socketFactory();
      const authId = randomInt(1, 0x7fffffff);
      const commandId = authId === 0x7ffffffe ? 1 : authId + 1;
      let buffer = Buffer.alloc(0);
      let authenticated = false;
      let settled = false;
      let timer;

      const finish = (error, value) => {
        if (settled) return;
        settled = true;
        if (timer) clearTimeout(timer);
        socket.removeAllListeners();
        try { socket.destroy(); } catch {}
        if (error) reject(error);
        else resolve(value);
      };

      const send = (id, type, payload) => socket.write(encodeMinecraftRconPacket(id, type, payload));

      socket.on('error', (error) => finish(new Error('Minecraft RCON connection failed: ' + error.message)));
      socket.on('close', () => {
        if (!settled) finish(new Error('Minecraft RCON connection closed before the command completed.'));
      });
      socket.on('data', (chunk) => {
        buffer = Buffer.concat([buffer, chunk]);
        while (buffer.length >= 4) {
          const length = buffer.readInt32LE(0);
          if (length < 10 || length > MAX_PACKET_BYTES) {
            finish(new Error('Minecraft RCON returned an invalid packet.'));
            return;
          }
          if (buffer.length < length + 4) return;
          const packet = buffer.subarray(4, length + 4);
          buffer = buffer.subarray(length + 4);
          const requestId = packet.readInt32LE(0);
          const type = packet.readInt32LE(4);
          const responseText = packet.subarray(8, packet.length - 2).toString('utf8');

          if (requestId === -1) {
            finish(new Error('Minecraft RCON authentication was rejected.'));
            return;
          }
          if (!authenticated && requestId === authId) {
            if (type !== 2) {
              finish(new Error('Minecraft RCON returned an unexpected authentication response.'));
              return;
            }
            authenticated = true;
            send(commandId, 2, text);
            continue;
          }
          if (authenticated && requestId === commandId && (type === 0 || type === 2)) {
            finish(null, responseText);
            return;
          }
        }
      });

      timer = setTimeout(() => finish(new Error('Minecraft RCON request timed out.')), this.timeoutMs);
      timer.unref?.();
      socket.connect(this.port, this.host, () => send(authId, 3, this.password));
    });
  }
}
