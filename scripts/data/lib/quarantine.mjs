import { distanceM } from './normalize.mjs';

const plain = (s) =>
  String(s)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
/** « Pharmacie », « Pharmacy » et les fautes courantes (Phamacie, Phamarcie…). */
export const looksLikePharmacy = (name) => /phar?m/.test(plain(name));
/** Commerces voisins d'une officine, mais qui n'en sont pas une. */
const OTHER_TRADE = /parapharm|veterinair|\bvet\b/;

/**
 * Motif de mise en attente automatique, ou null. Trois cas sûrs seulement ; le reste relève de `data/quarantine.yml`.
 * Une fiche en attente n'est pas supprimée : elle n'est simplement plus publiée tant qu'elle n'est pas vérifiée.
 */
export function autoReason(p, all) {
  if (OTHER_TRADE.test(plain(p.name))) return 'Le nom annonce une parapharmacie ou un commerce vétérinaire';
  if (p.sources.every((s) => s.name === 'Overture Maps') && !looksLikePharmacy(p.name))
    return "Le nom n'évoque pas une pharmacie, et la seule source est Overture Maps";
  if (all.some((o) => o.lpId !== p.lpId && o.lat === p.lat && o.lon === p.lon))
    return 'Position identique à celle d’une autre fiche : point par défaut, pas une adresse';
  return null;
}

/** Sépare les fiches publiables des fiches en attente. `hold` et `release` viennent de `data/quarantine.yml`. */
export function applyQuarantine(pharmacies, { hold = [], release = [] } = {}) {
  const errors = [];
  for (const h of hold) if (!h.lpId || !h.reason) errors.push(`mise en attente : « lpId » et « reason » obligatoires`);
  for (const r of release)
    if (!r.lpId || !r.reason || !r.verifiedAt)
      errors.push(`remise en ligne ${r.lpId ?? '?'} : « lpId », « reason » et « verifiedAt » obligatoires`);
  const manual = new Map(hold.map((h) => [h.lpId, h.reason]));
  const released = new Set(release.map((r) => r.lpId));
  const published = [];
  const held = [];
  for (const p of pharmacies) {
    const reason = released.has(p.lpId) ? null : (manual.get(p.lpId) ?? autoReason(p, pharmacies));
    if (reason) held.push({ reason, pharmacy: p });
    else published.push(p);
  }
  return { published, held, errors };
}

/** Fiches publiées dont le nom ne dit pas « pharmacie » : gardées (OpenStreetMap les classe comme telles), à confirmer. */
export const toConfirm = (published) => published.filter((p) => !looksLikePharmacy(p.name));

/** Paires publiées à moins de 40 m l'une de l'autre : doublons possibles, jamais fusionnés sans revue. */
export function closePairs(published, maxM = 40) {
  const out = [];
  published.forEach((a, i) => {
    for (const b of published.slice(i + 1)) {
      const d = distanceM(a.lat, a.lon, b.lat, b.lon);
      if (d < maxM) out.push({ a, b, m: Math.round(d) });
    }
  });
  return out;
}

const CITY = { douala: 'Douala', yaounde: 'Yaoundé' };
const map = (p) => `[carte](https://www.openstreetmap.org/?mlat=${p.lat}&mlon=${p.lon}#map=19/${p.lat}/${p.lon})`;
const cell = (s) => String(s).replace(/\|/g, '/');

/** Liste à valider par le propriétaire (docs/LIEUX_A_VERIFIER.md). */
export function quarantineMarkdown(held, published) {
  const confirm = toConfirm(published);
  const pairs = closePairs(published);
  return (
    [
      '# Lieux à vérifier',
      '',
      'Généré par `scripts/data/run.mjs`. Ne pas modifier à la main : les décisions vont dans `data/quarantine.yml`.',
      '',
      `## En attente : ${held.length} fiches retirées de l'application, pas supprimées`,
      '',
      'Pour remettre une fiche en ligne : bloc `release` de `data/quarantine.yml`, avec la raison et la date de vérification.',
      '',
      '| Nom | Ville | Motif | Position | Identifiant |',
      '|---|---|---|---|---|',
      ...held.map(
        ({ reason, pharmacy: p }) => `| ${cell(p.name)} | ${CITY[p.city]} | ${reason} | ${map(p)} | \`${p.lpId}\` |`,
      ),
      '',
      `## Conservées, à confirmer : ${confirm.length} fiches`,
      '',
      'Leur nom ne dit pas « pharmacie », mais OpenStreetMap les classe comme telles et rien ne le contredit.',
      '',
      '| Nom | Ville | Position | Identifiant |',
      '|---|---|---|---|',
      ...confirm.map((p) => `| ${cell(p.name)} | ${CITY[p.city]} | ${map(p)} | \`${p.lpId}\` |`),
      '',
      `## Doublons possibles : ${pairs.length} paires à moins de 40 m`,
      '',
      '| Fiche 1 | Fiche 2 | Ville | Écart | Position |',
      '|---|---|---|---:|---|',
      ...pairs.map(({ a, b, m }) => `| ${cell(a.name)} | ${cell(b.name)} | ${CITY[a.city]} | ${m} m | ${map(a)} |`),
    ].join('\n') + '\n'
  );
}
