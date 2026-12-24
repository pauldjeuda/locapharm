import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import { AppError } from '../errors/app-error';
import { LocationService } from '../location/location.service';
import type { Pharmacy } from '../models/types';
import { LogService } from '../system/log.service';
import { NowService } from '../system/now.service';
import { NotificationsService } from '../notify/notifications.service';
import { SettingsService } from '../system/settings.service';
import { CompassService } from './compass.service';
import { NavigationEngine, type NavState } from './engine';
import { PlanOrigin } from './plan-origin';
import { spokenInstruction } from './instructions';
import { bearingDeg, distM } from './geom';
import { straightLine, type LngLat, type Route, type TravelMode } from './route';
import { RoutingService, type Plan } from './routing.service';
import { ScreenWake } from './screen-wake';
import { VoiceService } from './voice.service';

export type NavPhase = 'idle' | 'planning' | 'preview' | 'navigating' | 'arrived';
const CONSENT_KEY = 'lp.routeConsent';
const MIN_REROUTE_GAP_MS = 10_000;
const MAX_REROUTE_FAILURES = 3;
/** Au cap (réseau perdu) : nouvel essai plus espacé, le guidage par les rues reprend dès que le réseau revient. */
const HEADING_RETRY_MS = 30_000;
/** À cette distance de la pharmacie, l'utilisateur peut confirmer lui-même son arrivée. */
const NEAR_M = 150;

/**
 * Orchestration : itinéraire depuis la position réelle jusqu'à la pharmacie choisie, puis guidage en temps réel.
 * La position vient du suivi continu (watchPosition) ; chaque nouvelle position alimente le moteur pur.
 * Application non visible : le suivi s'arrête, sauf si l'utilisateur a demandé la notification d'arrivée (D-026).
 */
@Injectable({ providedIn: 'root' })
export class NavigationService {
  private readonly loc = inject(LocationService);
  private readonly routing = inject(RoutingService);
  private readonly voice = inject(VoiceService);
  private readonly notify = inject(NotificationsService);
  private readonly compass = inject(CompassService);
  private readonly settings = inject(SettingsService);
  private readonly now = inject(NowService);
  private readonly log = inject(LogService);
  private readonly t = inject(TranslocoService);

  readonly phase = signal<NavPhase>('idle');
  readonly dest = signal<Pharmacy | null>(null);
  readonly mode = signal<TravelMode>('foot');
  readonly plan = signal<Plan>({ foot: null, moto: null, car: null });
  readonly alt = signal(0);
  readonly errorKey = signal<string | null>(null);
  /** Aucun itinéraire calculé : ligne droite indicative */
  readonly straight = signal(false);
  readonly rerouting = signal(false);
  /** Guidage au cap (3 échecs de recalcul) : flèche et distance, sans rues */
  readonly headingOnly = signal(false);
  readonly state = signal<NavState | null>(null);
  readonly activeRoute = signal<Route | null>(null);

  readonly routes = computed(() => this.plan()[this.mode()] ?? []);
  readonly route = computed(() => this.activeRoute() ?? this.routes()[this.alt()] ?? null);
  readonly startPoint = computed<LngLat | null>(() => {
    const p = this.loc.position();
    return p ? [p.lon, p.lat] : null;
  });
  /** Distance directe à la pharmacie et cap à suivre, depuis la position réelle. */
  readonly direct = computed<{ distanceM: number; bearingDeg: number } | null>(() => {
    const p = this.startPoint();
    const d = this.dest();
    return p && d ? { distanceM: distM(p, [d.lon, d.lat]), bearingDeg: bearingDeg(p, [d.lon, d.lat]) } : null;
  });
  /** Assez près pour confirmer l'arrivée à la main (GPS imprécis, entrée en retrait). */
  readonly near = computed(() => {
    const d = this.direct();
    const acc = this.loc.position()?.accuracyM ?? 0;
    return !!d && d.distanceM <= Math.max(NEAR_M, Math.min(acc, 2000));
  });
  readonly consented = signal(localStorage.getItem(CONSENT_KEY) === '1');

  private engine: NavigationEngine | undefined;
  private readonly origin = new PlanOrigin();
  private lastReroute = 0;
  private failures = 0;
  private readonly wake = new ScreenWake();
  private tickTimer: ReturnType<typeof setInterval> | undefined;
  private tracking = false;
  private spoken = false;
  private lastFed: unknown = null;
  /** Horloge des positions (GPS) au moment de leur réception : celle du téléphone peut être décalée. */
  private fixAt = 0;
  private receivedAt = 0;

