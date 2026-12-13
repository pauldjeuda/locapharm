/** Fonctions pures du panneau à crans (PLAN § 9.3). Sans Angular : testables sans DOM. */

/** Résistance élastique au-delà des bornes : le doigt continue de bouger, mais de moins en moins. */
export function rubberBand(y: number, min: number, max: number, dim = 120): number {
  if (y < min) return min - resist(min - y, dim);
  if (y > max) return max + resist(y - max, dim);
  return y;
}
const resist = (over: number, dim: number): number => (1 - 1 / ((over * 0.55) / dim + 1)) * dim;

export interface Sample {
  y: number;
  t: number;
}

/** Vitesse (px/ms) estimée sur les derniers échantillons. */
export function velocity(samples: readonly Sample[]): number {
  if (samples.length < 2) return 0;
  const a = samples[0] as Sample;
  const b = samples[samples.length - 1] as Sample;
  const dt = b.t - a.t;
  return dt > 0 ? (b.y - a.y) / dt : 0;
}

/** Cran le plus proche de la position projetée. */
export function nearest(snaps: readonly number[], y: number): number {
  return snaps.reduce((best, s) => (Math.abs(s - y) < Math.abs(best - y) ? s : best), snaps[0] ?? 0);
}

export type Detent = 'peek' | 'half' | 'full';

/** Positions (translateY depuis le haut du panneau) des trois crans pour un conteneur de hauteur `H`. */
export function detentPositions(containerH: number, peekPx = 300): Record<Detent, number> {
  // Le panneau fait toute la hauteur : au cran « plein », il remplit l'écran (maquette).
  const panelH = containerH;
  return { full: 0, half: Math.max(0, panelH - Math.round(containerH * 0.5)), peek: Math.max(0, panelH - peekPx) };
}

export function detentAt(pos: Record<Detent, number>, y: number): Detent {
  const entries = Object.entries(pos) as [Detent, number][];
  return entries.reduce((best, e) => (Math.abs(e[1] - y) < Math.abs(best[1] - y) ? e : best))[0];
}

/** Cran voisin pour les boutons « agrandir / réduire » (alternative accessible au geste). */
export function stepDetent(d: Detent, dir: 'up' | 'down'): Detent {
  const order: Detent[] = ['peek', 'half', 'full'];
  const i = order.indexOf(d) + (dir === 'up' ? 1 : -1);
  return order[Math.min(2, Math.max(0, i))] as Detent;
}
