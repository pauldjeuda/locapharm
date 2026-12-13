// Collecte OSM (Overpass) : UNE requête par ville, au plus une fois par jour. Écrit dans data/raw/.
import { mkdirSync, writeFileSync } from 'node:fs';
import { CITY_BOUNDS } from './lib/normalize.mjs';

const UA = 'locapharm-data/1.0 (+https://github.com/pauldjeuda/locapharm)';
const city = process.argv[2];
if (!CITY_BOUNDS[city]) {
  console.error('usage : node scripts/data/fetch-osm.mjs <douala|yaounde>');
  process.exit(2);
}
const [w, s, e, n] = CITY_BOUNDS[city];
const q = `[out:json][timeout:60];nwr["amenity"="pharmacy"](${s},${w},${n},${e});out center tags;`;
const ENDPOINTS = ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter'];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let res;
for (let attempt = 0; attempt < 4 && !res?.ok; attempt++) {
  if (attempt > 0) await sleep(20_000 * attempt);
  try {
    res = await fetch(ENDPOINTS[attempt % ENDPOINTS.length], {
      method: 'POST',
      headers: { 'User-Agent': UA, 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ data: q }),
      signal: AbortSignal.timeout(90_000),
    });
  } catch (e) {
    console.error(`Overpass : ${e.message}`);
  }
  if (res && !res.ok) console.error(`Overpass : HTTP ${res.status} (essai ${attempt + 1})`);
}
if (!res?.ok) process.exit(1);
const json = await res.json();
mkdirSync('data/raw', { recursive: true });
writeFileSync(
  `data/raw/osm-${city}.json`,
  JSON.stringify({ retrievedAt: new Date().toISOString(), elements: json.elements }),
);
console.log(`OSM ${city} : ${json.elements.length} éléments`);
