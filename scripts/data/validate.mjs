// `npm run data:validate` : contrôle les données publiées et embarquées (bloquant).
import { existsSync, readFileSync } from 'node:fs';
import { checkHolidays, validateDuty, validatePharmacies, validators } from './lib/validate-lib.mjs';
import { sha256 } from './lib/publish-lib.mjs';

const dirs = ['src/assets/data', 'data/published'].filter((d) => existsSync(`${d}/manifest.json`));
const errors = [];
for (const dir of dirs) {
  const manifest = JSON.parse(readFileSync(`${dir}/manifest.json`, 'utf8'));
  if (!validators.manifest(manifest)) errors.push(`${dir}/manifest.json invalide`);
  const pharmacies = [];
  let duty = { coverages: [], duties: [] };
  for (const f of manifest.files) {
    const buf = readFileSync(`${dir}/${f.path}`);
    if (sha256(buf) !== f.sha256) errors.push(`${dir}/${f.path} : sha256 différent du manifeste`);
    const json = JSON.parse(buf.toString('utf8'));
    if (f.path.startsWith('duty.')) duty = json;
    else if (f.path.startsWith('emergency.') && !validators.emergency(json)) errors.push(`${f.path} : schéma urgences`);
    else if (f.path.startsWith('holidays.')) {
      const y = new Date().getUTCFullYear();
      errors.push(...checkHolidays(json, [y, y + 1]).map((e) => `${f.path} : ${e}`));
    } else if (json.pharmacies) pharmacies.push(...json.pharmacies);
  }
  const v = validatePharmacies(pharmacies);
  errors.push(...v.errors);
  errors.push(...validateDuty(duty, new Set(pharmacies.map((p) => p.lpId))).errors);
  for (const w of v.warnings) console.warn(`avertissement : ${w}`);
  // Aucune garde fictive dans un jeu embarqué ou publié sans autorisation réelle.
  for (const c of duty.coverages)
    if (/test|fixture|fictif/i.test(c.source.authorization))
      errors.push(`${dir} : couverture de test ${c.id} interdite en production`);
  console.log(`${dir} : ${pharmacies.length} fiches, ${duty.coverages.length} couvertures`);
}
if (errors.length) {
  console.error(errors.join('\n'));
  process.exit(1);
}
console.log('données : OK');
