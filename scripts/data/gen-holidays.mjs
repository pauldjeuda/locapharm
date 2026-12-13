// Génère data/holidays.json : fêtes fixes et mobiles chrétiennes du Cameroun.
// Les fêtes musulmanes dépendent de l'observation de la lune : non générées, année marquée « complete: false ».
import { writeFileSync } from 'node:fs';

function easter(y) {
  const a = y % 19,
    b = Math.floor(y / 100),
    c = y % 100,
    d = Math.floor(b / 4),
    e = b % 4;
  const f = Math.floor((b + 8) / 25),
    g = Math.floor((b - f + 1) / 3),
    h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4),
    k = c % 4,
    l = (32 + 2 * e + 2 * i - h - k) % 7,
    m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31),
    day = ((h + l - 7 * m + 114) % 31) + 1;
  return Date.UTC(y, month - 1, day);
}
const iso = (ms) => new Date(ms).toISOString().slice(0, 10);
const years = {};
for (let y = 2026; y <= 2030; y++) {
  const E = easter(y);
  years[y] = {
    complete: false,
    note: 'Fêtes fixes, Vendredi saint et Ascension. Aïd el-Fitr et Aïd el-Kébir à ajouter après annonce officielle.',
    dates: [
      `${y}-01-01`,
      `${y}-02-11`,
      iso(E - 2 * 86400000),
      `${y}-05-01`,
      iso(E + 39 * 86400000),
      `${y}-05-20`,
      `${y}-08-15`,
      `${y}-12-25`,
    ].sort(),
  };
}
writeFileSync('data/holidays.json', JSON.stringify({ years }, null, 2) + '\n');
console.log('holidays.json écrit');
