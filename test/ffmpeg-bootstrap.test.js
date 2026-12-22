import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { BTBN_LINUX_BUILDS, ensureBundledFfmpeg } from '../scripts/ensure-ffmpeg.js';

const TINY_BTBN_ARCHIVE_BASE64 = '/Td6WFoAAATm1rRGBMDBAYBQIQEWAAAAAAAAADFa7CvgJ/8AuV0AM2Gw4GZuYgT1HRA6gbOOlzM5Wd1LpA4WZUQGT5haZ9EZvRr0wvWuA9IYQAucpklY2I0A0tkyvJixiR1oeM5lG6bJHlYxZP6ZrWZYwOeHrwF3y3zlkHw32BsZlSFbNty45FHs8zcycEc6LHIBlqbXKD7XMd4zpccea8iqQsfTCi2mJ0SgJoeE36GYRWHLpvXapBV4hloiu7bIgUG7WYfY+8NpSDFJAf4nbiw91dzOBeS1Ep/t9uZdLiAAAAAAymc5L302V/MAAd0BgFAAABdqcNGxxGf7AgAAAAAEWVo=';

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

function linuxFixtureBuild() {
  const payload = Buffer.from(TINY_BTBN_ARCHIVE_BASE64, 'base64');
  const build = {
    ...BTBN_LINUX_BUILDS.x64,
    sha256: createHash('sha256').update(payload).digest('hex'),
  };
  return { payload, build };
}

function linuxSpawnStub(binaryContent = 'mock BtbN executable') {
  const binaries = new Map();
  return (command, args) => {
    if (command === 'ffmpeg' || command === 'ffmpeg-custom') return notFound();
    if (path.basename(String(command)) === 'ffmpeg') {
      if (args[0] === '-version') {
        return { status: 0, stdout: 'ffmpeg version n9.1-55-g7b14643730-static\n', stderr: '' };
      }
      return { status: 0, stdout: '', stderr: '' };
    }
    return notFound();
  };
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

test('installs the checksum-pinned BtbN Linux build using in-process XZ and tar extraction', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'hsocrack-btbn-install-'));
  try {
    const directory = createPackage(root, { binary: true });
    const { payload, build } = linuxFixtureBuild();
    const env = {};
    const logger = createLogger();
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
      spawn: linuxSpawnStub(),
    });

    assert.equal(result, path.join(directory, 'ffmpeg'));
    assert.equal(env.FFMPEG_BIN, result);
    assert.equal(fs.readFileSync(result, 'utf8'), 'fake-ffmpeg-executable\n');
    assert.equal(fs.readFileSync(path.join(directory, '.hsocrack-ffmpeg-build'), 'utf8').trim(), build.buildId);
    assert.equal(fs.readdirSync(directory).some((name) => name.startsWith('.install-')), false);
    assert.match(logger.infoMessages.join(' '), /Installed and verified BtbN Linux static build/);
    assert.equal(logger.errorMessages.length, 0);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('rejects an invalid FFMPEG_PATH override and installs BtbN on Linux', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'hsocrack-btbn-invalid-override-'));
  try {
    const directory = createPackage(root, { binary: true });
    const { payload, build } = linuxFixtureBuild();
    const env = { FFMPEG_PATH: 'ffmpeg' };
    const logger = createLogger();
    const result = await ensureBundledFfmpeg({
      root, env, platform: 'linux', arch: 'x64', logger,
      linuxBuilds: { x64: build },
      fetchImpl: async () => new Response(payload, { status: 200 }),
      spawn: linuxSpawnStub(),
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

test('refuses to install a BtbN archive whose SHA-256 does not match', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'hsocrack-btbn-hash-'));
  try {
    createPackage(root);
    const { payload, build } = linuxFixtureBuild();
    build.sha256 = '0'.repeat(64);
    const logger = createLogger();
    const env = {};
    let ffmpegCalls = 0;
    const result = await ensureBundledFfmpeg({
      root,
      env,
      platform: 'linux',
      arch: 'x64',
      logger,
      linuxBuilds: { x64: build },
      fetchImpl: async () => new Response(payload, { status: 200 }),
      spawn(command) {
        if (command === 'ffmpeg') return notFound();
        ffmpegCalls += 1;
        return notFound();
      },
    });

    assert.equal(result, null);
    assert.equal(ffmpegCalls, 0);
    assert.equal(Object.hasOwn(env, 'FFMPEG_BIN'), false);
    assert.equal(fs.readdirSync(path.join(root, 'node_modules', 'ffmpeg-static')).some((name) => name.startsWith('.install-')), false);
    assert.match(logger.errorMessages.join(' '), /SHA-256 mismatch/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
