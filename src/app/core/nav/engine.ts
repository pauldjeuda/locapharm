import { bearingDeg, distM, lerpAngle, projectOnSegment } from './geom';
import { remainingSeconds } from './estimate';
import type { LngLat, Route, TravelMode } from './route';

/**
 * Moteur de navigation : fonctions et classe pures, déterministes (aucun Angular, aucune horloge système).
 * Voir docs/PLAN.md § 10.2.
 */

export interface Fix {
  lat: number;
  lon: number;
  accuracyM: number;
  /** Instant de la mesure, en millisecondes */
  at: number;
  headingDeg?: number | null;
  speedMps?: number | null;
}

export type NavPhase = 'navigating' | 'offRoute' | 'arrived';

export interface Announcement {
  stepIndex: number;
  /** Seuil franchi, en mètres */
  atM: number;
}

export interface NavState {
  phase: NavPhase;
  /** Position accrochée sur le tracé */
  snapped: LngLat;
  alongM: number;
  remainingM: number;
  remainingS: number;
  /** Index de la manœuvre à venir */
  nextStep: number;
  distToNextM: number;
  /** Écart au tracé en mètres */
  offsetM: number;
  gpsWeak: boolean;
  headingDeg: number;
  /** Consigne vocale à émettre maintenant, une seule fois */
  announce: Announcement | null;
  /** Dernière position acceptée */
  fixAccepted: boolean;
}

export interface EngineOptions {
  /** Écart minimal avant « hors tracé » (m) */
  offRouteMinM?: number;
  /** Nombre de positions consécutives hors tracé requis */
  offRouteCount?: number;
  /** Durée hors tracé requise (ms) */
  offRouteMs?: number;
}

const MAX_ACCURACY_M = 100;
const MAX_SPEED_MPS = 70;
const MAX_BACKTRACK_M = 30;
const WEAK_ACCURACY_M = 50;
const WEAK_SILENCE_MS = 8000;
const COMPASS_SPEED_MPS = 1.5;
const WINDOW_BEHIND = 3;
const WINDOW_AHEAD = 60;

const THRESHOLDS: Record<'walk' | 'vehicle', readonly number[]> = { walk: [50, 15], vehicle: [400, 150, 30] };

export const thresholdsFor = (mode: TravelMode): readonly number[] => THRESHOLDS[mode === 'foot' ? 'walk' : 'vehicle'];

export class NavigationEngine {
  private seg = 0;
  private along = 0;
  private last: Fix | null = null;
  private lastAt = 0;
  private offCount = 0;
  private offSince: number | null = null;
  private arrivedCount = 0;
  private heading = 0;
  private readonly announced = new Set<string>();
  private readonly opts: Required<EngineOptions>;
  private state: NavState;

  constructor(
    readonly route: Route,
    opts: EngineOptions = {},
  ) {
    this.opts = { offRouteMinM: 40, offRouteCount: 3, offRouteMs: 5000, ...opts };
    this.heading = route.coords.length > 1 ? bearingDeg(route.coords[0] as LngLat, route.coords[1] as LngLat) : 0;
    this.state = this.build('navigating', route.coords[0] as LngLat, 0, 0, false, null, true);
  }

  get current(): NavState {
    return this.state;
  }

  /**
   * Position à jour. Rejette précision > 100 m et vitesse implicite > 70 m/s ; accroche sur le tracé sans reculer de plus de 30 m ;
   * détecte la sortie de route, l'arrivée, la consigne à émettre.
   */
  update(fix: Fix, compassDeg?: number | null): NavState {
    if (this.state.phase === 'arrived') return this.state;
    if (fix.accuracyM > MAX_ACCURACY_M || !this.plausible(fix)) {
      this.state = { ...this.state, gpsWeak: true, announce: null, fixAccepted: false };
      return this.state;
    }
    const prev = this.last;
    this.last = fix;
    this.lastAt = fix.at;

    const p: LngLat = [fix.lon, fix.lat];
    const { index, point, d, along } = this.snap(p);
    // Pas de recul de plus de 30 m : on garde le point le plus avancé moins la tolérance.
    const alongSafe = Math.max(along, this.along - MAX_BACKTRACK_M);
    if (along >= this.along - MAX_BACKTRACK_M) {
      this.seg = index;
      this.along = along;
    }

    // Cap : GPS au-delà de 1,5 m/s, sinon boussole (filtre circulaire), sinon direction du tracé.
    const speed = fix.speedMps ?? this.impliedSpeed(prev, fix);
    const target =
      speed > COMPASS_SPEED_MPS && fix.headingDeg != null && Number.isFinite(fix.headingDeg)
        ? fix.headingDeg
        : compassDeg != null && Number.isFinite(compassDeg)
          ? compassDeg
          : this.routeBearing();
    this.heading = lerpAngle(this.heading, target, 0.35);

    // Hors tracé : écart > max(40 m, 2 × précision) sur 3 positions et 5 s.
    const limit = Math.max(this.opts.offRouteMinM, 2 * fix.accuracyM);
    if (d > limit) {
      this.offCount++;
      this.offSince ??= fix.at;
    } else {
      this.offCount = 0;
      this.offSince = null;
    }
    const off =
      this.offCount >= this.opts.offRouteCount &&
      this.offSince !== null &&
      fix.at - this.offSince >= this.opts.offRouteMs;

    const remaining = Math.max(0, this.route.distanceM - Math.min(this.route.distanceM, alongSafe));
    const arrivalR = fix.accuracyM > WEAK_ACCURACY_M ? 50 : 30;
    this.arrivedCount = remaining <= arrivalR && d <= Math.max(arrivalR, limit) ? this.arrivedCount + 1 : 0;
    const arrived = this.arrivedCount >= 2;

    const announce = off || arrived ? null : this.announcement(alongSafe);
    this.state = this.build(
      arrived ? 'arrived' : off ? 'offRoute' : 'navigating',
      point,
      alongSafe,
      d,
      fix.accuracyM > WEAK_ACCURACY_M,
      announce,
      true,
    );
    return this.state;
  }

