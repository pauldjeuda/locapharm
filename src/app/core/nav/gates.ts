import type { Fix } from './engine';
import { distM } from './geom';

const MAX_SPEED_MPS = 70;
const JOIN_M = 10;
const SNAP_M = 18;

function reachable(a: Fix, b: Fix): boolean {
  const gap = distM([a.lon, a.lat], [b.lon, b.lat]) - a.accuracyM - b.accuracyM;
  return gap / ((b.at - a.at) / 1000) <= MAX_SPEED_MPS;
}

/** Écarte les positions impossibles à atteindre depuis la précédente. */
export class FixGate {
  private rejected: Fix | null = null;

  accept(last: Fix | null, fix: Fix): boolean {
    if (last) {
      if (fix.at <= last.at) return false;
      // Deux positions d'accord entre elles contre la précédente : c'est la précédente qui était fausse.
      const confirmed = this.rejected !== null && fix.at > this.rejected.at && reachable(this.rejected, fix);
      if (!reachable(last, fix) && !confirmed) {
        this.rejected = fix;
        return false;
      }
    }
    this.rejected = null;
    return true;
  }
}

/**
 * Départ : on est rarement au milieu de la rue. Tant que le tracé n'est pas rejoint, on montre la position réelle, sans
 * conclure « hors itinéraire », sauf si l'on s'éloigne franchement.
 */
export class StartGate {
  joined = false;
  private gap = Infinity;

  waiting(d: number, along: number, accuracyM: number, offRouteM: number): boolean {
    this.gap = Math.min(this.gap, d);
    const near = Math.max(JOIN_M, Math.min(SNAP_M, accuracyM * 0.8));
    if (d <= near || (along > SNAP_M && d <= SNAP_M)) this.joined = true;
    return !this.joined && d < this.gap + offRouteM;
  }
}
