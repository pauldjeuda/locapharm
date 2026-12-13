import type { LngLat } from './route';

const R = 6_371_008.8;
const rad = (d: number): number => (d * Math.PI) / 180;
const deg = (r: number): number => (r * 180) / Math.PI;

export function distM(a: LngLat, b: LngLat): number {
  const dLat = rad(b[1] - a[1]);
  const dLon = rad(b[0] - a[0]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[1])) * Math.cos(rad(b[1])) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Cap initial de a vers b, en degrés [0, 360[ (0 = nord). */
export function bearingDeg(a: LngLat, b: LngLat): number {
  const y = Math.sin(rad(b[0] - a[0])) * Math.cos(rad(b[1]));
  const x =
    Math.cos(rad(a[1])) * Math.sin(rad(b[1])) - Math.sin(rad(a[1])) * Math.cos(rad(b[1])) * Math.cos(rad(b[0] - a[0]));
  return (deg(Math.atan2(y, x)) + 360) % 360;
}

/** Point à `m` mètres de `a` dans la direction `bearing` (approximation locale, exacte à notre échelle). */
export function offsetPoint(a: LngLat, bearing: number, m: number): LngLat {
  const d = m / R;
  const br = rad(bearing);
  const lat1 = rad(a[1]);
  const lon1 = rad(a[0]);
  const lat2 = Math.asin(Math.sin(lat1) * Math.cos(d) + Math.cos(lat1) * Math.sin(d) * Math.cos(br));
  const lon2 =
    lon1 + Math.atan2(Math.sin(br) * Math.sin(d) * Math.cos(lat1), Math.cos(d) - Math.sin(lat1) * Math.sin(lat2));
  return [deg(lon2), deg(lat2)];
}

export interface Projection {
  /** Point projeté sur le segment */
  point: LngLat;
  /** Distance de p au segment, en mètres */
  distM: number;
  /** Position le long du segment, 0..1 */
  t: number;
}

/** Projection d'un point sur un segment, en plan local équirectangulaire (précis à quelques km). */
export function projectOnSegment(p: LngLat, a: LngLat, b: LngLat): Projection {
  const k = Math.cos(rad((a[1] + b[1]) / 2));
  const ax = a[0] * k;
  const bx = b[0] * k;
  const px = p[0] * k;
  const dx = bx - ax;
  const dy = b[1] - a[1];
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (p[1] - a[1]) * dy) / len2));
  const point: LngLat = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  return { point, distM: distM(p, point), t };
}

/** Écart angulaire signé a→b dans ]-180, 180]. */
export function angleDiff(a: number, b: number): number {
  return ((((b - a) % 360) + 540) % 360) - 180;
}

/** Interpolation circulaire d'angle (filtre de cap). */
export function lerpAngle(a: number, b: number, t: number): number {
  return (a + angleDiff(a, b) * t + 360) % 360;
}
