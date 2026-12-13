// Budgets mesurables en CI (PLAN § 9.1) : JS initial compressé hors carte, jeu de données embarqué.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { join } from 'node:path';

const OUT = 'dist/locapharm/browser';
const BUDGET_JS_KB = 350;
const BUDGET_DATA_KB = 1536;
const errors = [];

if (!existsSync(join(OUT, 'index.html'))) {
  console.error('budgets : build introuvable (npm run build)');
  process.exit(1);
}
const html = readFileSync(join(OUT, 'index.html'), 'utf8');
const initial = new Set([...html.matchAll(/(?:src|href)="([^"]+\.js)"/g)].map((m) => m[1]));
let total = 0;
for (const f of initial) {
  const buf = readFileSync(join(OUT, f));
  total += gzipSync(buf).length;
}
const kb = total / 1024;
console.log(`JS initial : ${kb.toFixed(1)} Ko compressés (budget ${BUDGET_JS_KB} Ko)`);
if (kb > BUDGET_JS_KB) errors.push(`JS initial ${kb.toFixed(1)} Ko > ${BUDGET_JS_KB} Ko`);

const dataDir = join(OUT, 'assets/data');
if (existsSync(dataDir)) {
  let d = 0;
  for (const f of readdirSync(dataDir)) d += gzipSync(readFileSync(join(dataDir, f))).length;
  console.log(`Jeu embarqué : ${(d / 1024).toFixed(1)} Ko compressés (budget ${BUDGET_DATA_KB} Ko)`);
  if (d / 1024 > BUDGET_DATA_KB) errors.push('jeu de données embarqué trop gros');
}
// Aucune garde fictive dans un build de release.
if (existsSync(dataDir)) {
  for (const f of readdirSync(dataDir)) {
    if (statSync(join(dataDir, f)).isFile() && /fixture|test/i.test(f))
      errors.push(`fichier de test dans le build : ${f}`);
  }
}
if (errors.length) {
  console.error(errors.join('\n'));
  process.exit(1);
}
console.log('budgets : OK');
