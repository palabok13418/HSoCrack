import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sourceDirectory = path.join(root, 'assets', 'web', 'wallpaper');
const outputDirectory = path.resolve(process.env.HSO_WALLPAPER_PREVIEW_OUTPUT ||
  path.join(root, 'assets', 'web', 'wallpaper-previews'));
const sharpVersion = '0.35.6';
const previewRenderVersion = 'full-frame-v2';

function loadSharp() {
  const localRequire = createRequire(import.meta.url);
  try {
    return localRequire('sharp');
  } catch {
    const toolsDirectory = path.join(os.tmpdir(), 'hsocrack-wallpaper-tools-sharp-' + sharpVersion);
    const toolsRequire = createRequire(path.join(toolsDirectory, 'package.json'));
    try { return toolsRequire('sharp'); } catch {}
    const install = spawnSync('npm', [
      'install', '--prefix', toolsDirectory, '--no-save', '--no-package-lock',
      '--no-audit', '--no-fund', '--include=optional', 'sharp@' + sharpVersion,
    ], { cwd: root, encoding: 'utf8', stdio: 'inherit' });
    if (install.error || install.status !== 0) {
      throw new Error('Could not install the isolated wallpaper thumbnail encoder.');
    }
    return toolsRequire('sharp');
  }
}

async function main() {
  if (!fs.existsSync(sourceDirectory)) throw new Error('Wallpaper source directory is missing.');
  let sharp;
  try {
    sharp = loadSharp();
  } catch (error) {
    // Vercel's deployment install intentionally omits the bot's optional
    // dependencies. Do not let the wallpaper preview encoder block the site;
    // account.js falls back to the original, untouched wallpaper image.
    console.warn('[wallpapers] Preview encoder unavailable; the gallery will use original images: ' +
      String(error?.message || error));
    fs.mkdirSync(outputDirectory, { recursive: true });
    return;
  }
  fs.mkdirSync(outputDirectory, { recursive: true });
  const versionMarker = path.join(root, '.hsocrack-wallpaper-preview-version');
  const regenerateAll = !fs.existsSync(versionMarker) ||
    fs.readFileSync(versionMarker, 'utf8').trim() !== previewRenderVersion;
  const originals = fs.readdirSync(sourceDirectory, { withFileTypes: true })
    .filter((entry) => entry.isFile() && /\.(?:jpe?g|png|webp)$/i.test(entry.name))
    .map((entry) => entry.name)
    .sort((a, b) => a.localeCompare(b));
  let generated = 0;
  let skipped = 0;
  let inputBytes = 0;
  let outputBytes = 0;

  for (const filename of originals) {
    const source = path.join(sourceDirectory, filename);
    const previewName = filename.replace(/\.[^.]+$/, '.webp');
    const destination = path.join(outputDirectory, previewName);
    const sourceStats = fs.statSync(source);
    const previewStats = fs.existsSync(destination) ? fs.statSync(destination) : null;
    if (!regenerateAll && previewStats?.isFile() && previewStats.mtimeMs >= sourceStats.mtimeMs) {
      skipped++;
      inputBytes += sourceStats.size;
      outputBytes += previewStats.size;
      continue;
    }
    const result = await sharp(source, { failOn: 'none' })
      .rotate()
      .resize({
        width: 640,
        height: 400,
        fit: 'inside',
        withoutEnlargement: true,
      })
      .webp({ quality: 76, effort: 4, smartSubsample: true })
      .toFile(destination);
    generated++;
    inputBytes += sourceStats.size;
    outputBytes += result.size;
  }
  fs.writeFileSync(versionMarker, previewRenderVersion, 'utf8');
  const reduction = inputBytes > 0 ? Math.round((1 - outputBytes / inputBytes) * 100) : 0;
  console.log('[wallpapers] ' + generated + ' previews generated, ' + skipped + ' reused.');
  console.log('[wallpapers] Originals untouched; gallery preview payload reduced by about ' + reduction + '%.');
}

main().catch((error) => {
  console.error('[wallpapers] Preview generation failed: ' + String(error?.message || error));
  process.exitCode = 1;
});
