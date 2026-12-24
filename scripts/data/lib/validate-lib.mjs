import { readFileSync } from 'node:fs';
import Ajv2020 from 'ajv/dist/2020.js';
import { CITY_BOUNDS } from './normalize.mjs';

const ajv = new Ajv2020({ allErrors: true, strict: false });
const load = (n) => JSON.parse(readFileSync(new URL(`../../../data/schema/${n}.schema.json`, import.meta.url), 'utf8'));
export const validators = {
  pharmacy: ajv.compile(load('pharmacy')),
  duty: ajv.compile(load('duty')),
  manifest: ajv.compile(load('manifest')),
  emergency: ajv.compile(load('emergency')),
  holidays: ajv.compile(load('holidays')),
};
const fmt = (v) => (v.errors ?? []).map((e) => `${e.instancePath || '/'} ${e.message}`).join('; ');

/**
 * Validation bloquante des fiches (PLAN § 4.3, étape 5).
 * - schéma, téléphone `^\+237[26]\d{8}$`, point dans l'emprise de la ville ;
 * - un numéro partagé par deux fiches est retiré des deux et signalé.
 * Retourne { errors (bloquantes), warnings, pharmacies (nettoyées) }.
 */
export function validatePharmacies(pharmacies) {
  const errors = [];
  const warnings = [];
  const ids = new Set();
  const ok = [];
  for (const p of pharmacies) {
    if (!validators.pharmacy(p)) {
      errors.push(`${p?.lpId ?? '?'} : ${fmt(validators.pharmacy)}`);
      continue;
    }
    if (ids.has(p.lpId)) {
      errors.push(`${p.lpId} : lpId en double`);
      continue;
    }
    ids.add(p.lpId);
    const [w, s, e, n] = CITY_BOUNDS[p.city];
    if (p.lon < w || p.lon > e || p.lat < s || p.lat > n) {
      errors.push(`${p.lpId} (${p.name}) : hors de l'emprise de ${p.city}`);
      continue;
    }
    ok.push({ ...p, phones: [...p.phones] });
  }
  const owners = new Map();
  for (const p of ok) for (const ph of p.phones) owners.set(ph, [...(owners.get(ph) ?? []), p.lpId]);
  for (const [ph, who] of owners) {
    if (who.length < 2) continue;
    warnings.push(`numéro ${ph} partagé par ${who.join(', ')} : retiré des deux fiches`);
    for (const p of ok) if (who.includes(p.lpId)) p.phones = p.phones.filter((x) => x !== ph);
  }
  return { errors, warnings, pharmacies: ok };
}

/** Gardes : schéma, `end > start`, autorisation obligatoire, `lpId` connu. */
export function validateDuty(duty, knownLpIds) {
  const errors = [];
  if (!validators.duty(duty)) return { errors: [`gardes : ${fmt(validators.duty)}`] };
  const covIds = new Set();
  for (const c of duty.coverages) {
    if (covIds.has(c.id)) errors.push(`couverture ${c.id} : identifiant en double`);
    covIds.add(c.id);
    if (!(Date.parse(c.end) > Date.parse(c.start))) errors.push(`couverture ${c.id} : end <= start`);
    if (!c.source.authorization.trim()) errors.push(`couverture ${c.id} : autorisation manquante`);
  }
  for (const d of duty.duties) {
    if (!covIds.has(d.coverageId)) errors.push(`garde ${d.lpId} : couverture ${d.coverageId} inconnue`);
    if (!knownLpIds.has(d.lpId)) errors.push(`garde refusée : lpId inconnu ${d.lpId}`);
  }
  return { errors };
}

/** Une année manquante ou incomplète dans holidays.json déclenche une alerte (CI). */
export function checkHolidays(holidays, years) {
  const errors = [];
  if (!validators.holidays(holidays)) return [`jours fériés : ${fmt(validators.holidays)}`];
  for (const y of years) if (!holidays.years[y]) errors.push(`jours fériés : année ${y} absente`);
  return errors;
}

/** Protection : une ville qui perd plus de 20 % de ses fiches n'est pas publiée. */
export function dropGuard(previousCounts, nextCounts, maxDrop = 0.2) {
  const problems = [];
  for (const [city, prev] of Object.entries(previousCounts)) {
    const next = nextCounts[city] ?? 0;
    if (prev > 0 && next < prev * (1 - maxDrop))
      problems.push(`${city} : ${prev} → ${next} (baisse > ${maxDrop * 100} %)`);
  }
  return problems;
}

/** Fonctions que l'application sait couper à distance (src/app/core/system/features.service.ts). */
export const REMOTE_FEATURES = ['route', 'navigation', 'voice', 'duty', 'update'];

/** data/app.json : une faute de frappe dans un nom ne couperait rien, sans que personne ne s'en aperçoive. */
export function checkApp(app) {
  const errors = [];
  if (!/^\d+\.\d+\.\d+$/.test(app.minSupported ?? '')) errors.push('data/app.json : « minSupported » invalide');
  if (!Array.isArray(app.disabled)) errors.push('data/app.json : « disabled » doit être une liste');
  else
    for (const d of app.disabled)
      if (!REMOTE_FEATURES.includes(d))
        errors.push(`data/app.json : fonction inconnue « ${d} » (connues : ${REMOTE_FEATURES.join(', ')})`);
  if (app.notice && !(app.notice.fr?.trim() && app.notice.en?.trim()))
    errors.push('data/app.json : « notice » exige un texte « fr » et un texte « en »');
  return errors;
}
