import test from 'node:test';
import assert from 'node:assert/strict';
import { buildVoiceChannelStatus, VoiceChannelStatusService } from '../src/services/voice-channel-status.js';

test('formats the current track as song name, bullet, artist name', () => {
  assert.equal(
    buildVoiceChannelStatus({ title: 'Midnight City', artist: 'M83' }),
    'Midnight City • M83',
  );
});

test('cleans line breaks and falls back when track metadata is incomplete', () => {
  assert.equal(
    buildVoiceChannelStatus({ title: '  Song\\nTitle  ', artist: '' }),
    'Song Title • Unknown Artist',
  );
});

test('returns null while there is no current track', () => {
  assert.equal(buildVoiceChannelStatus(null), null);
  assert.equal(buildVoiceChannelStatus(undefined), null);
});

test('keeps the status within Discord’s 500-character limit', () => {
  assert.equal(buildVoiceChannelStatus({ title: 'S'.repeat(490), artist: 'A'.repeat(40) }).length, 500);
});

test('updates the fixed voice channel and clears the status when playback ends', async () => {
  const calls = [];
  const store = { state: { current: { title: 'Song', artist: 'Artist' } } };
  const service = new VoiceChannelStatusService({
    client: {
      rest: {
        put: async (route, options) => { calls.push({ route, options }); },
      },
    },
    config: { voiceChannelId: () => '123456789012345678' },
    store,
  });

  await service.sync();
  assert.equal(calls[0].route, '/channels/123456789012345678/voice-status');
  assert.deepEqual(calls[0].options, { body: { status: 'Song • Artist' } });

  store.state.current = null;
  await service.sync();
  assert.deepEqual(calls[1].options, { body: { status: null } });
});

test('skips duplicate updates and serializes rapid track changes to the latest song', async () => {
  const calls = [];
  let releaseFirst;
  const store = { state: { current: { title: 'First', artist: 'Artist' } } };
  const service = new VoiceChannelStatusService({
    client: {
      rest: {
        put: async (route, options) => {
          calls.push(options.body.status);
          if (calls.length === 1) await new Promise((resolve) => { releaseFirst = resolve; });
        },
      },
    },
    config: { voiceChannelId: () => '123456789012345678' },
    store,
  });

  const first = service.sync();
  await new Promise((resolve) => setImmediate(resolve));
  store.state.current = { title: 'Latest', artist: 'Artist' };
  const second = service.sync();
  releaseFirst();
  await Promise.all([first, second]);
  await service.sync();

  assert.deepEqual(calls, ['First • Artist', 'Latest • Artist']);
});
