import test from 'node:test';
import assert from 'node:assert/strict';
import { AddonClient, isDolbyAtmos, selectBestNonAtmosQuality } from '../src/services/addon-client.js';

test('recognizes Dolby Atmos flags and JOC codecs', () => {
  assert.equal(isDolbyAtmos({ audioMode: 'DOLBY_ATMOS' }), true);
  assert.equal(isDolbyAtmos({ audioModes: ['DOLBY_ATMOS'] }), true);
  assert.equal(isDolbyAtmos({ audioModes: ['STEREO', 'DOLBY_ATMOS'] }), false);
  assert.equal(isDolbyAtmos({ audioMode: 'DOLBY_ATMOS', audioModes: ['STEREO', 'DOLBY_ATMOS'] }), true);
  assert.equal(isDolbyAtmos({ codec: 'eac3-joc' }), true);
  assert.equal(isDolbyAtmos({ codec: 'flac', audioQuality: 'Lossless · 24-bit / 96 kHz' }), false);
});

test('chooses the highest listed quality that is not Atmos', () => {
  const options = [
    { value: 'low', label: 'Low' },
    { value: 'high', label: 'High (320 kbps)' },
    { value: 'lossless', label: 'Lossless FLAC' },
    { value: 'atmos', label: 'Dolby Atmos' },
    { value: 'hires', label: 'Hi-Res 24-bit / 192 kHz' },
  ];
  assert.equal(selectBestNonAtmosQuality(options).value, 'hires');
  assert.equal(selectBestNonAtmosQuality([
    { value: 'max', label: 'Max Hi-Res; Atmos available only when explicitly requested' },
    { value: 'atmos', label: 'Dolby Atmos' },
    { value: 'lossless', label: 'Lossless FLAC' },
  ]).value, 'max');
});

test('selects the add-on best non-Atmos quality and omits Atmos request flags', async () => {
  const addon = new AddonClient('https://example.test/manifest.json');
  addon.manifest = async () => ({
    id: 'test.addon',
    settings: [
      { key: 'quality', type: 'select', default: 'low', options: [
        { value: 'low', label: 'Low' },
        { value: 'lossless', label: 'Lossless FLAC' },
        { value: 'atmos', label: 'Dolby Atmos' },
      ] },
      { key: 'atmos', type: 'select', default: 'auto' },
    ],
  });

  const settings = await addon.defaultSettings();
  assert.equal(settings.quality, 'lossless');
  assert.equal(Object.keys(settings).some((key) => /atmos|dolby/i.test(key)), false);
  assert.deepEqual(await addon.qualityOptions(), [
    { value: 'lossless', label: 'Lossless FLAC' },
    { value: 'low', label: 'Low' },
  ]);
});

test('does not restore a saved Atmos-only quality', () => {
  const addon = new AddonClient('https://example.test/manifest.json');
  addon.setQuality('atmos');
  assert.equal(addon.selectedQuality, '');
});
