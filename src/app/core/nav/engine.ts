import { angleDiff, bearingDeg, distM, lerpAngle, pointAlong } from './geom';
import { remainingSeconds } from './estimate';
import type { LngLat, Route, TravelMode } from './route';
import { JumpGuard } from './jump-guard';
import { LeavingWatch } from './leaving-watch';
import { FixGate, StartGate } from './gates';
import { ProgressFilter } from './progress-filter';
import { matchRoute } from './route-matcher';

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
  /** Position assez proche du tracé pour y être affichée ; sinon on montre la position brute. */
  onStreet: boolean;
  /** Le trajet est commencé : l'utilisateur a rejoint le tracé (il peut partir d'une cour ou d'un immeuble en retrait) */
  joined: boolean;
  /** La flèche s'oriente comme la rue */
  aligned: boolean;
  /** Position à afficher : sur la rue suivie, sinon position mesurée (ou estimée pendant un rebond du signal). */
  shown: LngLat;
  gpsWeak: boolean;
  headingDeg: number;
  /** Vitesse en m/s ; null si inconnue (récepteur silencieux) */
  speedMps: number | null;
  /** Vitesse utilisable pour devancer la prochaine position ; 0 si elle n'est pas mesurée */
  leadMps: number;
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
  /** Position réelle de la pharmacie : le tracé s'arrête sur la rue la plus proche, parfois à des dizaines de mètres. */
  dest?: LngLat | null;
}

const MAX_ACCURACY_M = 100;
const WRONG_WAY_M = 30;
const PASSED_M = 20;
/** Au-delà, la flèche quitte le tracé et montre la position réelle. */
const SNAP_M = 18;
const WEAK_ACCURACY_M = 50;
const WEAK_SILENCE_MS = 8000;
const COMPASS_SPEED_MPS = 1.5;
/** Dernière position dans la zone d'arrivée puis silence du récepteur (utilisateur arrêté) : arrivée confirmée. */
const ARRIVAL_DWELL_MS = 4000;
/** Reste à parcourir en dessous duquel la proximité directe de la pharmacie suffit, même en roulant. */
const DIRECT_ARRIVAL_REMAINING_M = 200;
/** Sans nouvelle position (tunnel, immeubles), on prolonge à la dernière vitesse, 10 s au plus et jamais au-delà du virage. */
const EXTRAPOLATE_AFTER_MS = 1500;
const EXTRAPOLATE_MAX_MS = 10_000;
/** Sur le tracé et à peu près dans son sens : la flèche suit la rue, plus sûre que le cap instantané du GPS. */
const ALIGNED_DEG = 45;
/** Temps de réponse de la flèche en mouvement. */
const TURN_TAU_S = 0.6;

const THRESHOLDS: Record<'walk' | 'vehicle', readonly number[]> = { walk: [50, 15], vehicle: [400, 150, 30] };

export const thresholdsFor = (mode: TravelMode): readonly number[] => THRESHOLDS[mode === 'foot' ? 'walk' : 'vehicle'];

export class NavigationEngine {
  private seg = 0;
  private next = 0;
  private onStreet = false;
  private aligned = true;
  private along = 0;
  private last: Fix | null = null;
  private lastAt = 0;
  private offCount = 0;
  private offSince: number | null = null;
  private arrivedCount = 0;
  private heading = 0;
  private lastSpeed = 0;
  private readonly gate = new FixGate();
  private readonly start = new StartGate();
  /** Point le plus avancé atteint : repère un trajet pris à contresens. */
  private peak = 0;
  private readonly filter = new ProgressFilter();
  private readonly guard = new JumpGuard();
  private readonly leaving: LeavingWatch;
  /** Longueur géométrique du tracé : seule référence cohérente avec la progression (celle annoncée par le service diffère). */
  private readonly totalM: number;
  private readonly announced = new Set<string>();
  private readonly opts: Required<EngineOptions>;
  private state: NavState;

  constructor(
    readonly route: Route,
    opts: EngineOptions = {},
  ) {
    this.opts = { offRouteMinM: 40, offRouteCount: 3, offRouteMs: 5000, dest: null, ...opts };
    this.leaving = new LeavingWatch(route);
    this.totalM = route.cum[route.cum.length - 1] ?? route.distanceM;
    this.heading = route.coords.length > 1 ? bearingDeg(route.coords[0] as LngLat, route.coords[1] as LngLat) : 0;
    this.state = this.build('navigating', route.coords[0] as LngLat, 0, 0, false, null, true);
  }

  get current(): NavState {
    return this.state;
  }