  /** Silence du récepteur : à appeler périodiquement avec l'heure courante. Extrapolation limitée à 10 s côté appelant. */
  tick(now: number): NavState {
    if (this.last && now - this.lastAt > WEAK_SILENCE_MS && !this.state.gpsWeak) {
      this.state = { ...this.state, gpsWeak: true, announce: null };
    }
    return this.state;
  }

  private plausible(fix: Fix): boolean {
    if (!this.last) return true;
    const dt = (fix.at - this.last.at) / 1000;
    if (dt <= 0) return false;
    return distM([this.last.lon, this.last.lat], [fix.lon, fix.lat]) / dt <= MAX_SPEED_MPS;
  }

  private impliedSpeed(prev: Fix | null, fix: Fix): number {
    if (!prev) return 0;
    const dt = (fix.at - prev.at) / 1000;
    return dt > 0 ? distM([prev.lon, prev.lat], [fix.lon, fix.lat]) / dt : 0;
  }

  private routeBearing(): number {
    const c = this.route.coords;
    const i = Math.min(this.seg, c.length - 2);
    return bearingDeg(c[i] as LngLat, c[i + 1] as LngLat);
  }

  /** Meilleur segment dans une fenêtre autour du segment courant ; recherche complète si le tracé est perdu. */
  private snap(p: LngLat): { index: number; point: LngLat; d: number; along: number } {
    const c = this.route.coords;
    const last = c.length - 2;
    const scan = (from: number, to: number): { index: number; point: LngLat; d: number; along: number } => {
      let best = { index: from, point: c[from] as LngLat, d: Infinity, along: this.route.cum[from] as number };
      for (let i = from; i <= to; i++) {
        const pr = projectOnSegment(p, c[i] as LngLat, c[i + 1] as LngLat);
        if (pr.distM < best.d) {
          const segLen = (this.route.cum[i + 1] as number) - (this.route.cum[i] as number);
          best = { index: i, point: pr.point, d: pr.distM, along: (this.route.cum[i] as number) + segLen * pr.t };
        }
      }
      return best;
    };
    const windowed = scan(Math.max(0, this.seg - WINDOW_BEHIND), Math.min(last, this.seg + WINDOW_AHEAD));
    return windowed.d > 150 ? scan(0, last) : windowed;
  }

  private announcement(along: number): Announcement | null {
    const steps = this.route.steps;
    const next = this.nextIndex(along);
    const step = steps[next];
    if (!step) return null;
    const dist = step.startAlongM - along;
    // Le seuil le plus proche franchi, une seule fois ; un seuil plus court annule les plus longs.
    const th = thresholdsFor(this.route.mode);
    let hit: number | null = null;
    for (const t of th) if (dist <= t) hit = t;
    if (hit === null) return null;
    const key = `${next}:${hit}`;
    if (this.announced.has(key)) return null;
    for (const t of th) if (t >= hit) this.announced.add(`${next}:${t}`);
    return { stepIndex: next, atM: hit };
  }

  private nextIndex(along: number): number {
    const steps = this.route.steps;
    for (let i = 1; i < steps.length; i++)
      if ((steps[i] as { startAlongM: number }).startAlongM > along + 0.5) return i;
    return steps.length - 1;
  }

  private build(
    phase: NavPhase,
    snapped: LngLat,
    along: number,
    offset: number,
    weak: boolean,
    announce: Announcement | null,
    accepted: boolean,
  ): NavState {
    const r = this.route;
    const next = this.nextIndex(along);
    const nextStep = r.steps[next];
    const remainingM = Math.max(0, r.distanceM - Math.min(r.distanceM, along));
    return {
      phase,
      snapped,
      alongM: along,
      remainingM,
      remainingS: remainingSeconds(r, along),
      nextStep: next,
      distToNextM: nextStep ? Math.max(0, nextStep.startAlongM - along) : 0,
      offsetM: offset,
      gpsWeak: weak,
      headingDeg: this.heading,
      announce,
      fixAccepted: accepted,
    };
  }
}
