import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AUDIO_MAX_MISSED_FRAMES,
  PCM_BYTES_PER_SECOND,
  STREAM_PREBUFFER_BYTES,
  AUTOMIX_PREBUFFER_BYTES,
  AUTOMIX_MAX_ALIGNMENT_DRIFT_MS,
  alignAutoMixPrebuffer,
  buildFfmpegAudioArgs,
  AudioService,
} from '../src/services/audio-player.js';

test('configures FFmpeg to reconnect transient HTTP stream failures', () => {
  const args = buildFfmpegAudioArgs('https://stream.example/song', { startSeconds: 12.5 });

  assert.ok(args.includes('-reconnect'));
  assert.ok(args.includes('-reconnect_streamed'));
  assert.ok(args.includes('-reconnect_on_network_error'));
  assert.ok(args.includes('-reconnect_on_http_error'));
  assert.ok(args.includes('429,500,502,503,504'));
  assert.ok(args.includes('-rw_timeout'));
  assert.ok(!args.includes('-reconnect_max_retries'), 'must remain compatible with the bundled FFmpeg build');
  assert.ok(!args.includes('-re'), 'network input must not be throttled to real-time before PCM buffering');
  assert.ok(args.indexOf('-ss') < args.indexOf('-i'));
  assert.equal(args[args.indexOf('-ss') + 1], '12.5');
});

test('keeps playback alive long enough for short source interruptions to recover', () => {
  assert.equal(AUDIO_MAX_MISSED_FRAMES, 900);
  assert.equal(STREAM_PREBUFFER_BYTES, 96_000);
  assert.equal(PCM_BYTES_PER_SECOND, 192_000);
});

test('repairs a failed live decoder with a refreshed URL after already-buffered PCM', async () => {
  const track = { id: 'track-1', title: 'Song', artist: 'Artist', duration: 200 };
  const mixer = { readableLength: 96_000, writableLength: 0, destroyed: false, writableEnded: false };
  const context = {
    track,
    mixer,
    trackStartSeconds: 5,
    startedAt: Date.now() - 15_000,
    generation: 7,
    repairing: false,
    repairPending: false,
    started: true,
  };
  const service = Object.create(AudioService.prototype);
  service.playbackGeneration = 7;
  service.liveStream = context;
  service.store = { state: { current: track, currentStartedAt: Date.now() - 15_000, currentPausedAt: null } };
  service.player = { state: { playbackDuration: 10_000 } };
  let lookups = 0;
  let attached = null;
  service.addon = {
    async stream(value, options) {
      lookups++;
      assert.equal(value, track);
      assert.deepEqual(options, {
        timeoutMs: 1500,
        maxRetries: 0,
        maxSources: 2,
        includeCatalogFallback: false,
      });
      return { url: 'https://stream.example/refreshed' };
    },
  };
  service.attachTrackDecoder = async (_context, url, startAt) => {
    attached = { url, startAt };
  };

  assert.equal(await service.repairLiveStream(context, 'decoder closed'), true);
  assert.equal(lookups, 1);
  assert.equal(attached.url, 'https://stream.example/refreshed');
  assert.equal(attached.startAt, 15.5);
  assert.equal(context.repairing, false);
});

test('does not restart a live stream after playback has moved to another track', async () => {
  const track = { id: 'track-1', title: 'Song', artist: 'Artist', duration: 200 };
  const context = { track, generation: 2, mixer: {}, repairing: false };
  const service = Object.create(AudioService.prototype);
  service.playbackGeneration = 3;
  service.liveStream = context;
  service.store = { state: { current: { id: 'track-2' } } };
  let lookups = 0;
  service.addon = { async stream() { lookups++; return { url: 'https://stream.example/refreshed' }; } };

  assert.equal(await service.repairLiveStream(context), false);
  assert.equal(lookups, 0);
});


test('aligns a prebuffered AutoMix transition to the outgoing stream clock', () => {
  const input = Buffer.alloc(AUTOMIX_PREBUFFER_BYTES);
  const aligned = alignAutoMixPrebuffer(input, 0.25);
  assert.ok(aligned);
  assert.equal(aligned.skippedBytes, 48_000);
  assert.equal(aligned.buffer.length, 144_000);
  assert.equal(aligned.driftSeconds, 0.25);
});

test('rejects a late AutoMix transition instead of switching to stale PCM', () => {
  const input = Buffer.alloc(AUTOMIX_PREBUFFER_BYTES);
  assert.equal(alignAutoMixPrebuffer(input, 0.6), null);
  assert.equal(alignAutoMixPrebuffer(input, 0.25, { minRemainingBytes: 150_000 }), null);
});
