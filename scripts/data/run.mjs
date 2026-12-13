// Pipeline complet : data/raw → rapprochement → corrections → validation → publication (+ jeu embarqué).
// Usage : node scripts/data/run.mjs [--embed]
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fromOsm, fromOverture } from './lib/sources.mjs';
import { missingFromSources, reconcile } from './lib/match.mjs';
import { applyOverrides } from './lib/overrides.mjs';
import { dropGuard, validateDuty, validatePharmacies } from './lib/validate-lib.mjs';
import { buildPublication } from './lib/publish-lib.mjs';
import { coverageMarkdown, reviewCsv } from './lib/coverage.mjs';

const read = (p, fallback) => (existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : fallback);
const now = new Date();
const records = [];
for (const city of ['douala', 'yaounde']) {
  const osm = read(`data/raw/osm-${city}.json`, null);
  if (osm)
    for (const el of osm.elements) {
      const r = fromOsm(el, osm.retrievedAt);
      if (r?.city) records.push(r);
    }
  const ov = read(`data/raw/overture-${city}.geojson`, null);
  const meta = read(`data/raw/overture-${city}.meta.json`, { retrievedAt: now.toISOString() });
  if (ov)
    for (const f of ov.features) {
      const r = fromOverture(f, meta.retrievedAt);
      if (r?.city) records.push(r);
    }
}

const registry = read('data/registry.json', { entries: [] });
const prev = read('data/published/manifest.json', null);
const previousCounts = {};
if (prev) {
  for (const f of prev.files) {
    const j = read(`data/published/${f.path}`, null);
    if (j?.city) previousCounts[j.city] = j.pharmacies.length;
  }
}

let {
  pharmacies,
  registry: newRegistry,
  review,
} = records.length ? reconcile(records, registry, { now: now.getTime() }) : { pharmacies: [], registry, review: [] };

// Une fiche absente de la collecte n'est pas supprimée : elle est conservée et marquée pour revue.
const previousPharmacies = prev
  ? prev.files.flatMap((f) => read(`data/published/${f.path}`, { pharmacies: [] }).pharmacies ?? [])
  : [];
const gone = new Set(missingFromSources(newRegistry, pharmacies));
const kept = previousPharmacies.filter((p) => gone.has(p.lpId));
pharmacies = records.length ? [...pharmacies, ...kept] : previousPharmacies;

const overrideTexts = existsSync('data/overrides')
  ? readdirSync('data/overrides')
      .filter((f) => f.endsWith('.yml'))
      .map((f) => readFileSync(`data/overrides/${f}`, 'utf8'))
  : [];
const ov = applyOverrides(pharmacies, overrideTexts);
const v = validatePharmacies(ov.pharmacies);

// Gardes : uniquement des dépôts avec autorisation (data/duty/inbox/*.json).
const duty = { coverages: [], duties: [] };
const inbox = existsSync('data/duty/inbox') ? readdirSync('data/duty/inbox').filter((f) => f.endsWith('.json')) : [];
const known = new Set(v.pharmacies.map((p) => p.lpId));
const dutyErrors = [];
for (const f of inbox) {
  const d = JSON.parse(readFileSync(`data/duty/inbox/${f}`, 'utf8'));
  const r = validateDuty(d, known);
  if (r.errors.length) dutyErrors.push(...r.errors.map((e) => `${f} : ${e}`));
  else {
    duty.coverages.push(...d.coverages);
    duty.duties.push(...d.duties);
  }
}

const errors = [...ov.errors, ...v.errors, ...dutyErrors];
const counts = {};
for (const p of v.pharmacies) counts[p.city] = (counts[p.city] ?? 0) + 1;
const drops = dropGuard(previousCounts, counts);
if (errors.length || drops.length) {
  console.error([...errors, ...drops.map((d) => `PROTECTION : ${d}`)].join('\n'));
  writeFileSync(
    'data/raw/ISSUE.md',
    `# Publication bloquée\n\n${[...errors, ...drops].map((e) => `- ${e}`).join('\n')}\n`,
  );
  process.exit(1);
}
for (const w of v.warnings) console.warn(`avertissement : ${w}`);
writeFileSync('data/review.csv', reviewCsv(review));

const holidays = read('data/holidays.json', { years: {} });
const emergency = read('data/emergency.json', { numbers: [] });
const pkg = read('package.json', { version: '1.0.0' });
const { files, manifest } = buildPublication({
  pharmacies: v.pharmacies,
  duty,
  holidays,
  emergency,
  generatedAt: now.toISOString(),
  version: now.toISOString().slice(0, 16).replace(/[-:T]/g, ''),
  app: {
    minSupported: '1.0.0',
    latest: pkg.version,
    disabled: [],
    ...(prev?.app?.notice ? { notice: prev.app.notice } : {}),
  },
});
const out = (dir) => {
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  for (const f of files) writeFileSync(`${dir}/${f.name}`, f.body);
  writeFileSync(`${dir}/manifest.json`, JSON.stringify(manifest, null, 2) + '\n');
};
out('data/published');
if (process.argv.includes('--embed')) out('src/assets/data');
const notes = [];
if (!records.length)
  notes.push(
    "Aucune collecte dans data/raw pour cette exécution : les fiches publiées précédemment sont reprises telles quelles. La collecte (Overpass, Overture) s'exécute dans le workflow quotidien « data » ; elle n'est pas joignable depuis l'environnement de développement.",
  );
if (!existsSync('data/raw/overture-douala.geojson') && !existsSync('data/raw/overture-yaounde.geojson'))
  notes.push('Overture Maps non collecté pour cette exécution.');
mkdirSync('docs', { recursive: true });
writeFileSync(
  'docs/COUVERTURE.md',
  coverageMarkdown(v.pharmacies, {
    generatedAt: now.toISOString(),
    coverages: duty.coverages.length,
    review: review.length,
    notes,
  }),
);
if (records.length) writeFileSync('data/registry.json', JSON.stringify(newRegistry, null, 2) + '\n');
console.log(`publié : ${v.pharmacies.length} fiches (${JSON.stringify(counts)}), ${duty.coverages.length} couvertures`);
