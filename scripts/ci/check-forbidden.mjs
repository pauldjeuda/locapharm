// Échec si le code ou les assets contiennent une chaîne interdite (PLAN § 3.4).
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, extname, relative } from 'node:path';

const FORBIDDEN = [
  'cdn.tailwindcss',
  'fonts.googleapis',
  'lh3.googleusercontent',
  'ONPC',
  'MINSANTE',
  'OFFICINE CERTIFIÉE',
  'Trafic fluide',
  'OFFICINES 237',
  'Chargement (Skeleton)',
  'Tester Confirmation',
  'alert(',
  'console.log',
];
const ROOTS = ['src', 'public', 'data/published', 'store'];
const EXT = new Set(['.ts', '.html', '.css', '.json', '.svg', '.js', '.mjs', '.md', '.txt', '.yml']);
const SKIP = (p) => p.endsWith('.spec.ts') || p.includes('/e2e/') || p.includes('/dev-catalog/');

function* walk(dir) {
  let names;
  try {
    names = readdirSync(dir);
  } catch {
    return;
  }
  for (const n of names) {
    const p = join(dir, n);
    const st = statSync(p);
    if (st.isDirectory()) yield* walk(p);
    else if (EXT.has(extname(p))) yield p;
  }
}

export function scan(roots = ROOTS, cwd = process.cwd()) {
  const hits = [];
  for (const root of roots) {
    for (const file of walk(join(cwd, root))) {
      if (SKIP(file)) continue;
      const text = readFileSync(file, 'utf8');
      for (const word of FORBIDDEN) if (text.includes(word)) hits.push(`${relative(cwd, file)} : « ${word} »`);
    }
  }
  return hits;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const hits = scan();
  if (hits.length) {
    console.error(`Chaînes interdites trouvées :\n${hits.join('\n')}`);
    process.exit(1);
  }
  console.log('interdits : OK');
}
