import { AppError } from '../errors/app-error';
import { distM } from './geom';

export type LngLat = [number, number];
export type TravelMode = 'foot' | 'moto' | 'car';

export type ManeuverKind = 'depart' | 'turn' | 'continue' | 'roundabout' | 'fork' | 'merge' | 'uturn' | 'arrive';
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
  /** Durée estimée plutôt que calculée (moto) */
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

/** Rapport moto / voiture pour la durée estimée (aucun profil moto fiable n'existe : estimation marquée « ~ »). */
export const MOTO_FACTOR = 0.85;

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

function kindOf(type: string | undefined): ManeuverKind {
  switch (type) {
    case 'depart':
      return 'depart';
    case 'arrive':
      return 'arrive';
    case 'roundabout':
    case 'rotary':
    case 'roundabout turn':
    case 'exit roundabout':
    case 'exit rotary':
      return 'roundabout';
    case 'fork':
      return 'fork';
    case 'merge':
    case 'on ramp':
    case 'off ramp':
      return 'merge';
    case 'continue':
    case 'new name':
    case 'notification':
    case 'end of road':
      return type === 'end of road' ? 'turn' : 'continue';
    default:
      return 'turn';
  }
}

function isCoord(c: unknown): c is LngLat {
  return Array.isArray(c) && c.length >= 2 && Number.isFinite(c[0]) && Number.isFinite(c[1]);
}

/** Analyse stricte d'une réponse de routage OSRM (format partagé par les services compatibles). */
export function parseOsrmRoutes(json: unknown, mode: TravelMode, idPrefix = 'r'): Route[] {
  const j = json as { code?: string; routes?: OsrmRoute[] } | null;
  if (!j || j.code !== 'Ok' || !Array.isArray(j.routes) || j.routes.length === 0) throw new AppError('INVALID_DATA');
  return j.routes.map((r, n) => {
    const raw = r.geometry?.coordinates;
    if (!Array.isArray(raw) || raw.length < 2 || !raw.every(isCoord)) throw new AppError('INVALID_DATA');
    const coords = raw.map((c) => [c[0], c[1]] as LngLat);
    const cum = cumulative(coords);
    const total = cum[cum.length - 1] as number;
    const factor = mode === 'moto' ? MOTO_FACTOR : 1;
    const steps: RouteStep[] = [];
    let from = 0;
    const byName = new Map<string, number>();
    for (const leg of r.legs ?? []) {
      for (const s of leg.steps ?? []) {
        const loc = s.maneuver?.location;
        if (!isCoord(loc)) continue;
        // Le sommet de la polyligne le plus proche de la manœuvre, en avançant seulement.
        let best = from;
        let bestD = Infinity;
        for (let i = from; i < coords.length; i++) {
          const d = distM(loc as LngLat, coords[i] as LngLat);
          if (d < bestD) {
            bestD = d;
            best = i;
          }
          if (i - from > 400 && bestD < 5) break;
        }
        from = best;
        const kind = kindOf(s.maneuver?.type);
        const modifier = s.maneuver?.modifier ?? 'straight';
        const name = (s.name ?? '').trim();
        steps.push({
          kind,
          side: SIDES[modifier] ?? 'straight',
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
      distanceM: r.distance && r.distance > 0 ? r.distance : total,
      durationS: Math.max(1, (r.duration ?? 0) * factor),
      steps,
      via,
      estimated: mode === 'moto',
    };
  });
}

/** Ligne droite annoncée comme telle quand aucun service n'est joignable (jamais présentée comme un itinéraire). */
export function straightLine(from: LngLat, to: LngLat, mode: TravelMode): Route {
  const d = distM(from, to);
  const speed = mode === 'foot' ? 1.3 : mode === 'moto' ? 8 : 6;
  return {
    id: 'straight',
    mode,
    coords: [from, to],
    cum: [0, d],
    distanceM: d,
    durationS: Math.max(1, d / speed),
    steps: [
      {
        kind: 'depart',
        side: 'straight',
        name: '',
        distanceM: d,
        durationS: d / speed,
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
