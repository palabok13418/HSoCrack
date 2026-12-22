import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { BTBN_LINUX_BUILDS, ensureBundledFfmpeg } from '../scripts/ensure-ffmpeg.js';

function createPackage(root, { binary = false, installer = true } = {}) {
  const directory = path.join(root, 'node_modules', 'ffmpeg-static');
  fs.mkdirSync(directory, { recursive: true });
  if (installer) fs.writeFileSync(path.join(directory, 'install.js'), '// mocked installer');
  if (binary) {
    const executable = path.join(directory, 'ffmpeg');
    fs.writeFileSync(executable, 'test binary');
    fs.chmodSync(executable, 0o755);
  }
  return directory;
}

function createLogger() {
  return {
    infoMessages: [],
    warnMessages: [],
    errorMessages: [],
    info(message) { this.infoMessages.push(message); },
    warn(message) { this.warnMessages.push(message); },
    error(message) { this.errorMessages.push(message); },
  };
}

function notFound() {
  return { status: null, signal: null, error: Object.assign(new Error('not found'), { code: 'ENOENT' }) };
}

test('uses the verified bundled FFmpeg binary on macOS when FFMPEG_BIN is a missing bare command', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'hsocrack-ffmpeg-existing-'));
  try {
    const directory = createPackage(root, { binary: true });
    const env = { FFMPEG_BIN: 'ffmpeg' };
    const logger = createLogger();
    let installerCalls = 0;
    const result = await ensureBundledFfmpeg({
      root,
      env,
      platform: 'darwin',
      logger,
      spawn(command) {
        if (command === 'ffmpeg') return notFound();
        installerCalls += 1;
        return { status: 1 };
      },
    });
    assert.equal(result, path.join(directory, 'ffmpeg'));
    assert.equal(env.FFMPEG_BIN, result);
    assert.equal(installerCalls, 0);
    assert.match(logger.infoMessages.join(' '), /Verified bundled executable/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('retries the ffmpeg-static installer on macOS and exports the installed absolute path', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'hsocrack-ffmpeg-install-'));
  try {
    const directory = createPackage(root);
    const env = { FFMPEG_BIN: 'ffmpeg' };
    const logger = createLogger();
    let calls = 0;
    const result = await ensureBundledFfmpeg({
      root,
      env,
      platform: 'darwin',
      logger,
      spawn(command, args, options) {
        if (command === 'ffmpeg') return notFound();
        calls += 1;
        assert.equal(command, process.execPath);
        assert.equal(args[0], path.join(directory, 'install.js'));
        assert.equal(Object.hasOwn(options.env, 'FFMPEG_BIN'), false);
        const executable = path.join(directory, 'ffmpeg');
        fs.writeFileSync(executable, 'downloaded test binary');
        fs.chmodSync(executable, 0o755);
        return { status: 0, error: null };
      },
    });
    assert.equal(calls, 1);
    assert.equal(result, path.join(directory, 'ffmpeg'));
    assert.equal(env.FFMPEG_BIN, result);
    assert.match(logger.infoMessages.join(' '), /Installed and verified/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('reports a missing installer without claiming FFmpeg is ready', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'hsocrack-ffmpeg-missing-'));
  try {
    createPackage(root, { installer: false });
    const env = {};
    const logger = createLogger();
    const result = await ensureBundledFfmpeg({ root, env, platform: 'darwin', logger });
    assert.equal(result, null);
    assert.equal(Object.hasOwn(env, 'FFMPEG_BIN'), false);
    assert.match(logger.errorMessages.join(' '), /without its installer or bundled binary/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('rejects a stale FFMPEG_PATH=ffmpeg override and installs BtbN on Linux', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'hsocrack-btbn-invalid-override-'));
  try {
    const directory = createPackage(root, { binary: true });
    const payload = Buffer.from('mock verified BtbN archive');
    const build = {
      ...BTBN_LINUX_BUILDS.x64,
      sha256: createHash('sha256').update(payload).digest('hex'),
    };
    const entry = 'ffmpeg-n9.1-55-g7b14643730-linux64-gpl-9.1/bin/ffmpeg';
    const env = { FFMPEG_PATH: 'ffmpeg' };
    const logger = createLogger();
    const result = await ensureBundledFfmpeg({
      root, env, platform: 'linux', arch: 'x64', logger,
      linuxBuilds: { x64: build },
      fetchImpl: async () => new Response(payload, { status: 200 }),
      spawn(command, args) {
        if (command === 'ffmpeg') return notFound();
        if (command === 'tar' && args[0] === '-tJf') return { status: 0, stdout: entry + '\\n', stderr: '' };
        if (command === 'tar' && args[0] === '-xJf') {
          const directoryArg = args[args.indexOf('-C') + 1];
          const extracted = path.join(directoryArg, ...entry.split('/'));
          fs.mkdirSync(path.dirname(extracted), { recursive: true });
          fs.writeFileSync(extracted, 'mock BtbN executable');
          fs.chmodSync(extracted, 0o755);
          return { status: 0, stdout: '', stderr: '' };
        }
        if (String(command).endsWith(path.join('bin', 'ffmpeg')) || command === path.join(directory, 'ffmpeg')) {
          return args[0] === '-version'
            ? { status: 0, stdout: 'ffmpeg version n9.1-55-g7b14643730-static\\n', stderr: '' }
            : { status: 0, stdout: '', stderr: '' };
        }
        return notFound();
      },
    });

    assert.equal(result, path.join(directory, 'ffmpeg'));
    assert.equal(env.FFMPEG_BIN, result);
    assert.equal(env.FFMPEG_PATH, '');
    assert.match(logger.warnMessages.join(' '), /Ignoring FFMPEG_PATH/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('accepts a configured FFmpeg command only after version and PCM smoke tests pass', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'hsocrack-ffmpeg-valid-override-'));
  try {
    const env = { FFMPEG_PATH: 'ffmpeg-custom' };
    const result = await ensureBundledFfmpeg({
      root,
      env,
      platform: 'linux',
      arch: 'x64',
      spawn(command) {
        assert.equal(command, 'ffmpeg-custom');
        return { status: 0, error: null };
      },
    });
    assert.equal(result, 'ffmpeg-custom');
    assert.equal(env.FFMPEG_BIN, 'ffmpeg-custom');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('installs the checksum-pinned BtbN Linux build and verifies its version plus PCM output', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'hsocrack-btbn-install-'));
  try {
    const directory = createPackage(root, { binary: true });
    const payload = Buffer.from('mock verified BtbN archive');
    const build = {
      ...BTBN_LINUX_BUILDS.x64,
      sha256: createHash('sha256').update(payload).digest('hex'),
    };
    const entry = 'ffmpeg-n9.1-55-g7b14643730-linux64-gpl-9.1/bin/ffmpeg';
    const env = { FFMPEG_PATH: 'ffmpeg' };
    const logger = createLogger();
    const commands = [];
    const result = await ensureBundledFfmpeg({
      root,
      env,
      platform: 'linux',
      arch: 'x64',
      logger,
      linuxBuilds: { x64: build },
      fetchImpl: async (url) => {
        assert.ok(url.endsWith(build.archive));
        return new Response(payload, { status: 200 });
      },
      spawn(command, args) {
        commands.push({ command, args });
        if (command === 'ffmpeg') return notFound();
        if (command === 'tar' && args[0] === '-tJf') {
          return { status: 0, stdout: entry + '\n', stderr: '' };
        }
        if (command === 'tar' && args[0] === '-xJf') {
          const directoryArg = args[args.indexOf('-C') + 1];
          const extracted = path.join(directoryArg, ...entry.split('/'));
          fs.mkdirSync(path.dirname(extracted), { recursive: true });
          fs.writeFileSync(extracted, 'mock BtbN executable');
          fs.chmodSync(extracted, 0o755);
          return { status: 0, stdout: '', stderr: '' };
        }
        if (String(command).endsWith(path.join('bin', 'ffmpeg')) || command === path.join(directory, 'ffmpeg')) {
          if (args[0] === '-version') {
            return { status: 0, stdout: 'ffmpeg version n9.1-55-g7b14643730-static\n', stderr: '' };
          }
          return { status: 0, stdout: '', stderr: '' };
        }
        return notFound();
      },
    });

    assert.equal(result, path.join(directory, 'ffmpeg'));
    assert.equal(env.FFMPEG_BIN, result);
    assert.equal(env.FFMPEG_PATH, '');
    assert.equal(fs.readFileSync(result, 'utf8'), 'mock BtbN executable');
    assert.equal(fs.readFileSync(path.join(directory, '.hsocrack-ffmpeg-build'), 'utf8').trim(), build.buildId);
    assert.ok(commands.some(({ command, args }) => command === 'tar' && args[0] === '-xJf'));
    assert.match(logger.infoMessages.join(' '), /Installed and verified BtbN Linux static build/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('refuses to install a BtbN archive whose SHA-256 does not match', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'hsocrack-btbn-hash-'));
  try {
    createPackage(root);
    const logger = createLogger();
    const env = {};
    let tarCalls = 0;
    const result = await ensureBundledFfmpeg({
      root,
      env,
      platform: 'linux',
      arch: 'x64',
      logger,
      fetchImpl: async () => new Response(Buffer.from('wrong archive'), { status: 200 }),
      spawn(command, args) {
        if (command === 'ffmpeg') return notFound();
        if (command === 'tar') tarCalls += 1;
        return notFound();
      },
    });

    assert.equal(result, null);
    assert.equal(tarCalls, 0);
    assert.equal(Object.hasOwn(env, 'FFMPEG_BIN'), false);
    assert.match(logger.errorMessages.join(' '), /SHA-256 mismatch/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
