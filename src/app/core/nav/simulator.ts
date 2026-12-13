import type { Fix } from './engine';
import { bearingDeg, offsetPoint } from './geom';
import type { LngLat, Route } from './route';

/**
 * Simulateur de positions : rejoue des traces (bruit, saut, tunnel, demi-tour, sortie de route, immobilité, arrivée)
 * pour tester le moteur sans appareil. Déterministe (générateur pseudo-aléatoire à graine). Absent des écrans de version.
 */

export function prng(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5;
    s >>>= 0;
    return s / 4294967296;
  };
}

export interface TraceOptions {
  speedMps: number;
  hz?: number;
  noiseM?: number;
  accuracyM?: number;
  seed?: number;
  startAt?: number;
  /** Distance de départ le long du tracé (m) */
  fromM?: number;
  /** Distance d'arrêt le long du tracé (m) ; défaut : fin */
  toM?: number;
}

/** Point du tracé à la distance `m` depuis le début et cap local. */
export function pointAt(route: Route, m: number): { p: LngLat; bearing: number } {
  const total = route.cum[route.cum.length - 1] as number;
  const d = Math.max(0, Math.min(total, m));
  let i = 0;
  while (i < route.cum.length - 2 && (route.cum[i + 1] as number) < d) i++;
  const a = route.coords[i] as LngLat;
  const b = route.coords[i + 1] as LngLat;
  const seg = (route.cum[i + 1] as number) - (route.cum[i] as number);
  const t = seg === 0 ? 0 : (d - (route.cum[i] as number)) / seg;
  return { p: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], bearing: bearingDeg(a, b) };
}

export function traceAlong(route: Route, o: TraceOptions): Fix[] {
  const hz = o.hz ?? 1;
  const rnd = prng(o.seed ?? 1);
  const total = route.cum[route.cum.length - 1] as number;
  const out: Fix[] = [];
  let m = o.fromM ?? 0;
  const end = o.toM ?? total;
  let t = o.startAt ?? 0;
  const noise = o.noiseM ?? 0;
  for (;;) {
    const { p, bearing } = pointAt(route, m);
    const jitter = noise > 0 ? offsetPoint(p, rnd() * 360, rnd() * noise) : p;
    out.push({
      lat: jitter[1],
      lon: jitter[0],
      accuracyM: o.accuracyM ?? Math.max(4, noise),
      at: t,
      headingDeg: bearing,
      speedMps: o.speedMps,
    });
    if (m >= end) break;
    m = Math.min(end, m + o.speedMps / hz);
    t += 1000 / hz;
  }
  return out;
}

/** Remplace une plage de positions par un déplacement latéral (sortie de route). */
export function deviate(fixes: readonly Fix[], from: number, to: number, lateralM: number): Fix[] {
  return fixes.map((f, i) => {
    if (i < from || i > to) return f;
    const q = offsetPoint([f.lon, f.lat], ((f.headingDeg ?? 0) + 90) % 360, lateralM);
    return { ...f, lon: q[0], lat: q[1] };
  });
}

/** Retire des positions (tunnel) et décale la suite dans le temps. */
export function tunnel(fixes: readonly Fix[], from: number, to: number): Fix[] {
  return fixes.filter((_, i) => i < from || i > to);
}

/** Insère un point aberrant très éloigné. */
export function outlier(fixes: readonly Fix[], at: number, farM: number): Fix[] {
  return fixes.map((f, i) => {
    if (i !== at) return f;
    const q = offsetPoint([f.lon, f.lat], 45, farM);
    return { ...f, lon: q[0], lat: q[1] };
  });
}
