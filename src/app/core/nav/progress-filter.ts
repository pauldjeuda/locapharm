import { distM } from './geom';
import type { Fix } from './engine';

const STILL_MPS = 0.3;

/**
 * Vitesse et avancement filtrés. Le récepteur mesure la vitesse bien mieux que la position (effet Doppler) : elle prédit
 * l'avancement, et la position le corrige selon sa précision annoncée. Si les deux se contredisent, la position fait foi.
 */
export class ProgressFilter {
  /** Variance de l'avancement (m²) */
  private variance = Infinity;
  /** Première position reçue avec une vitesse nulle */
  private still: Fix | null = null;
  /** Vitesse mesurée par le récepteur, et non déduite de deux positions imprécises */
  trusted = false;

  /** Vitesse en m/s : celle du récepteur, sinon déduite du déplacement. */
  speed(prev: Fix | null, fix: Fix, shiftM: number): number {
    const v = fix.speedMps;
    if (v == null || v >= STILL_MPS) this.still = null;
    else this.still ??= fix;
    // Certains téléphones annoncent 0 faute de mesure : s'ils se sont nettement déplacés depuis, ce 0 ne vaut rien.
    const s = this.still;
    this.trusted =
      v != null && !(s && distM([s.lon, s.lat], [fix.lon, fix.lat]) > Math.max(15, s.accuracyM + fix.accuracyM));
    if (this.trusted) return v as number;
    return prev && fix.at > prev.at ? (shiftM * 1000) / (fix.at - prev.at) : 0;
  }

  /** Avancement corrigé ; `usable` : faux si la position est trop loin du tracé pour être mêlée à la prédiction. */
  correct(measured: number, predicted: number, accuracyM: number, dt: number, usable: boolean): number {
    const r = Math.max(2, accuracyM * 0.7) ** 2;
    // À l'arrêt, la position dérive sans que l'on bouge : on ne la suit presque plus.
    const variance = this.variance + (this.still ? 0.02 : 0.5 + dt) ** 2;
    const gap = measured - predicted;
    if (!usable || !this.trusted || gap * gap > 9 * (variance + r)) {
      this.variance = r;
      return measured;
    }
    const k = variance / (variance + r);
    this.variance = variance * (1 - k);
    return predicted + k * gap;
  }
}
