import type { Coverage, Duty, HoursEvaluator, Pharmacy, Status } from '../models/types';

/** Statut d'une pharmacie à l'instant `now` (PLAN § 5.1). `null` = fermée définitivement, à ne pas afficher. */
export function resolveStatus(
  p: Pharmacy,
  now: number,
  coverages: readonly Coverage[],
  duties: readonly Duty[],
  hours: HoursEvaluator,
  isHoliday: (t: number) => boolean,
): Status | null {
  if (p.closedPermanently) return null;
  const active = coverages
    .filter((c) => c.city === p.city && Date.parse(c.start) <= now && now < Date.parse(c.end))
    .filter((c) => duties.some((d) => d.coverageId === c.id && d.lpId === p.lpId))
    .sort((a, b) => Date.parse(b.end) - Date.parse(a.end));
  const c = active[0];
  if (c) {
    return { kind: 'garde', until: Date.parse(c.end), source: c.source.name, retrievedAt: c.source.retrievedAt };
  }
  if (!p.openingHours) return { kind: 'a_confirmer', reason: 'no_hours' };
  if (isHoliday(now) && !/\bPH\b|24\/7/.test(p.openingHours)) {
    return { kind: 'a_confirmer', reason: 'holiday' };
  }
  return hours.evaluate(p.openingHours, now) ?? { kind: 'a_confirmer', reason: 'invalid_hours' };
}

/** Au moins une couverture active pour la ville. Faux = « gardes inconnues », jamais « aucune garde ». */
export function dutyKnown(city: Pharmacy['city'], now: number, coverages: readonly Coverage[]): boolean {
  return coverages.some((c) => c.city === city && Date.parse(c.start) <= now && now < Date.parse(c.end));
}

/** Prochaine échéance connue (fin de garde, ouverture, fermeture) pour planifier le recalcul. */
export function nextBoundary(now: number, coverages: readonly Coverage[], statuses: readonly Status[]): number | null {
  const times: number[] = [];
  for (const c of coverages) {
    for (const t of [Date.parse(c.start), Date.parse(c.end)]) if (t > now) times.push(t);
  }
  for (const s of statuses) {
    const t =
      s.kind === 'garde' ? s.until : s.kind === 'ouverte' ? s.until : s.kind === 'fermee' ? s.opensAt : undefined;
    if (t !== undefined && t > now) times.push(t);
  }
  return times.length ? Math.min(...times) : null;
}