  /**
   * Position à jour. Rejette précision > 100 m et vitesse implicite > 70 m/s, place la position sur le tracé, puis détecte
   * la sortie de route, le contresens, l'arrivée et la consigne à émettre.
   */
  update(fix: Fix, compassDeg?: number | null): NavState {
    if (this.state.phase === 'arrived') return this.state;
    if (fix.accuracyM > MAX_ACCURACY_M || !this.gate.accept(this.last, fix)) {
      this.state = { ...this.state, gpsWeak: true, announce: null, fixAccepted: false };
      return this.state;
    }
    const prev = this.last;
    this.last = fix;
    this.lastAt = fix.at;

    const p: LngLat = [fix.lon, fix.lat];
    const from: LngLat | null = prev && [prev.lon, prev.lat];
    const dt = prev ? (fix.at - prev.at) / 1000 : 0;
    const shift = from ? distM(from, p) : 0;
    const before = this.lastSpeed;
    const speed = this.filter.speed(prev, fix, shift);
    this.lastSpeed = speed;
    const moving = speed > COMPASS_SPEED_MPS;
    // Direction du déplacement : cap GPS, sinon déduite de deux positions assez éloignées pour être fiable.
    const gps = fix.headingDeg != null && Number.isFinite(fix.headingDeg) ? fix.headingDeg : null;
    const course = !moving ? null : (gps ?? (from && shift > Math.max(5, fix.accuracyM) ? bearingDeg(from, p) : null));

    const expected = Math.min(this.totalM, this.along + speed * dt);
    const steadySpeed = fix.speedMps == null ? before : speed;
    if (
      this.guard.suspect(
        prev,
        fix,
        steadySpeed,
        gps === null ? null : course,
        distM(p, pointAlong(this.route, expected)),
      )
    ) {
      return this.hold(expected, fix.at);
    }

    const movedM = Math.max(shift, speed * dt);
    const m = matchRoute(this.route, p, { along: this.along, movedM, accuracyM: fix.accuracyM, courseDeg: course });
    this.seg = m.index;
    const street = this.routeBearing();
    const forward = course !== null && Math.abs(angleDiff(course, street)) <= ALIGNED_DEG;
    const ahead = this.along + (forward ? speed * dt : 0);
    const along = this.filter.correct(m.along, ahead, fix.accuracyM, dt, prev !== null && m.d <= fix.accuracyM * 2);
    this.along = Math.min(this.totalM, Math.max(0, along));
    this.peak = Math.max(this.peak, this.along);
    const { d } = m;
    const limit = Math.max(this.opts.offRouteMinM, 2 * fix.accuracyM);

    // Flèche : la rue quand on la suit, sinon le cap GPS ; à l'arrêt, la boussole.
    if (moving) {
      const target = d <= limit && (forward || course === null) ? street : (course ?? compassDeg ?? street);
      this.heading = lerpAngle(this.heading, target, prev ? 1 - Math.exp(-dt / TURN_TAU_S) : 1);
    } else if (compassDeg != null && Number.isFinite(compassDeg)) {
      this.heading = lerpAngle(this.heading, compassDeg, 0.35);
    } else this.heading = lerpAngle(this.heading, street, 0.35);

    this.aligned = moving && d <= limit && (forward || course === null);

    const free = this.start.waiting(d, this.along, fix.accuracyM, this.opts.offRouteMinM);

    // Hors tracé : écart > max(40 m, 2 × précision) sur 3 positions et 5 s. Contresens : même règle après 30 m de recul.
    const backwards = moving && this.peak - this.along > WRONG_WAY_M + fix.accuracyM;
    if (!free && (d > limit || backwards)) {
      this.offCount++;
      this.offSince ??= fix.at;
    } else {
      this.offCount = 0;
      this.offSince = null;
    }
    const away =
      !free && (moving || speed > 0.5) ? this.leaving.check(d, speed * dt, fix.accuracyM, course, this.along) : false;
    const off =
      away ||
      (this.offCount >= this.opts.offRouteCount &&
        this.offSince !== null &&
        fix.at - this.offSince >= this.opts.offRouteMs);
    this.onStreet = this.start.joined && !off && d <= Math.max(SNAP_M, Math.min(35, fix.accuracyM * 1.3));

    const remaining = Math.max(0, this.totalM - this.along);
    const arrivalR = fix.accuracyM > WEAK_ACCURACY_M ? 50 : 30;
    const onRoute = remaining <= arrivalR && d <= Math.max(arrivalR, limit);
    // Devant la pharmacie par un autre chemin que le tracé. En véhicule loin de la fin du tracé
    // (feu rouge sur la voie opposée), on ne conclut pas : le bouton « Je suis arrivé » reste proposé.
    const dest = this.opts.dest;
    const direct =
      !!dest &&
      distM(p, dest) <= arrivalR &&
      (remaining <= DIRECT_ARRIVAL_REMAINING_M || off || (this.route.mode === 'foot' && !moving));
    this.arrivedCount = onRoute || direct ? this.arrivedCount + 1 : 0;
    const arrived = this.arrivedCount >= 2;

    const announce = off || arrived ? null : this.announcement(this.along);
    this.state = this.build(
      arrived ? 'arrived' : off ? 'offRoute' : 'navigating',
      pointAlong(this.route, this.along),
      this.along,
      d,
      fix.accuracyM > WEAK_ACCURACY_M,
      announce,
      true,
    );
    return this.state;
  }

  /** La consigne vient d'être dite à cette distance : les annonces toutes proches feraient doublon et la couperaient. */
  said(distM: number): void {
    for (const t of thresholdsFor(this.route.mode))
      if (t >= distM * 0.7) this.announced.add(`${this.nextIndex(this.along)}:${t}`);
  }