  constructor() {
    effect(() => {
      const p = this.loc.position();
      const c = this.compass.heading();
      if (p && this.phase() === 'navigating') untracked(() => this.onPosition(p, c));
    });
    // Aperçu : si l'on a bougé, ou si la première position était mauvaise, l'itinéraire affiché part du mauvais endroit.
    effect(() => {
      const p = this.loc.position();
      if (p && this.phase() === 'preview' && this.origin.outdated(p)) untracked(() => void this.calculate(true));
    });
  }

  consent(): void {
    localStorage.setItem(CONSENT_KEY, '1');
    this.consented.set(true);
  }

  /** Ouvre l'aperçu pour une pharmacie : démarre le suivi et attend la position (8 s au plus). */
  async open(p: Pharmacy): Promise<void> {
    const ph = this.phase();
    if (this.dest()?.lpId !== p.lpId || ph === 'idle' || ph === 'arrived' || ph === 'navigating') {
      this.reset();
      this.dest.set(p);
    }
    await this.beginTracking();
    this.errorKey.set(null);
    if (!this.loc.position()) {
      this.phase.set('planning');
      await this.loc.locate();
      for (let i = 0; i < 16 && !this.loc.position(); i++) await new Promise((r) => setTimeout(r, 500));
    }
    // Position grossière (antenne-relais) : laisser 4 s au GPS, sinon l'itinéraire partirait du mauvais quartier.
    for (let i = 0; i < 8 && (this.loc.imprecision() ?? 0) > 0; i++) await new Promise((r) => setTimeout(r, 500));
    // L'écran a pu être quitté, ou une autre pharmacie choisie, pendant l'attente.
    if (this.dest()?.lpId !== p.lpId) return;
    if (!this.loc.position()) {
      this.phase.set('preview');
      this.errorKey.set('nav.noPosition');
      return;
    }
    if (this.consented()) await this.calculate();
    else this.phase.set('preview');
  }

  /** `refresh` : mise à jour discrète de l'aperçu, sans changer le mode choisi. */
  async calculate(refresh = false): Promise<void> {
    const from = this.startPoint();
    const d = this.dest();
    if (!from || !d) {
      this.errorKey.set('nav.noPosition');
      return;
    }
    const to: LngLat = [d.lon, d.lat];
    this.origin.set(from);
    if (!refresh) this.phase.set('planning');
    if (!refresh) {
      this.errorKey.set(null);
      this.straight.set(false);
    }
    try {
      const plan = await this.routing.plan(from, to);
      if (this.phase() !== 'planning' && this.phase() !== 'preview') return;
      this.plan.set(plan);
      this.straight.set(false);
      this.errorKey.set(null);
      this.alt.set(0);
      if (refresh && plan[this.mode()]) return;
      const short = straightLine(from, to, 'foot').distanceM < 1200;
      this.mode.set(short && plan.foot ? 'foot' : plan.car ? 'car' : 'foot');
    } catch (e) {
      if (e instanceof AppError && e.code === 'CANCELLED') return;
      if (refresh) return;
      this.log.warn(`itinéraire : ${e instanceof Error ? e.message : 'inconnu'}`);
      this.plan.set({
        foot: [straightLine(from, to, 'foot')],
        moto: [straightLine(from, to, 'moto')],
        car: [straightLine(from, to, 'car')],
      });
      this.straight.set(true);
      this.errorKey.set('nav.routeFailed');
    }
    this.phase.set('preview');
  }

  setMode(m: TravelMode): void {
    if (this.plan()[m]) {
      this.mode.set(m);
      this.alt.set(0);
    }
  }

  start(): void {
    const r = this.route();
    if (!r || this.straight()) return;
    this.activeRoute.set(r);
    this.engine = this.newEngine(r);
    this.lastFed = null;
    this.failures = 0;
    this.lastReroute = 0;
    this.headingOnly.set(false);
    this.rerouting.set(false);
    this.state.set(this.engine.current);
    this.phase.set('navigating');
    this.compass.start();
    this.loc.notice = this.notify.trackingNotice(this.dest()?.name ?? '');
    void this.loc.setGuidance(true);
    void this.wake.hold();
    clearInterval(this.tickTimer);
    this.tickTimer = setInterval(() => {
      if (!this.engine || !this.fixAt) return;
      const s = this.engine.tick(this.fixAt + (this.now.now() - this.receivedAt));
      this.state.set(s);
      if (s.phase === 'arrived') this.arrive();
    }, 1000);
    this.spoken = false;
    const p = this.loc.position();
    if (p) this.onPosition(p, this.compass.heading());
    // Première consigne dès le départ, sauf si l'approche d'un virage vient déjà d'être annoncée.
    if (!this.spoken && this.phase() === 'navigating') this.repeat();
  }

