import test from 'node:test';
import assert from 'node:assert/strict';

import { getAdaptiveAutoMixThreads, resolveAutoMixResourceBudget } from '../src/services/automix-resource-budget.js';

test('AutoMix resource budget stays conservative on small or memory-constrained hosts', () => {
  assert.equal(getAdaptiveAutoMixThreads({ cores: 2, totalMemory: 16 * 1024 ** 3, freeMemory: 8 * 1024 ** 3 }), 1);
  assert.equal(getAdaptiveAutoMixThreads({ cores: 8, totalMemory: 16 * 1024 ** 3, freeMemory: 512 * 1024 ** 2 }), 1);
});

test('AutoMix resource budget scales ONNX threads only when CPU and memory headroom permit', () => {
  assert.equal(getAdaptiveAutoMixThreads({ cores: 4, totalMemory: 8 * 1024 ** 3, freeMemory: 2 * 1024 ** 3 }), 2);
  assert.equal(getAdaptiveAutoMixThreads({ cores: 8, totalMemory: 8 * 1024 ** 3, freeMemory: 4 * 1024 ** 3 }), 3);
  assert.equal(getAdaptiveAutoMixThreads({ cores: 16, totalMemory: 32 * 1024 ** 3, freeMemory: 12 * 1024 ** 3 }), 4);
});

test('AutoMix resource budget caps the detected CPU count and returns an explanatory profile', () => {
  const profile = resolveAutoMixResourceBudget({ cores: 128, totalMemory: 32 * 1024 ** 3, freeMemory: 12 * 1024 ** 3 });
  assert.equal(profile.availableCores, 64);
  assert.equal(profile.threads, 4);
  assert.equal(profile.profile, 'maximum');
});
