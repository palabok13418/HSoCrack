import os from 'node:os';

const GIB = 1024 ** 3;

export function resolveAutoMixResourceBudget({
  cores = typeof os.availableParallelism === 'function' ? os.availableParallelism() : os.cpus().length,
  totalMemory = os.totalmem(),
  freeMemory = os.freemem(),
} = {}) {
  const cpu = Math.max(1, Math.min(64, Math.trunc(Number(cores) || 1)));
  const total = Math.max(0, Number(totalMemory) || 0);
  const free = Math.max(0, Number(freeMemory) || 0);
  let threads = 1;
  if (cpu >= 4 && total >= 4 * GIB && free >= 1.5 * GIB) threads = 2;
  if (cpu >= 8 && total >= 8 * GIB && free >= 3 * GIB) threads = 3;
  if (cpu >= 12 && total >= 16 * GIB && free >= 6 * GIB) threads = 4;
  return Object.freeze({
    threads,
    availableCores: cpu,
    totalMemoryBytes: total,
    freeMemoryBytes: free,
    profile: threads === 1 ? 'conservative' : threads === 2 ? 'balanced' : threads === 3 ? 'performance' : 'maximum',
  });
}

export function getAdaptiveAutoMixThreads(resources) {
  return resolveAutoMixResourceBudget(resources).threads;
}
