// Collecte OSM (Overpass) : UNE requête par ville, au plus une fois par jour. Écrit dans data/raw/.
import { mkdirSync, writeFileSync } from 'node:fs';
import { CITY_BOUNDS } from './lib/normalize.mjs';
import { queryOverpass } from './lib/overpass.mjs';

const city = process.argv[2];
if (!CITY_BOUNDS[city]) {
  console.error('usage : node scripts/data/fetch-osm.mjs <douala|yaounde>');
  process.exit(2);
}
const [w, s, e, n] = CITY_BOUNDS[city];
const q = `[out:json][timeout:60];nwr["amenity"="pharmacy"](${s},${w},${n},${e});out center tags;`;
const json = await queryOverpass(q);
// 75 (EX_TEMPFAIL) : services publics indisponibles, à distinguer d'une erreur de notre code.
if (!json) process.exit(75);
mkdirSync('data/raw', { recursive: true });
writeFileSync(
  `data/raw/osm-${city}.json`,
  JSON.stringify({ retrievedAt: new Date().toISOString(), elements: json.elements }),
);
console.log(`OSM ${city} : ${json.elements.length} éléments`);
