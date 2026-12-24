import { AppError } from '../errors/app-error';
import { distM } from './geom';
import { durationFactor, straightDurationS } from './estimate';

export type LngLat = [number, number];
export type TravelMode = 'foot' | 'moto' | 'car';

export type ManeuverKind =
  'depart' | 'turn' | 'continue' | 'roundabout' | 'roundaboutExit' | 'fork' | 'merge' | 'uturn' | 'arrive';
export type Side =
  'straight' | 'slight_left' | 'left' | 'sharp_left' | 'slight_right' | 'right' | 'sharp_right' | 'uturn';

export interface RouteStep {
  kind: ManeuverKind;
  side: Side;
  /** Nom de la voie ; vide si inconnu (rien n'est inventé). */
  name: string;
  distanceM: number;
  durationS: number;
  /** Point de la manœuvre */
  at: LngLat;
  /** Index du sommet de la polyligne où la manœuvre commence */
  startIndex: number;
  /** Distance cumulée au point de manœuvre */
  startAlongM: number;
  /** Sortie du rond-point (1, 2, ...) */
  exit?: number;
}

export interface Route {
  id: string;
  mode: TravelMode;
  coords: LngLat[];
  /** Distance cumulée à chaque sommet (cum[0] = 0) */
  cum: number[];
  distanceM: number;
  durationS: number;
  steps: RouteStep[];
  /** Voie principale (la plus longue), pour distinguer les alternatives */
  via: string;
  /** Durée estimée (circulation moyenne) plutôt que mesurée : tout mode motorisé, ou ligne droite. */
  estimated: boolean;
}

interface OsrmManeuver {
  type?: string;
  modifier?: string;
  location?: number[];
  exit?: number;
}
interface OsrmStep {
  distance?: number;
  duration?: number;
  name?: string;
  maneuver?: OsrmManeuver;
}
interface OsrmRoute {
  distance?: number;
  duration?: number;
  geometry?: { coordinates?: number[][] };
  legs?: { steps?: OsrmStep[] }[];
}

export function cumulative(coords: readonly LngLat[]): number[] {
  const cum = [0];
  for (let i = 1; i < coords.length; i++)
    cum.push((cum[i - 1] as number) + distM(coords[i - 1] as LngLat, coords[i] as LngLat));
  return cum;
}

const SIDES: Record<string, Side> = {
  straight: 'straight',
  'slight left': 'slight_left',
  left: 'left',
  'sharp left': 'sharp_left',
  'slight right': 'slight_right',
  right: 'right',
  'sharp right': 'sharp_right',
  uturn: 'uturn',
};

/** « continue » et « new name » peuvent cacher un vrai virage (la rue tourne et garde son nom) : le sens l'emporte. */
const isTurn = (side: Side): boolean => side !== 'straight' && !side.startsWith('slight');

function kindOf(type: string | undefined, side: Side): ManeuverKind {
  switch (type) {
    case 'depart':
    case 'arrive':
    case 'fork':
      return type;
    case 'roundabout':
    case 'rotary':
      return 'roundabout';
    case 'exit roundabout':
    case 'exit rotary':
      return 'roundaboutExit';
    case 'merge':
    case 'on ramp':
    case 'off ramp':
      return 'merge';
    case 'continue':
    case 'new name':
    case 'notification':
      return isTurn(side) ? 'turn' : 'continue';
    default:
      // Dont « roundabout turn » : petit rond-point qui se prend comme un carrefour.
      return 'turn';
  }
}

function isCoord(c: unknown): c is LngLat {
  return Array.isArray(c) && c.length >= 2 && Number.isFinite(c[0]) && Number.isFinite(c[1]);
}

/**
 * Sommet du tracé où commence une manœuvre. Si l'itinéraire repasse au même carrefour, plusieurs sommets conviennent :
 * la distance annoncée par les étapes précédentes désigne le bon passage.
 */
function vertexOf(
  at: LngLat,
  coords: readonly LngLat[],
  cum: readonly number[],
  from: number,
  expectedM: number,
): number {
  const near = coords.map((c, i) => (i < from ? Infinity : distM(at, c)));
  const limit = Math.min(...near.slice(from)) + 1;
  let best = from;
  let gap = Infinity;
  for (let i = from; i < coords.length; i++) {
    const g = Math.abs((cum[i] as number) - expectedM);
    if ((near[i] as number) <= limit && g < gap) {
      gap = g;
      best = i;
    }
  }
  return best;
}

