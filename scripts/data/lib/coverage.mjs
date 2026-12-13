/** Rapport de couverture : nombre de fiches et de champs renseignés, par ville (docs/COUVERTURE.md). */
const FIELDS = [
  ['phones', 'Téléphone valide', (p) => p.phones.length > 0],
  ['quartier', 'Quartier', (p) => !!p.quartier],
  ['street', 'Rue', (p) => !!p.street],
  ['landmark', 'Repère (terrain)', (p) => !!p.landmark],
  ['openingHours', 'Horaires lisibles', (p) => !!p.openingHours],
  ['h24', 'Horaires 24/7', (p) => p.openingHours?.trim() === '24/7'],
  ['wheelchair', 'Accès fauteuil', (p) => !!p.wheelchair],
  ['website', 'Site web', (p) => !!p.website],
  ['services', 'Services confirmés', (p) => (p.services?.length ?? 0) > 0],
  ['verifiedAt', 'Vérifiée (terrain)', (p) => !!p.verifiedAt],
];

export function coverageStats(pharmacies) {
  const cities = {};
  for (const p of pharmacies) {
    const c = (cities[p.city] ??= { total: 0, fields: {}, sources: {} });
    c.total++;
    for (const [k, , has] of FIELDS) if (has(p)) c.fields[k] = (c.fields[k] ?? 0) + 1;
    for (const s of new Set(p.sources.map((x) => x.name))) c.sources[s] = (c.sources[s] ?? 0) + 1;
  }
  return cities;
}

export function coverageMarkdown(pharmacies, { generatedAt, coverages = 0, review = 0, notes = [] }) {
  const stats = coverageStats(pharmacies);
  const names = Object.keys(stats).sort();
  const total = names.reduce((s, c) => s + stats[c].total, 0);
  const pct = (n, t) => (t === 0 ? '0 %' : `${Math.round((n / t) * 100)} %`);
  const lines = [
    '# Couverture des données',
    '',
    `Généré le ${generatedAt} par \`scripts/data/run.mjs\`. Ne pas modifier à la main.`,
    '',
    `**Total : ${total} fiches** (${names.map((c) => `${c} ${stats[c].total}`).join(', ')}).`,
    `Couvertures de gardes publiées : ${coverages}. Paires à revoir (\`data/review.csv\`) : ${review}.`,
    '',
    `| Champ | ${names.map((c) => `${c} (n)`).join(' | ')} | ${names.map((c) => `${c} (%)`).join(' | ')} |`,
    `|---|${names.map(() => '---:').join('|')}|${names.map(() => '---:').join('|')}|`,
    ...FIELDS.map(
      ([k, label]) =>
        `| ${label} | ${names.map((c) => stats[c].fields[k] ?? 0).join(' | ')} | ${names
          .map((c) => pct(stats[c].fields[k] ?? 0, stats[c].total))
          .join(' | ')} |`,
    ),
    '',
    '## Sources par ville',
    '',
    ...names.map(
      (c) =>
        `- ${c} : ${Object.entries(stats[c].sources)
          .map(([s, n]) => `${s} ${n}`)
          .join(', ')}`,
    ),
  ];
  if (notes.length) lines.push('', '## Notes', '', ...notes.map((n) => `- ${n}`));
  return lines.join('\n') + '\n';
}

/** Paires à revoir : CSV simple, valeurs entre guillemets. */
export function reviewCsv(review) {
  const q = (v) => `"${String(v).replace(/"/g, '""')}"`;
  return (
    ['ref_a,ref_b,nom_a,nom_b', ...review.map((r) => [r.a, r.b, r.names[0], r.names[1]].map(q).join(','))].join('\n') +
    '\n'
  );
}