  /** Redit la consigne en cours (appui sur le bandeau, voix réactivée). */
  repeat(): void {
    const s = this.state();
    const r = this.route();
    if (!s || !r || this.headingOnly()) return;
    this.speakStep(r, s.nextStep, s.distToNextM);
  }

  finish(): void {
    this.endGuidance();
    this.reset();
    this.stopTrackingIfNeeded();
  }

  /** Arrivée : détectée par le moteur, ou confirmée par l'utilisateur. */
  arrive(): void {
    if (this.phase() !== 'navigating') return;
    this.routing.cancel();
    this.endGuidance(false); // coupe la consigne en cours, avant d'annoncer l'arrivée
    this.voice.speak(this.t.translate('nav.m.arrive'));
    void this.notify.arrived(this.dest()?.name ?? '');
    this.phase.set('arrived');
  }

  /** À la sortie des écrans d'itinéraire sans guidage en cours. */
  leave(): void {
    if (this.phase() === 'navigating' || this.phase() === 'arrived') return;
    this.reset();
    this.stopTrackingIfNeeded();
  }

  private onPosition(p: NonNullable<ReturnType<LocationService['position']>>, compass: number | null): void {
    const e = this.engine;
    if (!e) return;
    if (p === this.lastFed) {
      // Seule la boussole a bougé : redonner la même position au moteur la ferait passer pour un GPS défaillant.
      this.state.set(e.turn(compass));
      return;
    }
    this.lastFed = p;
    this.fixAt = p.at;
    this.receivedAt = this.now.now();
    const s = e.update(p, compass);
    this.state.set(s);
    if (s.announce && !this.headingOnly()) this.speakStep(e.route, s.announce.stepIndex, s.distToNextM);
    if (s.phase === 'arrived') {
      this.arrive();
      return;
    }
    if (s.phase === 'offRoute') void this.maybeReroute(p);
  }

  private async maybeReroute(p: { lat: number; lon: number }): Promise<void> {
    const d = this.dest();
    const t = Date.now();
    if (!d || this.rerouting() || t - this.lastReroute < (this.headingOnly() ? HEADING_RETRY_MS : MIN_REROUTE_GAP_MS))
      return;
    this.lastReroute = t;
    this.rerouting.set(true);
    if (this.failures === 0) this.voice.speak(this.t.translate('nav.reroutingVoice'));
    try {
      const r = await this.routing.reroute([p.lon, p.lat], [d.lon, d.lat], this.mode());
      if (this.phase() !== 'navigating') return;
      this.activeRoute.set(r);
      this.engine = this.newEngine(r);
      this.headingOnly.set(false);
      this.failures = 0;
      this.state.set(this.engine.current);
      this.repeat();
    } catch (e) {
      if (e instanceof AppError && e.code === 'CANCELLED') return;
      this.failures++;
      this.log.warn('recalcul impossible');
      if (this.failures >= MAX_REROUTE_FAILURES) this.headingOnly.set(true);
    } finally {
      this.rerouting.set(false);
    }
  }

  private newEngine(r: Route): NavigationEngine {
    const d = this.dest();
    return new NavigationEngine(r, { dest: d ? [d.lon, d.lat] : null });
  }

  private speakStep(route: Route, index: number, atM: number): void {
    const step = route.steps[index];
    if (!step) return;
    this.spoken = true;
    this.voice.speak(spokenInstruction(step, atM, this.settings.all(), (k, p) => this.t.translate(k, p)));
  }

  private endGuidance(keepState = true): void {
    clearInterval(this.tickTimer);
    this.tickTimer = undefined;
    this.compass.stop();
    void this.loc.setGuidance(false);
    this.voice.stop();
    this.wake.release();
    if (!keepState) this.engine = undefined;
  }

  private reset(): void {
    this.routing.cancel();
    this.endGuidance(false);
    this.phase.set('idle');
    this.dest.set(null);
    this.plan.set({ foot: null, moto: null, car: null });
    this.alt.set(0);
    this.activeRoute.set(null);
    this.state.set(null);
    this.errorKey.set(null);
    this.straight.set(false);
    this.rerouting.set(false);
    this.headingOnly.set(false);
    this.lastFed = null;
    this.fixAt = 0;
    this.origin.set(null);
  }

  private async beginTracking(): Promise<void> {
    if (this.tracking) return;
    this.tracking = true;
    await this.loc.startTracking();
  }

  private stopTrackingIfNeeded(): void {
    if (!this.tracking) return;
    this.tracking = false;
    this.loc.stopTracking();
  }
}
