import net from 'node:net';
import { randomUUID } from 'node:crypto';

const MAX_FRAME_BYTES = 1024 * 1024;

function validHttpsUrl(value) {
  try {
    const parsed = new URL(String(value || ''));
    return parsed.protocol === 'https:' && !parsed.username && !parsed.password
      ? parsed.toString()
      : '';
  } catch {
    return '';
  }
}

export function buildRpcActivity(state, now = Date.now()) {
  if (!state?.playing) return null;
  const title = String(state.title || 'Unknown title').trim().slice(0, 128);
  const artist = String(state.artist || 'Unknown artist').trim().slice(0, 128);
  const album = String(state.album || '').trim().slice(0, 128);
  const duration = Math.max(0, Math.floor(Number(state.duration) || 0));
  const position = Math.max(0, Math.min(duration || Number.MAX_SAFE_INTEGER, Number(state.positionSeconds) || 0));
  const paused = Boolean(state.paused);
  const nowSeconds = Math.floor(now / 1000);

  // The elapsed/remaining timer is rendered by Discord itself. While paused,
  // rebase both timestamps to the fixed position so the timer does not advance.
  const start = paused
    ? Math.floor(nowSeconds - position)
    : Math.floor(nowSeconds - position);
  const activity = {
    type: 2,
    details: title,
    state: [artist, album, paused ? 'Paused' : ''].filter(Boolean).join(' · ').slice(0, 128),
    details_url: validHttpsUrl(state.songLinkUrl) || validHttpsUrl(state.songUrl) || undefined,
    state_url: validHttpsUrl(state.playUrl) || validHttpsUrl(state.artistUrl) || undefined,
    assets: {},
  };
  if (duration > 0) {
    activity.timestamps = {
      start,
      end: start + duration,
    };
  }
  const coverUrl = validHttpsUrl(state.coverUrl);
  if (coverUrl) {
    activity.assets.large_image = coverUrl;
    activity.assets.large_text = [title, artist].filter(Boolean).join(' — ').slice(0, 128);
    activity.assets.large_url = validHttpsUrl(state.albumUrl) || validHttpsUrl(state.songUrl) || undefined;
  }
  if (!Object.keys(activity.assets).length) delete activity.assets;
  return activity;
}

export class DiscordIpcClient {
  constructor({ clientId, processId = process.pid, onLog = console.log }) {
    if (!/^\\d{15,25}$/.test(String(clientId || ''))) {
      throw new Error('A valid Discord Rich Presence application ID is required.');
    }
    this.clientId = String(clientId);
    this.processId = processId;
    this.onLog = onLog;
    this.socket = null;
    this.connected = false;
    this.buffer = Buffer.alloc(0);
    this.pendingActivity = null;
    this.lastPayload = null;
  }

  frame(opcode, payload) {
    const body = Buffer.from(JSON.stringify(payload), 'utf8');
    const header = Buffer.alloc(8);
    header.writeUInt32LE(opcode, 0);
    header.writeUInt32LE(body.length, 4);
    return Buffer.concat([header, body]);
  }

  writeFrame(opcode, payload) {
    if (!this.socket?.writable) return false;
    this.socket.write(this.frame(opcode, payload));
    return true;
  }

  setActivity(activity) {
    const signature = JSON.stringify(activity);
    if (signature === this.lastPayload) return;
    this.pendingActivity = activity;
    this.lastPayload = signature;
    this.flushActivity();
  }

  flushActivity() {
    if (!this.connected || !this.socket?.writable) return;
    this.writeFrame(1, {
      cmd: 'SET_ACTIVITY',
      args: { pid: this.processId, activity: this.pendingActivity },
      nonce: randomUUID(),
    });
  }

  handlePacket(opcode, payload) {
    if (opcode === 2) {
      this.socket?.end();
      return;
    }
    if (opcode !== 1) return;
    let message;
    try {
      message = JSON.parse(payload.toString('utf8'));
    } catch {
      this.onLog('[rpc] Ignored an invalid Discord IPC response.');
      return;
    }
    if (message.evt === 'READY') {
      this.connected = true;
      this.lastPayload = null;
      this.onLog('[rpc] Connected to Discord desktop IPC.');
      this.flushActivity();
    } else if (message.evt === 'ERROR' || message.cmd === 'ERROR') {
      const detail = message.data?.message || message.message || 'Unknown Discord RPC error';
      this.onLog('[rpc] Discord rejected the activity: ' + detail);
    } else if (message.nonce && message.data?.error) {
      this.onLog('[rpc] Discord RPC response: ' + String(message.data.error));
    }
  }

  handleData(chunk) {
    this.buffer = Buffer.concat([this.buffer, chunk]);
    while (this.buffer.length >= 8) {
      const opcode = this.buffer.readUInt32LE(0);
      const length = this.buffer.readUInt32LE(4);
      if (length > MAX_FRAME_BYTES) {
        this.onLog('[rpc] Discord IPC frame exceeded the safety limit; reconnecting.');
        this.socket?.destroy();
        this.buffer = Buffer.alloc(0);
        return;
      }
      if (this.buffer.length < 8 + length) return;
      const payload = this.buffer.subarray(8, 8 + length);
      this.buffer = this.buffer.subarray(8 + length);
      this.handlePacket(opcode, payload);
    }
  }

  async connectPipe(pipePath, timeoutMs = 3500) {
    return new Promise((resolve) => {
      const socket = net.createConnection(pipePath);
      let settled = false;
      let ready = false;
      const finish = (value) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(value);
      };
      const timer = setTimeout(() => {
        if (!ready) socket.destroy();
        finish(false);
      }, timeoutMs);

      socket.on('connect', () => {
        this.socket = socket;
        this.connected = false;
        this.buffer = Buffer.alloc(0);
        socket.write(this.frame(0, { v: 1, client_id: this.clientId }));
      });
      socket.on('data', (chunk) => {
        const wasConnected = this.connected;
        this.handleData(chunk);
        if (!wasConnected && this.connected) {
          ready = true;
          finish(true);
        }
      });
      socket.on('error', (error) => {
        if (!settled) finish(false);
        const wasReady = ready || this.connected;
        if (this.socket === socket) {
          this.socket = null;
          this.connected = false;
        }
        if (wasReady) this.onLog('[rpc] Discord IPC connection error: ' + error.message);
      });
      socket.on('close', () => {
        if (!settled) finish(false);
        const wasReady = ready || this.connected;
        if (this.socket === socket) {
          this.socket = null;
          this.connected = false;
          this.buffer = Buffer.alloc(0);
        }
        if (wasReady) this.onLog('[rpc] Discord desktop disconnected; waiting to reconnect.');
      });
    });
  }

  async connectAny() {
    if (this.connected) return true;
    for (let index = 0; index <= 9; index++) {
      const pipePath = '\\\\?\\pipe\\discord-ipc-' + index;
      if (await this.connectPipe(pipePath)) return true;
    }
    return false;
  }

  disconnect() {
    if (this.connected && this.socket?.writable) {
      this.writeFrame(1, {
        cmd: 'SET_ACTIVITY',
        args: { pid: this.processId, activity: null },
        nonce: randomUUID(),
      });
    }
    this.connected = false;
    this.socket?.end();
    this.socket = null;
    this.buffer = Buffer.alloc(0);
  }
}
