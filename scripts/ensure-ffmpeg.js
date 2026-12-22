import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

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

/**
 * Ensure ffmpeg-static's platform binary exists and explicitly hand its path
 * to the child bot process. Some host environments expose FFMPEG_BIN as a
 * bare command name, which can mask the bundled binary and fail on PATH.
 */
export function ensureBundledFfmpeg({
  root = process.cwd(),
  env = process.env,
  platform = process.platform,
  spawn = spawnSync,
  logger = console,
} = {}) {
  const packageDirectory = path.join(root, 'node_modules', 'ffmpeg-static');
  const executableName = platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg';
  const binaryPath = path.join(packageDirectory, executableName);
  const installerPath = path.join(packageDirectory, 'install.js');

  const configuredCommand = String(env.FFMPEG_PATH || '').trim();
  if (configuredCommand) {
    logger.info?.('[ffmpeg] Using FFMPEG_PATH override from the host configuration.');
    return configuredCommand;
  }

  const configuredBin = String(env.FFMPEG_BIN || '').trim();
  if (configuredBin && isPathLike(configuredBin)) {
    const resolved = path.resolve(root, configuredBin);
    if (makeExecutable(resolved, platform)) {
      env.FFMPEG_BIN = resolved;
      logger.info?.('[ffmpeg] Using configured FFmpeg binary: ' + resolved);
      return resolved;
    }
  } else if (configuredBin && !isPathLike(configuredBin)) {
    const commandCheck = spawn(configuredBin, ['-version'], {
      cwd: root,
      env,
      stdio: 'ignore',
      timeout: 5000,
    });
    if (!commandCheck.error && commandCheck.status === 0) {
      logger.info?.('[ffmpeg] Using FFmpeg command available on the host PATH: ' + configuredBin);
      return configuredBin;
    }
  }

  if (makeExecutable(binaryPath, platform)) {
    env.FFMPEG_BIN = binaryPath;
    logger.info?.('[ffmpeg] Verified bundled executable: ' + binaryPath);
    return binaryPath;
  }

  if (!isFile(installerPath)) {
    delete env.FFMPEG_BIN;
    logger.error?.('[ffmpeg] ffmpeg-static is installed without its installer or bundled binary. Reinstall dependencies on Kravn.');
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
  logger.error?.('[ffmpeg] No usable bundled FFmpeg was found. Check the Kravn install log for the download error, or set FFMPEG_PATH to an installed FFmpeg executable.');
  return null;
}
