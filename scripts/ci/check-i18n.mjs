// Parité des clés fr/en (clé manquante = échec) et absence de valeur vide.
import { readFileSync } from 'node:fs';

function flat(obj, prefix = '') {
  return Object.entries(obj).flatMap(([k, v]) =>
    typeof v === 'object' && v !== null ? flat(v, `${prefix}${k}.`) : [[`${prefix}${k}`, v]],
  );
}
const load = (l) => new Map(flat(JSON.parse(readFileSync(`src/assets/i18n/${l}.json`, 'utf8'))));
const fr = load('fr');
const en = load('en');
const errors = [];
for (const k of fr.keys()) if (!en.has(k)) errors.push(`manquante en EN : ${k}`);
for (const k of en.keys()) if (!fr.has(k)) errors.push(`manquante en FR : ${k}`);
for (const [k, v] of [...fr, ...en]) if (typeof v !== 'string' || v.trim() === '') errors.push(`valeur vide : ${k}`);
if (errors.length) {
  console.error(errors.join('\n'));
  process.exit(1);
}
console.log(`i18n : ${fr.size} clés, parité OK`);
