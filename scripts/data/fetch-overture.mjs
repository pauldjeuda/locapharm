// Complément Overture Maps (CLI `overturemaps`, pip install overturemaps). Écrit dans data/raw/.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { CITY_BOUNDS } from './lib/normalize.mjs';

const city = process.argv[2];
if (!CITY_BOUNDS[city]) {
  console.error('usage : node scripts/data/fetch-overture.mjs <douala|yaounde>');
  process.exit(2);
}
mkdirSync('data/raw', { recursive: true });
const out = `data/raw/overture-${city}.geojson`;
execFileSync(
  'overturemaps',
  ['download', `--bbox=${CITY_BOUNDS[city].join(',')}`, '-f', 'geojson', '--type=place', '-o', out],
  { stdio: 'inherit' },
);
const gj = JSON.parse(readFileSync(out, 'utf8'));
writeFileSync(
  `data/raw/overture-${city}.meta.json`,
  JSON.stringify({ retrievedAt: new Date().toISOString(), count: gj.features.length }),
);
console.log(`Overture ${city} : ${gj.features.length} lieux`);
