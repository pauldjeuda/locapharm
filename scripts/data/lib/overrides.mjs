import { parse } from 'yaml';

const ALLOWED = new Set([
  'name',
  'phones',
  'openingHours',
  'quartier',
  'landmark',
  'bank',
  'closedPermanently',
  'verifiedAt',
  'aliases',
  'street',
  'services',
  'wheelchair',
  'website',
]);

/** Applique des corrections vérifiées (`data/overrides/*.yml`). Une correction doit citer sa raison et sa date. */
export function applyOverrides(pharmacies, yamlTexts) {
  const byId = new Map(pharmacies.map((p) => [p.lpId, { ...p }]));
  const applied = [];
  const errors = [];
  for (const text of yamlTexts) {
    const doc = parse(text);
    for (const o of doc?.overrides ?? []) {
      if (typeof o.lpId !== 'string') {
        errors.push(`correction : « lpId » doit être entre guillemets dans le YAML (lu comme ${typeof o.lpId})`);
        continue;
      }
      const p = byId.get(o.lpId);
      if (!p) {
        errors.push(`correction : lpId inconnu ${o.lpId}`);
        continue;
      }
      if (!o.reason || !o.verifiedAt) {
        errors.push(`correction ${o.lpId} : « reason » et « verifiedAt » obligatoires`);
        continue;
      }
      for (const [k, v] of Object.entries(o.set ?? {})) {
        if (!ALLOWED.has(k)) errors.push(`correction ${o.lpId} : champ non autorisé ${k}`);
        else p[k] = v;
      }
      p.verifiedAt = o.verifiedAt;
      applied.push(o.lpId);
    }
  }
  return { pharmacies: [...byId.values()], applied, errors };
}
