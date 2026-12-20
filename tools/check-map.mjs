import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {decode} from '../ride-on-quest/play/renderer/montreal-grid.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const json = path => JSON.parse(readFileSync(path, 'utf8'));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');

export function checkCredits(manifest, notices) {
  const section = notices.split('## Montréal terrain preview')[1] || '';
  const license = manifest.licenseTerms?.['CC-BY-4.0']?.url;
  if (license !== 'https://creativecommons.org/licenses/by/4.0/' ||
      !section.includes(license) || !/\d{1,2} [A-Za-z]+ \d{4}/.test(section))
    throw new Error('Missing Montréal attribution date or licence');
  for (const id of ['terrain', 'grhq', 'aq']) {
    const source = manifest.sources.find(s => s.id === id);
    if (!source || source.license !== 'CC-BY-4.0' || !source.title?.trim() ||
        !source.publisher?.trim() || !source.catalogue?.startsWith('https://') ||
        !manifest.reviewed || !section.includes(source.publisher) ||
        !section.includes(source.catalogue) ||
        !section.replaceAll('–', '-').includes(source.title.replaceAll('–', '-'))) {
      throw new Error('Missing Montréal attribution for ' + id);
    }
  }
}

export function checkAssets(read, expected) {
  for (const name of ['terrain.bin', 'shore.png', 'roads.json']) {
    const bytes = read(name);
    if (sha(bytes) !== expected[name]) throw new Error('SHA-256 mismatch for ' + name);
    if (name === 'terrain.bin') decode(Uint8Array.from(bytes).buffer);
  }
}

if (resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const output = process.argv[2];
  const play = resolve(root, 'ride-on-quest/play');
  const assets = output || resolve(play, 'montreal');
  const manifest = resolve(root, 'data/montreal-sources.json');
  const notices = readFileSync(resolve(output || play, 'THIRD_PARTY_NOTICES.md'));
  checkCredits(json(manifest), notices.toString());
  const read = name => readFileSync(resolve(assets, name));
  checkAssets(read, json(resolve(root, 'data/montreal-assets.json')));
  if (output) {
    const report = json(resolve(output, 'build.json'));
    if (report.format !== 'MTL1' || report.sources !== sha(readFileSync(manifest)) ||
        report.sha256['THIRD_PARTY_NOTICES.md'] !== sha(notices))
      throw new Error('Invalid build manifest or credits');
    checkAssets(read, report.sha256);
  }
  console.log('Verified Montréal assets and credits');
}
