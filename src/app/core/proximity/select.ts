import type { Coverage, Duty, HoursEvaluator, Pharmacy, SortMode, Status } from '../models/types';
import type { PharmacyIndex } from '../geo/pharmacy-index';
import { parseHours } from '../status/hours';
import { resolveStatus } from '../status/status';

export type StatusFilter = 'garde' | 'ouverte' | 'h24';

export interface Filters {
  radiusKm: number;
  /** Combinaison OU ; vide = toutes */
  statuses: readonly StatusFilter[];
  sort: SortMode;
  withPhone: boolean;
}

export const DEFAULT_FILTERS: Filters = { radiusKm: 5, statuses: [], sort: 'distance', withPhone: false };
export const MIN_RADIUS_KM = 1;
export const MAX_RADIUS_KM = 20;

export interface StatusContext {
  coverages: readonly Coverage[];
  duties: readonly Duty[];
  hours: HoursEvaluator;
  isHoliday: (t: number) => boolean;
}

export interface ListItem {
  p: Pharmacy;
  /** null : position de l'utilisateur inconnue, la distance n'est pas affichée. */
  distanceM: number | null;
  status: Status;
  /** Douala : la pharmacie est sur l'autre rive du Wouri */
  otherBank: boolean;
}

export interface NearbyResult {
  /** Résultats dans le rayon, triés */
  items: ListItem[];
  /** Nombre exact correspondant aux filtres dans le rayon (bouton « Afficher N ») */
  total: number;
  /** Filtre « De garde » vide dans le rayon : gardes les plus proches hors rayon */
  outOfRadius: ListItem[];
}

const h24Cache = new Map<string, boolean>();
export function is24h(hours: string | undefined): boolean {
  if (!hours) return false;
  let v = h24Cache.get(hours);
  if (v === undefined) {
    const parsed = parseHours(hours);
    v = !!parsed && parsed.week.every((day) => day.some(([a, b]) => a === 0 && b >= 1440));
    h24Cache.set(hours, v);
  }
  return v;
}

export function matchesFilters(p: Pharmacy, status: Status, f: Filters): boolean {
  if (f.withPhone && p.phones.length === 0) return false;
  if (f.statuses.length === 0) return true;
  return f.statuses.some((s) => {
    if (s === 'garde') return status.kind === 'garde';
    if (s === 'ouverte') return status.kind === 'ouverte' || status.kind === 'garde';
    return is24h(p.openingHours) && status.kind !== 'fermee';
  });
}

export function filterCount(f: Filters): number {
  return (
    (f.radiusKm !== DEFAULT_FILTERS.radiusKm ? 1 : 0) +
    f.statuses.length +
    (f.sort !== 'distance' ? 1 : 0) +
    (f.withPhone ? 1 : 0)
  );
}

/** Rive de l'utilisateur : celle de la plus proche fiche renseignée à moins de 1 km (pas de géométrie du fleuve inventée). */
function userBank(index: PharmacyIndex, lat: number, lon: number): 'left' | 'right' | undefined {
  return index.around(lat, lon, 1, 1, (p) => p.bank !== undefined)[0]?.item.bank;
}

export function selectNearby(
  index: PharmacyIndex,
  origin: { lat: number; lon: number },
  now: number,
  ctx: StatusContext,
  filters: Filters,
  outOfRadiusMax = 3,
): NearbyResult {
  const activeCov = ctx.coverages.filter((c) => Date.parse(c.start) <= now && now < Date.parse(c.end));
  const ids = new Set(activeCov.map((c) => c.id));
  const duties = ctx.duties.filter((d) => ids.has(d.coverageId));
  const memo = new Map<string, Status | null>();
  const statusOf = (p: Pharmacy): Status | null => {
    let s = memo.get(p.lpId);
    if (s === undefined) {
      s = resolveStatus(p, now, activeCov, duties, ctx.hours, ctx.isHoliday);
      memo.set(p.lpId, s);
    }
    return s;
  };
  const bank = userBank(index, origin.lat, origin.lon);

  const build = (radiusKm: number, onlyDuty: boolean, max: number): ListItem[] => {
    const out: ListItem[] = [];
    const found = index.around(origin.lat, origin.lon, max, radiusKm, (p) => {
      const s = statusOf(p);
      if (!s) return false;
      return onlyDuty
        ? s.kind === 'garde' && (!filters.withPhone || p.phones.length > 0)
        : matchesFilters(p, s, filters);
    });
    for (const { item, distanceM } of found) {
      const status = statusOf(item);
      if (status) out.push({ p: item, distanceM, status, otherBank: !!bank && !!item.bank && item.bank !== bank });
    }
    return out;
  };

  const items = build(filters.radiusKm, false, Number.POSITIVE_INFINITY);
  if (filters.sort === 'name') items.sort((a, b) => a.p.name.localeCompare(b.p.name, 'fr'));
  const wantsDuty = filters.statuses.includes('garde');
  const outOfRadius = items.length === 0 && wantsDuty ? build(200, true, outOfRadiusMax) : [];
  return { items, total: items.length, outOfRadius };
}
