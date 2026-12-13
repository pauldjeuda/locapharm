import { distanceM, nameKey, similarity } from './normalize.mjs';
import { ulid } from './ulid.mjs';

export const MATCH_DIST_M = 80;
export const MATCH_SIM = 0.85;
export const REVIEW_SIM = 0.6;

/** Classe une paire : 'match' (fusion), 'review' (revue humaine, jamais de fusion automatique), 'no'. */
export function classify(a, b) {
  if (distanceM(a.lat, a.lon, b.lat, b.lon) >= MATCH_DIST_M) return 'no';
  const s = similarity(a.name, b.name);
  if (s >= MATCH_SIM) return 'match';
  if (s >= REVIEW_SIM) return 'review';
  return 'no';
}

/**
 * Rapproche des enregistrements bruts avec le registre (lp_id ↔ références).
 * Retourne les fiches fusionnées, le registre mis à jour et la file de revue.
 * Les identifiants sont stables : une référence connue garde toujours son lpId.
 */
export function reconcile(records, registry, { now = Date.now(), mint = ulid } = {}) {
  const byRef = new Map();
  for (const e of registry.entries) for (const [src, ref] of Object.entries(e.refs)) byRef.set(`${src}:${ref}`, e);
  const entries = registry.entries.map((e) => ({ ...e, refs: { ...e.refs } }));
  const entryById = new Map(entries.map((e) => [e.lpId, e]));
  for (const k of byRef.keys()) byRef.set(k, entryById.get(byRef.get(k).lpId));

  const groups = new Map(); // lpId → enregistrements
  const review = [];
  const ordered = [...records].sort((a, b) =>
    a.source === b.source ? a.ref.localeCompare(b.ref) : a.source === 'osm' ? -1 : 1,
  );

  for (const r of ordered) {
    let entry = byRef.get(`${r.source}:${r.ref}`);
    if (!entry) {
      for (const [id, group] of groups) {
        const verdict = classify(group[0], r);
        const e = entryById.get(id);
        if (verdict === 'match' && !e.refs[r.source]) {
          entry = e;
          break;
        }
        if (verdict === 'review') review.push({ a: group[0].ref, b: r.ref, names: [group[0].name, r.name] });
      }
    }
    if (!entry) {
      entry = { lpId: mint(now), refs: {} };
      entries.push(entry);
      entryById.set(entry.lpId, entry);
    }
    entry.refs[r.source] = r.ref;
    byRef.set(`${r.source}:${r.ref}`, entry);
    if (!groups.has(entry.lpId)) groups.set(entry.lpId, []);
    groups.get(entry.lpId).push(r);
  }

  const pharmacies = [];
  for (const [lpId, group] of groups) {
    const base = group.find((g) => g.source === 'osm') ?? group[0];
    const phones = [...new Set(group.flatMap((g) => g.phones))];
    const entry = entryById.get(lpId);
    // Priorité des sources, champ par champ : OpenStreetMap d'abord, puis Overture ; jamais de valeur vide.
    const field = (k) => {
      const src = [base, ...group].find((g) => g[k] !== undefined && g[k] !== '');
      return src ? { [k]: src[k] } : {};
    };
    pharmacies.push({
      lpId,
      refs: {
        ...(entry.refs.osm ? { osm: entry.refs.osm } : {}),
        ...(entry.refs.overture ? { overture: entry.refs.overture } : {}),
      },
      name: base.name,
      aliases: [...new Set(group.flatMap((g) => g.aliases).filter((a) => nameKey(a) !== nameKey(base.name)))],
      lat: base.lat,
      lon: base.lon,
      phones,
      city: base.city,
      ...field('quartier'),
      ...field('street'),
      ...field('openingHours'),
      ...field('wheelchair'),
      ...field('website'),
      ...(group.some((g) => g.closed) ? { closedPermanently: true } : {}),
      sources: group.map((g) => ({
        name: g.source === 'osm' ? 'OpenStreetMap' : 'Overture Maps',
        retrievedAt: g.retrievedAt,
      })),
    });
  }
  pharmacies.sort((a, b) => a.lpId.localeCompare(b.lpId));
  return { pharmacies, registry: { entries }, review };
}

/** Fiches du registre absentes de la collecte : marquées pour revue, jamais supprimées. */
export function missingFromSources(registry, pharmacies) {
  const present = new Set(pharmacies.map((p) => p.lpId));
  return registry.entries.filter((e) => !present.has(e.lpId)).map((e) => e.lpId);
}
