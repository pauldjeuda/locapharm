import type { LngLat } from './route';

/** Ellipsoïde WGS84, celui du GPS : une sphère se trompe de 0,56 % du nord au sud à la latitude du Cameroun. */
const A = 6_378_137;
const F = 1 / 298.257223563;
const E2 = F * (2 - F);
/** Au-delà (environ 50 km), la formule plane ne suffit plus. */
const LOCAL_DEG = 0.5;
const rad = (d: number): number => (d * Math.PI) / 180;
const deg = (r: number): number => (r * 180) / Math.PI;
const wrap = (d: number): number => ((((d + 180) % 360) + 360) % 360) - 180;

/** Mètres par radian de latitude et de longitude, à cette latitude. */
function scale(latDeg: number): { lat: number; lon: number } {
  const sin = Math.sin(rad(latDeg));
  const w = 1 - E2 * sin * sin;
  return { lat: (A * (1 - E2)) / w ** 1.5, lon: (A * Math.cos(rad(latDeg))) / Math.sqrt(w) };
}

/** Écart de a vers b, en mètres vers l'est et le nord (plan local). */
export function offsetM(a: LngLat, b: LngLat): { x: number; y: number } {
  const k = scale((a[1] + b[1]) / 2);
  return { x: rad(wrap(b[0] - a[0])) * k.lon, y: rad(b[1] - a[1]) * k.lat };
}

const isLocal = (a: LngLat, b: LngLat): boolean =>
  Math.abs(b[1] - a[1]) < LOCAL_DEG && Math.abs(wrap(b[0] - a[0])) < LOCAL_DEG;

/** Distance sur l'ellipsoïde WGS84 : au centimètre près en ville, à quelques dizaines de mètres près entre continents. */
export function distM(a: LngLat, b: LngLat): number {
  if (isLocal(a, b)) {
    const { x, y } = offsetM(a, b);
    return Math.hypot(x, y);
  }
  // Grandes distances : arc sur la sphère auxiliaire, corrigé de l'aplatissement (Lambert).
  const reduced = (lat: number): number => Math.atan((1 - F) * Math.tan(rad(lat)));
  const b1 = reduced(a[1]);
  const b2 = reduced(b[1]);
  const dl = rad(b[0] - a[0]);
  const h = Math.sin((b2 - b1) / 2) ** 2 + Math.cos(b1) * Math.cos(b2) * Math.sin(dl / 2) ** 2;
  const s = 2 * Math.asin(Math.min(1, Math.sqrt(h)));
  if (Math.PI - s < 1e-6) return A * s;
  const m = (b1 + b2) / 2;
  const n = (b2 - b1) / 2;
  const u = (s - Math.sin(s)) * ((Math.sin(m) * Math.cos(n)) / Math.cos(s / 2)) ** 2;
  const v = (s + Math.sin(s)) * ((Math.cos(m) * Math.sin(n)) / Math.sin(s / 2)) ** 2;
  return A * (s - (F / 2) * (u + v));
}

/** Cap initial de a vers b, en degrés [0, 360[ (0 = nord). */
export function bearingDeg(a: LngLat, b: LngLat): number {
  if (isLocal(a, b)) {
    const { x, y } = offsetM(a, b);
    return (deg(Math.atan2(x, y)) + 360) % 360;
  }
  const y = Math.sin(rad(b[0] - a[0])) * Math.cos(rad(b[1]));
  const x =
    Math.cos(rad(a[1])) * Math.sin(rad(b[1])) - Math.sin(rad(a[1])) * Math.cos(rad(b[1])) * Math.cos(rad(b[0] - a[0]));
  return (deg(Math.atan2(y, x)) + 360) % 360;
}

/** Point à `x` mètres à l'est et `y` mètres au nord de `a` (plan local : quelques dizaines de kilomètres au plus). */
export function shiftBy(a: LngLat, x: number, y: number): LngLat {
  let k = scale(a[1]);
  let lat = a[1];
  for (let i = 0; i < 3; i++) {
    lat = a[1] + deg(y / k.lat);
    k = scale((a[1] + lat) / 2);
  }
  return [a[0] + deg(x / k.lon), lat];
}

/** Point à `m` mètres de `a` dans la direction `bearing`. */
export const offsetPoint = (a: LngLat, bearing: number, m: number): LngLat =>
  shiftBy(a, m * Math.sin(rad(bearing)), m * Math.cos(rad(bearing)));

export interface Projection {
  /** Point projeté sur le segment */
  point: LngLat;
  /** Distance de p au segment, en mètres */
  distM: number;
  /** Position le long du segment, 0..1 */
  t: number;
}

/** Projection d'un point sur un segment, en mètres dans le plan local. */
export function projectOnSegment(p: LngLat, a: LngLat, b: LngLat): Projection {
  const k = scale((a[1] + b[1]) / 2);
  const x = (q: LngLat): number => rad(q[0] - a[0]) * k.lon;
  const y = (q: LngLat): number => rad(q[1] - a[1]) * k.lat;
  const dx = x(b);
  const dy = y(b);
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, (x(p) * dx + y(p) * dy) / len2));
  const point: LngLat = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  return { point, distM: Math.hypot(x(p) - dx * t, y(p) - dy * t), t };
}

/** Point du tracé à cette distance du départ. */
export function pointAlong(
  { coords, cum }: { coords: readonly LngLat[]; cum: readonly number[] },
  along: number,
): LngLat {
  const last = coords.length - 1;
  if (along <= 0) return coords[0] as LngLat;
  if (along >= (cum[last] as number)) return coords[last] as LngLat;
  let lo = 0;
  let hi = last;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if ((cum[mid] as number) <= along) lo = mid;
    else hi = mid;
  }
  const a = coords[lo] as LngLat;
  const b = coords[hi] as LngLat;
  const len = (cum[hi] as number) - (cum[lo] as number);
  const t = len > 0 ? (along - (cum[lo] as number)) / len : 0;
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}

/** Écart angulaire signé a→b dans ]-180, 180]. */
export function angleDiff(a: number, b: number): number {
  return ((((b - a) % 360) + 540) % 360) - 180;
}

/** Interpolation circulaire d'angle (filtre de cap). */
export function lerpAngle(a: number, b: number, t: number): number {
  return (a + angleDiff(a, b) * t + 360) % 360;
}
