import type { Route, TravelMode } from './route';

/**
 * far : préparer ; mid : se placer ; now : agir ; cruise : longue portion sans rien à faire, dit une fois après un virage
 * pour confirmer que l'on est sur le bon chemin.
 */
export type Tier = 'far' | 'mid' | 'now' | 'cruise';

export interface Announcement {
  stepIndex: number;
  tier: Tier;
  /** Distance jusqu'à la manœuvre, en mètres */
  atM: number;
}

const clamp = (v: number, min: number, max: number): number => Math.min(max, Math.max(min, v));

/** Temps laissé entre deux phrases pour la même manœuvre : en dessous, la seconde couperait la première. */
const SPEAK_S = 5;
/** Confirmation dite une fois le virage bien passé. */
const CRUISE_AFTER_M = 15;

/**
 * Distances d'annonce. En véhicule, elles suivent la vitesse : à 30 m du virage, il reste 7 s à 15 km/h mais 2 s à 50 km/h,
 * soit moins que la durée de la phrase. À pied, elles sont fixes.
 */
export function tiersFor(mode: TravelMode, speedMps: number): { far: number; mid: number; now: number } {
  if (mode === 'foot') return { far: 0, mid: 50, now: 15 };
  return { far: clamp(speedMps * 30, 300, 900), mid: clamp(speedMps * 14, 120, 350), now: clamp(speedMps * 5, 30, 80) };
}

/** Décide quand parler. Chaque phrase n'est dite qu'une fois, et jamais en rafale. */
export class Announcer {
  private readonly done = new Set<string>();

  constructor(private readonly route: Route) {}

  /** La consigne de cette manœuvre vient d'être dite à cette distance : les annonces toutes proches feraient doublon. */
  said(next: number, distM: number, speedMps: number): void {
    const d = tiersFor(this.route.mode, speedMps);
    for (const t of ['far', 'mid', 'now'] as const) if (d[t] >= distM * 0.7) this.done.add(`${next}:${t}`);
    this.done.add(`${next}:cruise`);
  }

  check(next: number, along: number, speedMps: number): Announcement | null {
    const step = this.route.steps[next];
    if (!step) return null;
    const dist = step.startAlongM - along;
    const d = tiersFor(this.route.mode, speedMps);
    const v = Math.max(1, speedMps);
    if (dist > Math.max(d.far, d.mid)) return this.cruise(next, along, dist, d.far + v * 8);
    const tier: Tier = dist <= d.now ? 'now' : dist <= d.mid ? 'mid' : 'far';
    // La phrase suivante arrive dans un instant : l'attendre, elle est plus utile.
    if (tier === 'mid' && (dist - d.now) / v < SPEAK_S) return null;
    if (tier === 'far' && (dist - d.mid) / v < SPEAK_S) return null;
    // Laisser finir le virage en cours avant de parler du suivant.
    const passed = along - (this.route.steps[next - 1]?.startAlongM ?? 0);
    if (tier !== 'now' && next > 1 && passed < v * 1.5) return null;
    if (this.done.has(`${next}:${tier}`)) return null;
    // Une annonce proche rend les plus lointaines inutiles, même si la vitesse change ensuite.
    this.done.add(`${next}:far`);
    if (tier !== 'far') this.done.add(`${next}:mid`);
    if (tier === 'now') this.done.add(`${next}:now`);
    return { stepIndex: next, tier, atM: dist };
  }

  private cruise(next: number, along: number, dist: number, farM: number): Announcement | null {
    const min = this.route.mode === 'foot' ? 250 : 600;
    const passed = along - (this.route.steps[next - 1]?.startAlongM ?? 0);
    if (next < 2 || dist < Math.max(min, farM) || passed < CRUISE_AFTER_M || passed > 150) return null;
    if (this.done.has(`${next}:cruise`)) return null;
    this.done.add(`${next}:cruise`);
    return { stepIndex: next, tier: 'cruise', atM: dist };
  }
}
