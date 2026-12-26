import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { AppError } from '../errors/app-error';
import { LocationService } from '../location/location.service';
import type { Pharmacy } from '../models/types';
import { LogService } from '../system/log.service';
import { NowService } from '../system/now.service';
import { NotificationsService } from '../notify/notifications.service';
import { CompassService } from './compass.service';
import { NavigationEngine, type NavState } from './engine';
import { PlanOrigin } from './plan-origin';
import { FixClock } from './fix-clock';
import { GuidanceSpeaker } from './guidance-speaker';
import { directTo, isNear } from './direct';
import { straightLine, straightPlan, type LngLat, type Route, type TravelMode } from './route';
import { RoutingConsent } from './routing-consent';
import { RerouteBudget } from './reroute-budget';
import { RoutingService, type Plan } from './routing.service';
import { settlePosition } from './settle-position';
import { ScreenWake } from './screen-wake';

export type NavPhase = 'idle' | 'planning' | 'preview' | 'navigating' | 'arrived';

/**
 * Orchestration : itinéraire depuis la position réelle jusqu'à la pharmacie choisie, puis guidage en temps réel.
 * La position vient du suivi continu (watchPosition) ; chaque nouvelle position alimente le moteur pur.
 * Application non visible : le suivi s'arrête, sauf si l'utilisateur a demandé la notification d'arrivée (D-026).
 */
@Injectable({ providedIn: 'root' })
export class NavigationService {
  private readonly loc = inject(LocationService);
  private readonly routing = inject(RoutingService);
  private readonly speaker = inject(GuidanceSpeaker);
  private readonly notify = inject(NotificationsService);
  private readonly compass = inject(CompassService);
  private readonly now = inject(NowService);
  private readonly log = inject(LogService);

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
  readonly direct = computed(() => directTo(this.startPoint(), this.dest()));
  /** Assez près pour confirmer l'arrivée à la main (GPS imprécis, entrée en retrait). */
  readonly near = computed(() => isNear(this.direct(), this.loc.position()?.accuracyM ?? 0));
  private readonly agreement = inject(RoutingConsent);
  readonly consented = this.agreement.given;