/** Analyse stricte d'une réponse de routage OSRM (format partagé par les services compatibles). */
export function parseOsrmRoutes(json: unknown, mode: TravelMode, idPrefix = 'r', nowMs = Date.now()): Route[] {
  const j = json as { code?: string; routes?: OsrmRoute[] } | null;
  if (!j || j.code !== 'Ok' || !Array.isArray(j.routes) || j.routes.length === 0) throw new AppError('INVALID_DATA');
  return j.routes.map((r, n) => {
    const raw = r.geometry?.coordinates;
    if (!Array.isArray(raw) || raw.length < 2 || !raw.every(isCoord)) throw new AppError('INVALID_DATA');
    const coords = raw.map((c) => [c[0], c[1]] as LngLat);
    const cum = cumulative(coords);
    const total = cum[cum.length - 1] as number;
    const factor = durationFactor(mode, nowMs);
    const steps: RouteStep[] = [];
    let from = 0;
    const announced = (r.legs ?? [])
      .flatMap((l) => l.steps ?? [])
      .reduce((n, x) => n + Math.max(0, x.distance ?? 0), 0);
    const ratio = announced > 0 ? total / announced : 1;
    let spent = 0;
    const byName = new Map<string, number>();
    for (const leg of r.legs ?? []) {
      for (const s of leg.steps ?? []) {
        const loc = s.maneuver?.location;
        if (!isCoord(loc)) continue;
        const best = vertexOf(loc, coords, cum, from, spent * ratio);
        from = best;
        spent += Math.max(0, s.distance ?? 0);
        const side = SIDES[s.maneuver?.modifier ?? 'straight'] ?? 'straight';
        const kind = kindOf(s.maneuver?.type, side);
        const name = (s.name ?? '').trim();
        steps.push({
          kind,
          side,
          name,
          distanceM: Math.max(0, s.distance ?? 0),
          durationS: Math.max(0, (s.duration ?? 0) * factor),
          at: [loc[0] as number, loc[1] as number],
          startIndex: best,
          startAlongM: cum[best] as number,
          ...(s.maneuver?.exit ? { exit: s.maneuver.exit } : {}),
        });
        if (name) byName.set(name, (byName.get(name) ?? 0) + Math.max(0, s.distance ?? 0));
      }
    }
    if (steps.length === 0 || steps[steps.length - 1]?.kind !== 'arrive') {
      const last = coords[coords.length - 1] as LngLat;
      steps.push({
        kind: 'arrive',
        side: 'straight',
        name: '',
        distanceM: 0,
        durationS: 0,
        at: last,
        startIndex: coords.length - 1,
        startAlongM: total,
      });
    }
    const via = [...byName.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? '';
    return {
      id: `${idPrefix}${n}`,
      mode,
      coords,
      cum,
      // Longueur du tracé lui-même : la seule cohérente avec l'avancement et la distance des virages.
      distanceM: total,
      durationS: Math.max(1, (r.duration ?? 0) * factor),
      steps,
      via,
      estimated: mode !== 'foot',
    };
  });
}

/** Ligne droite annoncée comme telle quand aucun service n'est joignable (jamais présentée comme un itinéraire). */
export function straightLine(from: LngLat, to: LngLat, mode: TravelMode, nowMs = Date.now()): Route {
  const d = distM(from, to);
  const durationS = straightDurationS(d, mode, nowMs);
  return {
    id: 'straight',
    mode,
    coords: [from, to],
    cum: [0, d],
    distanceM: d,
    durationS,
    steps: [
      {
        kind: 'depart',
        side: 'straight',
        name: '',
        distanceM: d,
        durationS,
        at: from,
        startIndex: 0,
        startAlongM: 0,
      },
      { kind: 'arrive', side: 'straight', name: '', distanceM: 0, durationS: 0, at: to, startIndex: 1, startAlongM: d },
    ],
    via: '',
    estimated: true,
  };
}

/** Repli sans service d'itinéraire : une ligne droite par mode. */
export const straightPlan = (from: LngLat, to: LngLat): Record<TravelMode, Route[]> => ({
  foot: [straightLine(from, to, 'foot')],
  moto: [straightLine(from, to, 'moto')],
  car: [straightLine(from, to, 'car')],
});
