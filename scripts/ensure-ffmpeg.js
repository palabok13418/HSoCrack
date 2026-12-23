import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createHash } from 'node:crypto';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { spawnSync } from 'node:child_process';

export const LINUX_FFMPEG_BUILDS = Object.freeze({
  x64: Object.freeze({
    buildId: 'hsocrack-btbN-ffmpeg-9.1-dash-x64',
    versionNeedle: 'g7b14643730',
    downloadUrl: 'https://api.github.com/repos/palabok13418/HSoCrack/releases/assets/921413101',
    sha256: 'a0bf797fa8a002fb582a15f17de81546613fd3d1f360d5f14d38ddc793b51043',
  }),
});

function isFile(filePath) {
  try {
    return fs.statSync(filePath).isFile();
  } catch {
    return false;
  }
}

function makeExecutable(filePath, platform) {
  if (!isFile(filePath)) return false;
  if (platform !== 'win32') {
    try {
      fs.accessSync(filePath, fs.constants.X_OK);
    } catch {
      try {
        fs.chmodSync(filePath, 0o755);
        fs.accessSync(filePath, fs.constants.X_OK);
      } catch {
        return false;
      }
    }
  }
  return true;
}

function isPathLike(value) {
  return path.isAbsolute(value) || value.includes('/') || value.includes(String.fromCharCode(92));
}

function supportsDashDemuxer(command, spawn) {
  const demuxers = spawn(command, ['-hide_banner', '-demuxers'], {
    encoding: 'utf8',
    timeout: 10000,
    maxBuffer: 2 * 1024 * 1024,
  });
  const output = String(demuxers.stdout || '') + String(demuxers.stderr || '');
  return !demuxers.error && demuxers.status === 0 && /^\s*D\s+dash\s/m.test(output);
}

function commandWorks(command, spawn, requireDash = false) {
  const version = spawn(command, ['-version'], {
    encoding: 'utf8',
    timeout: 10000,
    maxBuffer: 1024 * 1024,
  });
  if (version.error || version.status !== 0) return false;

  const smoke = spawn(command, [
    '-hide_banner', '-loglevel', 'error',
    '-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo',
    '-t', '0.1', '-ac', '2', '-ar', '48000',
    '-f', 's16le', '-',
  ], {
    stdio: 'ignore',
    timeout: 10000,
  });
  if (smoke.error || smoke.status !== 0) return false;
  return !requireDash || supportsDashDemuxer(command, spawn);
}


function versionLine(binaryPath, build, spawn) {
  if (!makeExecutable(binaryPath, 'linux')) return null;
  const result = spawn(binaryPath, ['-version'], {
    encoding: 'utf8',
    timeout: 10000,
    maxBuffer: 1024 * 1024,
  });
  const output = String(result.stdout || '') + String(result.stderr || '');
  if (result.error || result.status !== 0 || !output.includes(build.versionNeedle)) return null;

  if (!supportsDashDemuxer(binaryPath, spawn)) return null;

  const smoke = spawn(binaryPath, [
    '-hide_banner', '-loglevel', 'error',
    '-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo',
    '-t', '0.1', '-ac', '2', '-ar', '48000',
    '-f', 's16le', '-',
  ], {
    stdio: 'ignore',
    timeout: 10000,
  });
  if (smoke.error || smoke.status !== 0) return null;
  return output.split(/\r?\n/).find((line) => line.toLowerCase().includes('ffmpeg version')) || 'verified build';
}

