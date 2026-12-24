import type { CityId, Units } from '../models/types';
import { distM } from '../nav/geom';

/** Distance à vol d'oiseau en mètres : même calcul que le guidage, pour que tous les écrans affichent la même valeur. */
export const haversineM = (lat1: number, lon1: number, lat2: number, lon2: number): number =>
  distM([lon1, lat1], [lon2, lat2]);

/** Emprises (ouest, sud, est, nord) des villes du lancement. */
export const CITY_BOUNDS: Record<CityId, readonly [number, number, number, number]> = {
  douala: [9.62, 3.95, 9.85, 4.15],
  yaounde: [11.42, 3.75, 11.62, 3.97],
};

export const CITY_CENTERS: Record<CityId, { lat: number; lon: number }> = {
  douala: { lat: 4.0511, lon: 9.7679 },
  yaounde: { lat: 3.848, lon: 11.5021 },
};

export function inBounds(city: CityId, lat: number, lon: number): boolean {
  const [w, s, e, n] = CITY_BOUNDS[city];
  return lon >= w && lon <= e && lat >= s && lat <= n;
}

/** Ville dont l'emprise (élargie de `marginKm`) contient le point, sinon `null` (hors Cameroun / hors zones). */
export function cityAt(lat: number, lon: number, marginKm = 15): CityId | null {
  let best: { id: CityId; d: number } | null = null;
  for (const id of Object.keys(CITY_CENTERS) as CityId[]) {
    const c = CITY_CENTERS[id];
    const d = haversineM(lat, lon, c.lat, c.lon);
    if ((inBounds(id, lat, lon) || d <= marginKm * 1000) && (!best || d < best.d)) best = { id, d };
  }
  return best?.id ?? null;
}

const KM_PER_MI = 1.609344;

export interface DistanceParts {
  value: string;
  unit: 'm' | 'km' | 'mi' | 'ft';
}

/** « 450 m », « 1,2 km », « 0,3 mi » : séparateur décimal selon la langue. */
export function formatDistance(meters: number, units: Units, lang: 'fr' | 'en' = 'fr'): string {
  const sep = (n: string): string => (lang === 'fr' ? n.replace('.', ',') : n);
  if (units === 'km') {
    // 995 m s'arrondit à 1,0 km, jamais à « 1000 m ».
    if (meters < 995) return `${Math.max(10, Math.round(meters / 10) * 10)} m`;
    const km = meters / 1000;
    return `${sep(km < 9.95 ? km.toFixed(1) : String(Math.round(km)))} km`;
  }
  const mi = meters / 1000 / KM_PER_MI;
  if (mi < 0.1) return `${Math.max(10, Math.round((meters * 3.28084) / 10) * 10)} ft`;
  return `${sep(mi < 9.95 ? mi.toFixed(1) : String(Math.round(mi)))} mi`;
}

/** Noms propres des villes (identiques en français et en anglais). */
export const CITY_NAMES: Record<CityId, string> = { douala: 'Douala', yaounde: 'Yaoundé' };
