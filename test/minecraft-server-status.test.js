import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildRakNetUnconnectedPing,
  isRakNetUnconnectedPong,
  MinecraftServerStatusService,
  MC_STATUS_SNOOZE_MS,
} from '../src/discord/minecraft-server-status.js';

function makeService(probe, now = () => 1_000) {
  const sent = [];
  const service = new MinecraftServerStatusService({
    client: {},
    config: { guildId: () => 'guild-1' },
    probe,
    now,
    pollIntervalMs: 60_000,
  });
  service.channel = { send: async (message) => sent.push(message) };
  return { service, sent };
}

test('builds a RakNet unconnected ping and recognizes a valid pong', () => {
  const ping = buildRakNetUnconnectedPing(1234, Buffer.alloc(8, 7));
  assert.equal(ping.length, 33);
  assert.equal(ping[0], 0x01);
  const pong = Buffer.alloc(35);
  pong[0] = 0x1c;
  Buffer.from('00ffff00fefefefefdfdfdfd12345678', 'hex').copy(pong, 17);
  assert.equal(isRakNetUnconnectedPong(pong), true);
  assert.equal(isRakNetUnconnectedPong(Buffer.alloc(35)), false);
});

test('announces deep sleep after two failed probes and online after a successful probe', async () => {
  const results = [false, false, true];
  const { service, sent } = makeService(async () => results.shift());
  await service.check();
  assert.equal(sent.length, 0);
  await service.check();
  assert.equal(sent.length, 1);
  assert.match(sent[0], /deep sleep or is unreachable/);
  await service.check();
  assert.equal(sent.length, 2);
  assert.match(sent[1], /server is online/);
});

test('owner snooze delays state announcement until the ten-minute pause expires', async () => {
  let now = 10_000;
  const results = [true, false, false, false];
  const { service, sent } = makeService(async () => results.shift(), () => now);
  await service.check();
  assert.equal(sent.length, 1);
  const until = service.snoozeForTenMinutes();
  assert.equal(until, now + MC_STATUS_SNOOZE_MS);
  await service.check();
  await service.check();
  assert.equal(sent.length, 1);
  now = until + 1;
  await service.check();
  assert.equal(sent.length, 2);
  assert.match(sent[1], /deep sleep or is unreachable/);
});
