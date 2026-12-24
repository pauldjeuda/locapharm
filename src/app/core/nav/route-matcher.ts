import { angleDiff, bearingDeg, projectOnSegment } from './geom';
import type { LngLat, Route } from './route';

export interface Match {
  index: number;
  point: LngLat;
  /** Écart au tracé, en mètres */
  d: number;
  along: number;
}

export interface Motion {
  /** Avancement connu avant cette position */
  along: number;
  /** Distance que l'on a pu parcourir depuis */
  movedM: number;
  accuracyM: number;
  /** Direction du déplacement ; null à l'arrêt ou inconnue */
  courseDeg: number | null;
}

/** Marge avant de juger une avance impossible, en plus de l'imprécision du GPS. */
const SLACK_M = 25;
const JUMP_WEIGHT = 0.25;
/** Plafond : au-delà, c'est l'avancement connu qui est faux, et la position a raison. */
const JUMP_MAX_M = 60;
const OPPOSITE_M = 15;

/**
 * Place une position sur le tracé. Le plus proche ne suffit pas : un itinéraire peut repasser au même endroit (aller-retour,
 * boucle, chaussées parallèles). On écarte donc les portions que l'on n'a pas pu atteindre depuis la dernière position et
 * celles qui se parcourent en sens inverse.
 */
export function matchRoute({ coords, cum }: Pick<Route, 'coords' | 'cum'>, p: LngLat, m: Motion): Match {
  let best: Match = { index: 0, point: coords[0] as LngLat, d: Infinity, along: 0 };
  let bestCost = Infinity;
  const reach = m.movedM * 1.3 + m.accuracyM + SLACK_M;
  for (let i = 0; i < coords.length - 1; i++) {
    const a = coords[i] as LngLat;
    const b = coords[i + 1] as LngLat;
    const pr = projectOnSegment(p, a, b);
    if (pr.distM >= bestCost) continue;
    const from = cum[i] as number;
    const along = from + ((cum[i + 1] as number) - from) * pr.t;
    const jump = Math.max(0, Math.abs(along - m.along) - reach);
    let cost = pr.distM + Math.min(JUMP_MAX_M, jump * JUMP_WEIGHT);
    if (m.courseDeg !== null && Math.abs(angleDiff(m.courseDeg, bearingDeg(a, b))) > 120) cost += OPPOSITE_M;
    if (cost < bestCost) {
      bestCost = cost;
      best = { index: i, point: pr.point, d: pr.distM, along };
    }
  }
  return best;
}