  /** Boussole seule (aucune nouvelle position) : tourne la flèche à l'arrêt, sans toucher à l'état du GPS. */
  turn(compassDeg: number | null): NavState {
    if (compassDeg === null || !Number.isFinite(compassDeg) || this.lastSpeed > COMPASS_SPEED_MPS) return this.state;
    this.heading = lerpAngle(this.heading, compassDeg, 0.35);
    this.state = { ...this.state, headingDeg: this.heading, announce: null };
    return this.state;
  }

  /**
   * Silence du récepteur : à appeler périodiquement avec l'heure courante (même horloge que les positions).
   * Un récepteur se tait souvent quand on ne bouge plus : entré dans la zone d'arrivée puis silence = arrivé.
   */
  tick(now: number): NavState {
    if (this.state.phase === 'arrived') return this.state;
    if (this.arrivedCount > 0 && now - this.lastAt >= ARRIVAL_DWELL_MS) {
      this.state = { ...this.state, phase: 'arrived', announce: null };
      return this.state;
    }
    // Position jugée douteuse puis silence, sans rouler : le récepteur se tait parce qu'on est arrêté, elle était donc juste.
    const still = this.lastSpeed < 0.5 || !this.filter.trusted;
    if (this.last && this.guard.ref && still && now - this.lastAt >= ARRIVAL_DWELL_MS) {
      this.guard.clear();
      return this.update({ ...this.last, at: now, speedMps: 0 });
    }
    if (this.last && now - this.lastAt > WEAK_SILENCE_MS && !this.state.gpsWeak) {
      this.state = { ...this.state, gpsWeak: true, speedMps: null, announce: null };
    }
    return this.extrapolate(now - this.lastAt);
  }

  private extrapolate(silenceMs: number): NavState {
    const s = this.state;
    if (!this.last || silenceMs < EXTRAPOLATE_AFTER_MS || s.phase !== 'navigating' || this.offCount > 0) return s;
    // Une vitesse déduite des positions est trop incertaine pour faire avancer sans nouvelle position.
    if (this.lastSpeed < 0.5 || !this.filter.trusted) return s;
    const turn = this.route.steps[this.nextIndex(this.along)]?.startAlongM ?? this.totalM;
    // Un mètre avant : la consigne du virage reste affichée tant qu'il n'est pas confirmé.
    const ahead = (this.lastSpeed * Math.min(silenceMs, EXTRAPOLATE_MAX_MS)) / 1000;
    const along = Math.max(this.along, Math.min(this.along + ahead, turn - 1));
    this.state = {
      ...this.build(s.phase, pointAlong(this.route, along), along, s.offsetM, s.gpsWeak, null, s.fixAccepted),
      speedMps: s.speedMps,
    };
    return this.state;
  }

  /**
   * Position aberrante : on avance à la vitesse mesurée, en signalant le GPS faible, sans conclure ni sortie ni arrivée. Le
   * temps passé compte tout de même : si le saut se confirme, la sortie de route est immédiate.
   */
  private hold(along: number, at: number): NavState {
    this.leaving.reset();
    this.offCount++;
    this.offSince ??= at;
    if (this.onStreet) this.along = along;
    const a = this.along;
    const announce = this.onStreet ? this.announcement(a) : null;
    this.state = this.build('navigating', pointAlong(this.route, a), a, 0, true, announce, true);
    return this.state;
  }

  private routeBearing(): number {
    const c = this.route.coords;
    const i = Math.min(this.seg, c.length - 2);
    return bearingDeg(c[i] as LngLat, c[i + 1] as LngLat);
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

  /** Prochaine manœuvre. Un virage passé ne revient pas pour quelques mètres d'imprécision du GPS. */
  private nextIndex(along: number): number {
    const steps = this.route.steps;
    let next = steps.findIndex((s, i) => i > 0 && s.startAlongM > along + 0.5);
    if (next < 0) next = steps.length - 1;
    const back = (steps[next]?.startAlongM ?? 0) - along;
    if (next < this.next && back < Math.max(PASSED_M, this.last?.accuracyM ?? 0)) return this.next;
    this.next = next;
    return next;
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
    return {
      phase,
      snapped,
      alongM: along,
      remainingM: Math.max(0, this.totalM - along),
      remainingS: remainingSeconds(r, along),
      nextStep: next,
      distToNextM: nextStep ? Math.max(0, nextStep.startAlongM - along) : 0,
      offsetM: offset,
      onStreet: this.onStreet,
      joined: this.start.joined,
      aligned: this.aligned,
      shown: this.onStreet || !this.last ? snapped : (this.guard.ref ?? [this.last.lon, this.last.lat]),
      gpsWeak: weak,
      headingDeg: this.heading,
      speedMps: this.last ? this.lastSpeed : null,
      leadMps: this.filter.trusted && this.onStreet ? this.lastSpeed : 0,
      announce,
      fixAccepted: accepted,
    };
  }
}
