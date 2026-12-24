import { distM } from '../nav/geom';
import type { GeoPosition } from './location.port';

const MAX_SPEED_MPS = 70;
/** Au-delà, l'horloge du téléphone a sans doute été corrigée : l'ancienne position ne bloque plus les nouvelles. */
const STALE_MS = 15_000;

/**
 * Écarte les fausses localisations. Quand le GPS faiblit, le téléphone se rabat sur l'antenne-relais ou le Wi-Fi et peut
 * annoncer un point à plusieurs centaines de mètres : une bonne position récente vaut mieux.
 */
export class PositionFilter {
  private last: GeoPosition | null = null;
  private lastSeen = 0;
  private held: GeoPosition | null = null;

  /** `seenAt` : heure de réception, indépendante de l'heure annoncée par la position. */
  accept(p: GeoPosition, seenAt: number): boolean {
    if (!Number.isFinite(p.lat) || !Number.isFinite(p.lon) || Math.abs(p.lat) > 90 || Math.abs(p.lon) > 180)
      return false;
    // « 0, 0 » : récepteur sans mesure.
    if (Math.abs(p.lat) < 1e-6 && Math.abs(p.lon) < 1e-6) return false;
    const prev = this.last;
    if (prev) {
      const recent = seenAt - this.lastSeen < STALE_MS;
      if (p.at < prev.at && recent) return false;
      const age = Math.max(0, p.at - prev.at) / 1000;
      // Incertitude de l'ancienne position, qui grandit avec le déplacement possible depuis.
      const drift = prev.accuracyM + age * Math.max(2, (prev.speedMps ?? 0) * 1.5);
      if (p.accuracyM > 50 && p.accuracyM > drift) return false;
      // À l'arrêt, une mesure nettement moins précise qui englobe la précédente n'apprend rien : elle ferait bouger le départ.
      const still = (p.speedMps ?? 0) < 0.5 && (prev.speedMps ?? 0) < 0.5;
      const gap = distM([prev.lon, prev.lat], [p.lon, p.lat]);
      if (still && age < 10 && p.accuracyM > 15 && p.accuracyM > prev.accuracyM * 1.5 && gap < p.accuracyM)
        return false;
      if (p.at > prev.at && !this.reachable(prev, p)) {
        // Un saut impossible n'est cru que si une seconde position le confirme.
        const confirmed = this.held !== null && p.at > this.held.at && this.reachable(this.held, p);
        this.held = p;
        if (!confirmed) return false;
      }
    }
    this.held = null;
    this.last = p;
    this.lastSeen = seenAt;
    return true;
  }

  private reachable(a: GeoPosition, b: GeoPosition): boolean {
    const gap = distM([a.lon, a.lat], [b.lon, b.lat]) - a.accuracyM - b.accuracyM;
    return (gap * 1000) / Math.max(1, b.at - a.at) <= MAX_SPEED_MPS;
  }
}