async function installLinuxFfmpeg({
  packageDirectory,
  binaryPath,
  build,
  spawn,
  fetchImpl,
  logger,
  githubToken = '',
}) {
  const markerPath = path.join(packageDirectory, '.hsocrack-ffmpeg-build');
  if (fs.existsSync(markerPath) &&
      fs.readFileSync(markerPath, 'utf8').trim() === build.buildId) {
    const existingVersion = versionLine(binaryPath, build, spawn);
    if (existingVersion) {
      logger.info?.('[ffmpeg] Verified Linux static build: ' + existingVersion);
      return binaryPath;
    }
  }

  if (!githubToken) {
    throw new Error('The FFmpeg release is in the private HSoCrack repository. Set GITHUB_RELEASE_TOKEN in Kravn to the same read-only GitHub token used for the private repository (Contents: Read).');
  }

  fs.mkdirSync(packageDirectory, { recursive: true });

  // This is a replacement, not a second installed copy. Remove an older
  // unverified/legacy binary before downloading the 171 MB DASH-capable file,
  // so the upgrade fits Kravn's restricted disk quota.
  fs.rmSync(binaryPath, { force: true });
  fs.rmSync(markerPath, { force: true });

  // Clean only temporary folders owned by this bootstrap, including leftovers
  // from earlier XZ-based installers that may have been killed by Kravn.
  try {
    for (const entry of fs.readdirSync(os.tmpdir(), { withFileTypes: true })) {
      if (entry.isDirectory() && entry.name.startsWith('hsocrack-btb-ffmpeg-')) {
        fs.rmSync(path.join(os.tmpdir(), entry.name), { recursive: true, force: true });
      }
    }
  } catch {
    // Cleanup is best-effort.
  }
  try {
    for (const entry of fs.readdirSync(packageDirectory, { withFileTypes: true })) {
      if (entry.isDirectory() && entry.name.startsWith('.install-')) {
        fs.rmSync(path.join(packageDirectory, entry.name), { recursive: true, force: true });
      }
    }
  } catch {
    // Cleanup is best-effort.
  }

  // Download the standalone ELF executable directly. This avoids XZ/TAR
  // decompression, which exceeds the 384 MB memory ceiling on small hosts.
  const temporaryDirectory = fs.mkdtempSync(path.join(packageDirectory, '.install-'));
  const temporaryBinary = path.join(temporaryDirectory, 'ffmpeg');
  try {
    logger.info?.('[ffmpeg] Downloading the pinned Linux static FFmpeg executable.');

    const response = await fetchImpl(build.downloadUrl, {
      headers: {
        Authorization: 'Bearer ' + githubToken,
        Accept: 'application/octet-stream',
        'X-GitHub-Api-Version': '2022-11-28',
      },
      redirect: 'follow',
      signal: AbortSignal.timeout(300000),
    });
    if (!response?.ok || !response.body) {
      throw new Error('Linux FFmpeg download returned HTTP ' + (response?.status ?? 'no response') + '.');
    }

    const hash = createHash('sha256');
    const hashTap = new Transform({
      transform(chunk, encoding, callback) {
        hash.update(chunk);
        callback(null, chunk);
      },
    });
    await pipeline(
      Readable.fromWeb(response.body),
      hashTap,
      fs.createWriteStream(temporaryBinary, { flags: 'wx', mode: 0o755 }),
    );

    const actualSha = hash.digest('hex');
    if (actualSha !== build.sha256) {
      throw new Error('Linux FFmpeg SHA-256 mismatch; refusing to install an unverified binary.');
    }
    fs.chmodSync(temporaryBinary, 0o755);

    const downloadedVersion = versionLine(temporaryBinary, build, spawn);
    if (!downloadedVersion) {
      throw new Error('Downloaded Linux FFmpeg did not pass its version, DASH-demuxer, and PCM smoke tests.');
    }

    // The temp folder is in the destination filesystem, so this is an atomic
    // rename and does not create a second full-size copy of the executable.
    fs.renameSync(temporaryBinary, binaryPath);
    fs.chmodSync(binaryPath, 0o755);
    const installedVersion = versionLine(binaryPath, build, spawn);
    if (!installedVersion) {
      throw new Error('Installed Linux FFmpeg failed its version, DASH-demuxer, or PCM post-install verification.');
    }

    fs.writeFileSync(markerPath, build.buildId + '\n', 'utf8');
    logger.info?.('[ffmpeg] Installed and verified Linux static build: ' + installedVersion);
    return binaryPath;
  } finally {
    fs.rmSync(temporaryDirectory, { recursive: true, force: true });
  }
}
/**
 * Kravn's Linux container uses a checksum-pinned FFmpeg executable with the DASH demuxer enabled.
 * It is downloaded directly (no XZ/TAR extraction) to stay within the host's
 * fixed 384 MB memory ceiling. Windows/macOS retain ffmpeg-static.
 */
