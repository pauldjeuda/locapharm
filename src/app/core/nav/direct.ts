import { bearingDeg, distM } from './geom';
import type { LngLat } from './route';

/** À cette distance de la pharmacie, l'utilisateur peut confirmer lui-même son arrivée. */
const NEAR_M = 150;

export interface Direct {
  distanceM: number;
  bearingDeg: number;
}

/** À vol d'oiseau, de la position à la pharmacie. */
export function directTo(from: LngLat | null, dest: { lat: number; lon: number } | null): Direct | null {
  if (!from || !dest) return null;
  const to: LngLat = [dest.lon, dest.lat];
  return { distanceM: distM(from, to), bearingDeg: bearingDeg(from, to) };
}

export const isNear = (d: Direct | null, accuracyM: number): boolean =>
  !!d && d.distanceM <= Math.max(NEAR_M, Math.min(accuracyM, 2000));
