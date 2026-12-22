import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import ffmpegStatic from 'ffmpeg-static';
import {
  buildAutoMixFilterGraph,
  planBeatMatchedTransition,
  AutoMixService,
} from '../src/services/automix.js';

function grid({
  bpm = 120,
  confidence = 0.9,
  downbeats = [],
  camelot = null,
  mode = null,
  keyConfidence = 0,
  vocalBandActivity = 0,
} = {}) {
  return { bpm, confidence, downbeats, camelot, mode, keyConfidence, vocalBandActivity };
}

const outgoing = { id: 'outgoing', duration: 180 };
const incoming = { id: 'incoming', duration: 210 };
const outgoingDownbeats = Array.from({ length: 90 }, (_, index) => 0.5 + index * 2);

test('plans a downbeat-aligned crossfade for tempo-compatible tracks', () => {
  const plan = planBeatMatchedTransition(
    outgoing,
    incoming,
    grid({ bpm: 120, downbeats: outgoingDownbeats }),
    grid({ bpm: 119, downbeats: [0.5, 8.5, 16.5] }),
  );
  assert.ok(plan);
  assert.equal(plan.outgoingId, 'outgoing');
  assert.equal(plan.incomingId, 'incoming');
  assert.equal(plan.mixStart, 164.5);
  assert.equal(plan.incomingCue, 0.5);
  assert.ok(plan.fadeSeconds >= 5 && plan.fadeSeconds <= 24);
});

test('time-stretches the incoming track modestly instead of rejecting every small BPM mismatch', () => {
  const plan = planBeatMatchedTransition(
    outgoing,
    incoming,
    grid({ bpm: 120, downbeats: outgoingDownbeats }),
    grid({ bpm: 112, downbeats: [0.5, 8.5, 16.5] }),
  );
  assert.ok(plan);
  assert.ok(Math.abs(plan.tempoRatio - (120 / 112)) < 1e-8);
});

test('declines tempo differences outside the safe 8% stretch window', () => {
  assert.equal(
    planBeatMatchedTransition(
      outgoing,
      incoming,
      grid({ bpm: 120, downbeats: outgoingDownbeats }),
      grid({ bpm: 106, downbeats: [0.5, 8.5] }),
    ),
    null,
  );
});

test('allows same, relative, and neighboring Camelot keys', () => {
  const current = grid({
    bpm: 120, downbeats: outgoingDownbeats, camelot: 8, mode: 'major', keyConfidence: 0.8,
  });
  const relative = grid({ bpm: 120, downbeats: [0.5, 8.5], camelot: 8, mode: 'minor', keyConfidence: 0.8 });
  const neighbor = grid({ bpm: 120, downbeats: [0.5, 8.5], camelot: 9, mode: 'major', keyConfidence: 0.8 });
  assert.ok(planBeatMatchedTransition(outgoing, incoming, current, relative));
  assert.ok(planBeatMatchedTransition(outgoing, incoming, current, neighbor));
});

test('declines a confidently detected, harmonically distant key pair', () => {
  const current = grid({
    bpm: 120, downbeats: outgoingDownbeats, camelot: 8, mode: 'major', keyConfidence: 0.8,
  });
  const clash = grid({
    bpm: 120, downbeats: [0.5, 8.5], camelot: 2, mode: 'major', keyConfidence: 0.8,
  });
  assert.equal(planBeatMatchedTransition(outgoing, incoming, current, clash), null);
});

test('shortens the overlap when both excerpts show strong vocal-band activity', () => {
  const plan = planBeatMatchedTransition(
    outgoing,
    incoming,
    grid({ bpm: 120, downbeats: outgoingDownbeats, vocalBandActivity: 0.8 }),
    grid({ bpm: 120, downbeats: [0.5, 8.5], vocalBandActivity: 0.75 }),
  );
  assert.ok(plan);
  assert.equal(plan.vocalClash, true);
  assert.ok(plan.fadeSeconds <= 8);
});

test('declines low-confidence or incomplete beat grids', () => {
  assert.equal(
    planBeatMatchedTransition(
      outgoing,
      incoming,
      grid({ confidence: 0.4, downbeats: [160, 162, 164] }),
      grid({ downbeats: [0.5, 8.5] }),
    ),
    null,
  );
  assert.equal(
    planBeatMatchedTransition(
      outgoing,
      incoming,
      grid({ downbeats: [160, 162, 164] }),
      grid({ downbeats: [] }),
    ),
    null,
  );
});

test('skips short tracks rather than forcing an unreliable overlap', () => {
  assert.equal(
    planBeatMatchedTransition(
      { id: 'short', duration: 34 },
      incoming,
      grid({ downbeats: [16, 18, 20] }),
      grid({ downbeats: [0.5, 8.5] }),
    ),
    null,
  );
});

test('builds a reverb/delay tail, transient tempo correction, and temporary vocal duck', () => {
  const graph = buildAutoMixFilterGraph({
    fadeSeconds: 8,
    tempoRatio: 1.06,
    vocalClash: true,
  });
  assert.match(graph, /aecho=/);
  assert.match(graph, /atempo@beat=1\.06000/);
  assert.match(graph, /atempo@beat tempo 1\.0/);
  assert.match(graph, /volume@duck=0\.800/);
  assert.ok(
    graph.indexOf('atempo@beat=1.06000') < graph.indexOf('asendcmd=c='),
    'tempo reset must use the post-stretch output clock',
  );
  assert.match(graph, /acrossfade=/);
});

test('the composed transition graph is accepted by the bundled FFmpeg filters', () => {
  const graph = buildAutoMixFilterGraph({
    fadeSeconds: 3,
    tempoRatio: 1.07,
    vocalClash: true,
  });
  const result = spawnSync(ffmpegStatic, [
    '-hide_banner', '-loglevel', 'error',
    '-f', 'lavfi', '-i', 'sine=frequency=440:duration=3:sample_rate=48000',
    '-f', 'lavfi', '-i', 'sine=frequency=660:duration=4:sample_rate=48000',
    '-filter_complex', graph,
    '-map', '[mixed]',
    '-f', 'null', '-',
  ], { encoding: 'utf8', timeout: 20_000 });
  assert.equal(result.status, 0, result.stderr || result.error?.message || 'FFmpeg filter graph failed.');
});


test('keeps AutoMix disabled when a low-resource host opts out', () => {
  const service = new AutoMixService({
    enabled: false,
    modelPath: './assets/automix/model_beat_this_final0_q8.onnx',
    addon: {},
  });
  assert.equal(service.enabled, false);
  assert.equal(service.available, false);
  assert.match(service.status, /disabled.*AUTOMIX_ENABLED=false/i);
});