export async function ensureBundledFfmpeg({
  root = process.cwd(),
  env = process.env,
  platform = process.platform,
  arch = process.arch,
  spawn = spawnSync,
  fetchImpl = globalThis.fetch,
  logger = console,
  linuxBuilds = LINUX_FFMPEG_BUILDS,
} = {}) {
  const packageDirectory = path.join(root, 'node_modules', 'ffmpeg-static');
  const executableName = platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg';
  const binaryPath = path.join(packageDirectory, executableName);
  const installerPath = path.join(packageDirectory, 'install.js');

  const configuredCommand = String(env.FFMPEG_PATH || '').trim();
  if (configuredCommand) {
    const resolvedCommand = isPathLike(configuredCommand)
      ? path.resolve(root, configuredCommand)
      : configuredCommand;
    const usable = isPathLike(configuredCommand)
      ? makeExecutable(resolvedCommand, platform) && commandWorks(resolvedCommand, spawn, platform === 'linux')
      : commandWorks(resolvedCommand, spawn, platform === 'linux');
    if (usable) {
      env.FFMPEG_BIN = resolvedCommand;
      logger.info?.('[ffmpeg] Using verified FFMPEG_PATH override: ' + resolvedCommand);
      return resolvedCommand;
    }
    logger.warn?.('[ffmpeg] Ignoring FFMPEG_PATH because it is not an executable FFmpeg: ' + configuredCommand);
    // Prevent the bot's own dotenv loader from restoring this invalid value
    // after the startup wrapper has selected a working replacement.
    env.FFMPEG_PATH = '';
  }

  const configuredBin = String(env.FFMPEG_BIN || '').trim();
  if (configuredBin && isPathLike(configuredBin)) {
    const resolved = path.resolve(root, configuredBin);
    if (makeExecutable(resolved, platform) && commandWorks(resolved, spawn, platform === 'linux')) {
      env.FFMPEG_BIN = resolved;
      logger.info?.('[ffmpeg] Using configured FFmpeg binary: ' + resolved);
      return resolved;
    }
  } else if (configuredBin && !isPathLike(configuredBin)) {
    if (commandWorks(configuredBin, spawn, platform === 'linux')) {
      logger.info?.('[ffmpeg] Using FFmpeg command available on the host PATH: ' + configuredBin);
      return configuredBin;
    }
  }

  if (platform === 'linux' && !linuxBuilds[arch]) {
    delete env.FFMPEG_BIN;
    logger.error?.('[ffmpeg] No verified DASH-capable Linux FFmpeg build is available for architecture ' + arch + '.');
    return null;
  }

  if (platform === 'linux') {
    if (!configuredBin && commandWorks('ffmpeg', spawn, true)) {
      env.FFMPEG_BIN = 'ffmpeg';
      logger.info?.('[ffmpeg] Using the host Linux FFmpeg executable.');
      return 'ffmpeg';
    }

    try {
      const installed = await installLinuxFfmpeg({
        packageDirectory,
        binaryPath,
        build: linuxBuilds[arch],
        spawn,
        fetchImpl,
        logger,
        githubToken: String(env.GITHUB_RELEASE_TOKEN || env.GIT_TOKEN || '').trim(),
      });
      env.FFMPEG_BIN = installed;
      return installed;
    } catch (error) {
      delete env.FFMPEG_BIN;
      logger.error?.('[ffmpeg] Could not install the verified Linux static build: ' +
        String(error?.message || error).slice(0, 240));
      logger.error?.('[ffmpeg] Playback needs a working system FFmpeg command or a successful static Linux download. The bot cannot start until a verified FFmpeg executable is available.');
      return null;
    }
  }

  if (makeExecutable(binaryPath, platform)) {
    env.FFMPEG_BIN = binaryPath;
    logger.info?.('[ffmpeg] Verified bundled executable: ' + binaryPath);
    return binaryPath;
  }

  if (!isFile(installerPath)) {
    delete env.FFMPEG_BIN;
    logger.error?.('[ffmpeg] ffmpeg-static is installed without its installer or bundled binary. Reinstall dependencies on the host.');
    return null;
  }

  logger.warn?.('[ffmpeg] Bundled executable is missing; retrying the ffmpeg-static installer.');
  const installEnv = { ...env };
  delete installEnv.FFMPEG_BIN;
  const result = spawn(process.execPath, [installerPath], {
    cwd: packageDirectory,
    env: installEnv,
    stdio: 'inherit',
    timeout: 180000,
  });

  if (result.error) {
    logger.error?.('[ffmpeg] Installer could not run: ' + result.error.message);
  } else if (result.status !== 0) {
    logger.error?.('[ffmpeg] Installer exited with code ' + (result.status ?? 'unknown') + '.');
  }

  if (!result.error && result.status === 0 && makeExecutable(binaryPath, platform)) {
    env.FFMPEG_BIN = binaryPath;
    logger.info?.('[ffmpeg] Installed and verified bundled executable: ' + binaryPath);
    return binaryPath;
  }

  delete env.FFMPEG_BIN;
  logger.error?.('[ffmpeg] No usable bundled FFmpeg was found. Check the host install log or set FFMPEG_PATH to an installed FFmpeg executable.');
  return null;
}
