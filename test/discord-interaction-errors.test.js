import test from 'node:test';
import assert from 'node:assert/strict';
import { CommandHandler, isUnknownInteractionError } from '../src/discord/command-handler.js';

test('recognizes Discord unknown-interaction errors by API code and raw error code', () => {
  const direct = new Error('DiscordAPIError[10062]: Unknown interaction');
  direct.code = 10062;
  const raw = new Error('Request failed');
  raw.rawError = { code: 10062 };

  assert.equal(isUnknownInteractionError(direct), true);
  assert.equal(isUnknownInteractionError(raw), true);
  assert.equal(isUnknownInteractionError(new Error('Network timeout')), false);
});

test('does not let an expired interaction acknowledgement escape the handler', async () => {
  const handler = Object.create(CommandHandler.prototype);
  handler.processInteraction = async () => {
    const error = new Error('Unknown interaction');
    error.code = 10062;
    throw error;
  };

  const warnings = [];
  const originalWarn = console.warn;
  console.warn = (...args) => warnings.push(args.join(' '));
  try {
    await assert.doesNotReject(handler.handleInteraction({
      id: 'expired-test-interaction',
      commandName: 'status',
      isChatInputCommand: () => true,
    }));
  } finally {
    console.warn = originalWarn;
  }

  assert.ok(warnings.some((line) => line.includes('expired-test-interaction')));
});