  private engine: NavigationEngine | undefined;
  private readonly origin = new PlanOrigin();
  private budget = new RerouteBudget();
  private readonly wake = new ScreenWake();
  private readonly clock = new FixClock(() => this.now.now());
  private tracking = false;
  /** Numéro de l'ouverture en cours : change dès que l'écran est quitté ou rouvert. */
  private opening = 0;
  private lastFed: unknown = null;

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
    this.agreement.set(true);
  }

  /** Ouvre l'aperçu pour une pharmacie : démarre le suivi et attend la position (8 s au plus). */
  async open(p: Pharmacy): Promise<void> {
    const ph = this.phase();
    if (this.dest()?.lpId !== p.lpId || ph === 'idle' || ph === 'arrived' || ph === 'navigating') {
      this.reset();
      this.dest.set(p);
    }
    const turn = ++this.opening;
    if (!this.loc.position()) this.phase.set('planning');
    // Seul moment où la position précise est nécessaire (D-029).
    await this.loc.askPrecise();
    // Écran quitté pendant la demande : démarrer le suivi maintenant laisserait le GPS allumé sans que rien ne l'arrête.
    if (turn !== this.opening) return;
    await this.beginTracking();
    if (turn === this.opening) void this.loc.setFine(true);
    this.speaker.voice.prepare();
    this.errorKey.set(null);
    await settlePosition(this.loc);
    // L'écran a pu être quitté, ou une autre pharmacie choisie, pendant l'attente.
    if (turn !== this.opening) return;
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
    if (!refresh) {
      this.phase.set('planning');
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
      this.plan.set(straightPlan(from, to));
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
    this.budget = new RerouteBudget();
    this.headingOnly.set(false);
    this.rerouting.set(false);
    this.state.set(this.engine.current);
    this.phase.set('navigating');
    this.compass.start();
    this.loc.notice = this.notify.trackingNotice(this.dest()?.name ?? '');
    void this.loc.setGuidance(true);
    void this.wake.hold();
    this.clock.start((at) => {
      if (!this.engine) return;
      const s = this.engine.tick(at);
      this.state.set(s);
      if (s.phase === 'arrived') this.arrive();
    });
    const p = this.loc.position();
    // Parti depuis un autre endroit que celui de l'aperçu : nouveau tracé d'abord, puis la première consigne.
    if (p && this.origin.moved(p)) void this.restart(p);
    else this.depart();
  }

  /** Première position et première consigne, dans la même phrase. */
  private depart(greet = true): void {
    const e = this.engine;
    if (!e) return;
    const p = this.loc.position();
    this.lastFed = null;
    if (p) this.onPosition(p, this.compass.heading(), true);
    const s = this.state();
    if (!s || this.phase() !== 'navigating') return;
    this.speaker.start(e, s, greet);
  }

  private async restart(p: { lat: number; lon: number }): Promise<void> {
    this.rerouting.set(true);
    // La voix répond tout de suite ; la consigne suit dès que le tracé est prêt.
    this.speaker.say('nav.voiceStart');
    this.budget.spend();
    try {
      if (!(await this.replace(p))) return;
    } catch (e) {
      if (e instanceof AppError && e.code === 'CANCELLED') return;
      this.log.warn('départ : itinéraire de l’aperçu conservé');
    } finally {
      this.rerouting.set(false);
    }
    this.depart(false);
  }

  /** Nouveau tracé depuis `p` ; faux si le guidage s'est terminé entre-temps. */
  private async replace(p: { lat: number; lon: number }): Promise<boolean> {
    const d = this.dest();
    if (!d) return false;
    const r = await this.routing.reroute([p.lon, p.lat], [d.lon, d.lat], this.mode());
    if (this.phase() !== 'navigating') return false;
    this.activeRoute.set(r);
    this.engine = this.newEngine(r);
    this.state.set(this.engine.current);
    return true;
  }

  /** Redit la consigne en cours (appui sur le bandeau, voix réactivée). */
  repeat(): void {
    const s = this.state();
    const r = this.route();
    if (!s || !r || this.headingOnly()) return;
    this.speaker.step(this.engine, r, s);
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
    this.speaker.say('nav.voiceArrived');
    void this.notify.arrived(this.dest()?.name ?? '');
    this.phase.set('arrived');
  }

  /** À la sortie des écrans d'itinéraire sans guidage en cours. */
  leave(): void {
    if (this.phase() === 'navigating' || this.phase() === 'arrived') return;
    this.reset();
    this.stopTrackingIfNeeded();
  }

  private onPosition(
    p: NonNullable<ReturnType<LocationService['position']>>,
    compass: number | null,
    quiet = false,
  ): void {
    const e = this.engine;
    if (!e) return;
    if (p === this.lastFed) {
      // Seule la boussole a bougé : redonner la même position au moteur la ferait passer pour un GPS défaillant.
      this.state.set(e.turn(compass));
      return;
    }
    this.lastFed = p;
    this.clock.fix(p.at);
    const s = e.update(p, compass);
    this.state.set(s);
    if (s.announce && !quiet && !this.rerouting() && !this.headingOnly()) this.speaker.step(e, e.route, s);
    if (s.phase === 'arrived') {
      this.arrive();
      return;
    }
    if (s.phase === 'offRoute') void this.maybeReroute(p);
  }

  private async maybeReroute(p: { lat: number; lon: number }): Promise<void> {
    if (this.rerouting() || !this.budget.take(this.headingOnly())) return;
    this.rerouting.set(true);
    if (this.budget.failures === 0) this.speaker.say('nav.reroutingVoice');
    try {
      if (!(await this.replace(p))) return;
      this.headingOnly.set(false);
      this.budget.succeeded();
      this.repeat();
    } catch (e) {
      if (e instanceof AppError && e.code === 'CANCELLED') return;
      this.log.warn('recalcul impossible');
      if (this.budget.failed()) this.headingOnly.set(true);
    } finally {
      this.rerouting.set(false);
    }
  }

  private newEngine(r: Route): NavigationEngine {
    const d = this.dest();
    return new NavigationEngine(r, { dest: d ? [d.lon, d.lat] : null });
  }

  private endGuidance(keepState = true): void {
    this.clock.stop();
    this.compass.stop();
    void this.loc.setGuidance(false);
    void this.loc.setFine(false);
    this.speaker.voice.stop();
    this.wake.release();
    if (!keepState) this.engine = undefined;
  }

  private reset(): void {
    this.opening++;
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
    this.clock.fix(0);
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
