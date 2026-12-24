import type { GeoPosition } from '../location/location.port';
import { distM } from './geom';
import type { LngLat } from './route';

/** Déplacement qui justifie de recalculer l'aperçu, et délai minimal entre deux calculs. */
const REPLAN_M = 20;
const REPLAN_GAP_MS = 8000;

/** Point de départ de l'itinéraire affiché en aperçu. */
export class PlanOrigin {
  private at: LngLat | null = null;
  private when = 0;

  set(from: LngLat | null): void {
    this.at = from;
    this.when = Date.now();
  }

  moved(p: GeoPosition): boolean {
    if (!this.at || p.accuracyM > 100) return false;
    return distM(this.at, [p.lon, p.lat]) >= Math.max(REPLAN_M, p.accuracyM);
  }

  /** Vrai si l'on n'est plus au point de départ du calcul (déplacement, ou première position mauvaise). */
  outdated(p: GeoPosition): boolean {
    return Date.now() - this.when >= REPLAN_GAP_MS && this.moved(p);
  }
}
