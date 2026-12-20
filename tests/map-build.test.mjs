import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {checkAssets, checkCredits} from '../tools/check-map.mjs';

const read = path => readFileSync(new URL('../' + path, import.meta.url));
const notices = read('ride-on-quest/play/THIRD_PARTY_NOTICES.md').toString();

test('All GIS sources require attribution in the published notices', () => {
  const manifest = JSON.parse(read('data/montreal-sources.json'));
  checkCredits(manifest, notices);
  for (const source of manifest.sources.filter(s => ['terrain', 'grhq', 'aq'].includes(s.id))) {
    const damaged = notices.replaceAll(source.catalogue, '');
    assert.throws(() => checkCredits(manifest, damaged), /Missing Montréal attribution/);
  }
  assert.throws(() => checkCredits(manifest, ''), /attribution/);
});

test('A changed height, shoreline or road fails the release check', () => {
  const expected = JSON.parse(read('data/montreal-assets.json'));
  for (const target of ['terrain.bin', 'shore.png', 'roads.json']) {
    assert.throws(() => checkAssets(name => {
      const bytes = read('ride-on-quest/play/montreal/' + name);
      if (name === target) bytes[88] ^= 1;
      return bytes;
    }, expected), /SHA-256 mismatch/);
  }
});
