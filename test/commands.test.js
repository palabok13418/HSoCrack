import test from 'node:test';
import assert from 'node:assert/strict';
import { commandData } from '../src/discord/commands.js';

test('publishes only the simplified slash command roots', () => {
  assert.deepEqual(commandData.map((command) => command.name), [
    'play', 'pause', 'resume', 'loop', 'shuffle', 'seek', 'previous', 'stop', 'queue',
    'end', 'start', 'status', 'activity', 'save',
  ]);
});

test('removes /lyrics and exposes the Discord Activity launcher', () => {
  assert.ok(!commandData.some((command) => command.name === 'lyrics'));
  assert.ok(commandData.some((command) => command.name === 'activity'));
});

test('play accepts a search phrase for its interactive result menu', () => {
  const play = commandData.find((command) => command.name === 'play');
  assert.equal(play.options[0].name, 'song');
  assert.equal(play.options[0].required, true);
});

test('party commands use the requested grouped paths without an ownership-transfer command', () => {
  const end = commandData.find((command) => command.name === 'end');
  const start = commandData.find((command) => command.name === 'start');
  assert.deepEqual(end.options.map((option) => option.name), ['everything', 'party']);
  assert.deepEqual(start.options.map((option) => option.name), ['party']);
  assert.ok(!commandData.some((command) => command.name === 'transfer'));
});

test('removes legacy grouped music, party, settings, text-help, and voice-toggle commands', () => {
  const roots = commandData.map((command) => command.name);
  for (const removed of ['music', 'party', 'settings', 'setup', 'voicecommands', 'help', 'skip', 'replay']) {
    assert.ok(!roots.includes(removed), `unexpected command root: ${removed}`);
  }
});
