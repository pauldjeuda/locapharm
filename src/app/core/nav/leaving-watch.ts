import { angleDiff, bearingDeg, pointAlong } from './geom';
import type { Route } from './route';

const AWAY_M = 20;
const AWAY_FIXES = 4;
const ALIGNED_DEG = 45;

/** Repère une mauvaise rue en quelques secondes, sans attendre d'être à 40 m du tracé. */
export class LeavingWatch {
  private drift: { d: number; movedM: number }[] = [];

  constructor(private readonly route: Pick<Route, 'coords' | 'cum'>) {}

  reset(): void {
    this.drift = [];
  }

  /** Mauvaise rue : l'écart au tracé grandit presque aussi vite que l'on avance, sans suivre la direction de la rue prévue. */
  check(d: number, movedM: number, accuracyM: number, courseDeg: number | null, along: number): boolean {
    this.drift = [...this.drift, { d, movedM }].slice(-30);
    // À pied sans cap, seule la dérive du GPS peut suffire à s'écarter : on exige plus.
    const k = courseDeg === null ? 1.7 : 1;
    if (d <= Math.max(AWAY_M, accuracyM * 1.2) * k) return false;
    if (courseDeg !== null) {
      const a = Math.min((this.route.cum.at(-1) ?? 0) - 2, along + 8);
      const ahead = bearingDeg(pointAlong(this.route, a), pointAlong(this.route, a + 2));
      if (Math.abs(angleDiff(courseDeg, ahead)) <= ALIGNED_DEG) return false;
    }
    let run = 0;
    for (let i = this.drift.length - 1; i > 0; i--) {
      run += this.drift[i]?.movedM ?? 0;
      if (this.drift.length - i >= AWAY_FIXES - 1 && run >= Math.max(AWAY_M, accuracyM * 2) * k)
        return d - (this.drift[i - 1]?.d ?? d) > run * 0.6;
    }
    return false;
  }
}
