import test from 'node:test';
import assert from 'node:assert/strict';

import { getAdaptiveAutoMixThreads, resolveAutoMixResourceBudget } from '../src/services/automix-resource-budget.js';
import { AutoMixService } from '../src/services/automix.js';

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


test('AutoMix refreshes its ONNX thread budget as backend resources change', async () => {
  const budgets = [
    { threads: 1, profile: 'conservative', availableCores: 2 },
    { threads: 3, profile: 'performance', availableCores: 8 },
    { threads: 2, profile: 'balanced', availableCores: 4 },
  ];
  let current = 0;
  const service = new AutoMixService({
    enabled: true,
    adaptive: true,
    resourceBudgetResolver: () => budgets[Math.min(current, budgets.length - 1)],
  });
  const applied = [];
  service.tracker = {
    async setThreads(value) { applied.push(value); },
  };

  assert.equal(service.resourceBudget.threads, 1);
  current = 1;
  const performance = await service.refreshResourceBudget();
  assert.equal(performance.threads, 3);
  assert.equal(performance.profile, 'performance');

  current = 2;
  const balanced = await service.refreshResourceBudget();
  assert.equal(balanced.threads, 2);
  assert.deepEqual(applied, [3, 2]);
});

test('manual AutoMix thread settings are not overwritten by adaptive refreshes', async () => {
  const service = new AutoMixService({
    enabled: true,
    adaptive: false,
    threads: 2,
    resourceBudgetResolver: () => ({ threads: 4, profile: 'maximum' }),
  });
  let reconfigured = false;
  service.tracker = { async setThreads() { reconfigured = true; } };

  const budget = await service.refreshResourceBudget();
  assert.equal(budget.threads, 2);
  assert.equal(budget.profile, 'manual');
  assert.equal(reconfigured, false);
});
