import type { Fix } from './engine';
import { distM, offsetPoint } from './geom';
import type { LngLat } from './route';

/** Nombre de positions régulières avant de pouvoir juger qu'une nouvelle est aberrante. */
const STEADY = 3;
const HOLD_MS = 15_000;
const MAX_GAP_S = 4;

/**
 * Rebonds du signal entre les immeubles : la position saute de 20 à 60 m puis revient, alors que la vitesse et le cap (mesurés
 * autrement) ne changent pas. Une vraie erreur de rue, elle, s'éloigne progressivement. On ignore donc un saut que la
 * vitesse n'explique pas, 15 s au plus : s'il persiste, c'est que la position précédente était fausse.
 */
export class JumpGuard {
  private steady = 0;
  private slack = 0;
  private since: number | null = null;
  /** Position estimée d'après la vitesse et le cap depuis le saut */
  ref: LngLat | null = null;

  /** `gapM` : écart à la position attendue sur le tracé. Vrai si la position ne doit pas être suivie. */
  suspect(prev: Fix | null, fix: Fix, speedMps: number, courseDeg: number | null, gapM: number): boolean {
    const dt = prev ? (fix.at - prev.at) / 1000 : Infinity;
    if (!prev || dt > MAX_GAP_S) return this.release(0);
    const b: LngLat = [fix.lon, fix.lat];
    const run = speedMps * dt;
    if (this.since !== null && this.ref) {
      if (courseDeg !== null) this.ref = offsetPoint(this.ref, courseDeg, run);
      // Sans cap (à pied), l'estimation reste sur place : la tolérance grandit avec la distance parcourue.
      else this.slack += run;
      const near = Math.max(15, fix.accuracyM);
      if (gapM <= near || distM(this.ref, b) <= near + this.slack) return this.release(STEADY);
      return fix.at - this.since < HOLD_MS || this.release(0);
    }
    const a: LngLat = [prev.lon, prev.lat];
    const odd = courseDeg === null ? Math.max(0, distM(a, b) - run) : distM(offsetPoint(a, courseDeg, run), b);
    if (odd <= Math.max(12, prev.accuracyM)) {
      this.steady++;
      return false;
    }
    if (this.steady < STEADY) return this.release(0);
    this.since = fix.at;
    this.slack = 0;
    this.ref = courseDeg === null ? a : offsetPoint(a, courseDeg, run);
    return true;
  }

  clear(): void {
    this.release(0);
  }

  private release(steady: number): false {
    this.steady = steady;
    this.since = null;
    this.ref = null;
    return false;
  }
}
