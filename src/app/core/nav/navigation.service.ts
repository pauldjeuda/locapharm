import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import { AppError } from '../errors/app-error';
import { formatDistance } from '../geo/geo';
import { LocationService } from '../location/location.service';
import type { Pharmacy } from '../models/types';
import { LogService } from '../system/log.service';
import { NowService } from '../system/now.service';
import { SettingsService } from '../system/settings.service';
import { CompassService } from './compass.service';
import { NavigationEngine, type Fix, type NavState } from './engine';
import { maneuverInstruction } from './instructions';
import { straightLine, type LngLat, type Route, type TravelMode } from './route';
import { RoutingService, type Plan } from './routing.service';
import { VoiceService } from './voice.service';

export type NavPhase = 'idle' | 'planning' | 'preview' | 'navigating' | 'arrived';
const CONSENT_KEY = 'lp.routeConsent';
const MIN_REROUTE_GAP_MS = 10_000;
const MAX_REROUTE_FAILURES = 3;

/**
 * Orchestration : itinéraire depuis la position réelle jusqu'à la pharmacie choisie, puis guidage en temps réel.
 * La position vient du suivi continu (watchPosition) ; chaque nouvelle position alimente le moteur pur.
 * Pas de localisation en arrière-plan : le suivi s'arrête quand l'application n'est plus visible.
 */
@Injectable({ providedIn: 'root' })
export class NavigationService {
  private readonly loc = inject(LocationService);
  private readonly routing = inject(RoutingService);
  private readonly voice = inject(VoiceService);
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
  readonly consented = signal(localStorage.getItem(CONSENT_KEY) === '1');

  private engine: NavigationEngine | undefined;
  private lastReroute = 0;
  private failures = 0;
  private wake: WakeLockSentinel | undefined;
  private tickTimer: ReturnType<typeof setInterval> | undefined;
  private tracking = false;

  constructor() {
    effect(() => {
      const p = this.loc.position();
      const c = this.compass.heading();
      if (p && this.phase() === 'navigating') untracked(() => this.onPosition(p, c));
    });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && this.phase() === 'navigating') void this.keepAwake();
    });
  }

  consent(): void {
    localStorage.setItem(CONSENT_KEY, '1');
    this.consented.set(true);
  }

  /** Ouvre l'aperçu pour une pharmacie : démarre le suivi et attend la position (8 s au plus). */
  async open(p: Pharmacy): Promise<void> {
    if (this.dest()?.lpId !== p.lpId || this.phase() === 'idle') {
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
    if (!this.loc.position()) {
      this.phase.set('preview');
      this.errorKey.set('nav.noPosition');
      return;
    }
    if (this.consented()) await this.calculate();
    else this.phase.set('preview');
  }

  async calculate(): Promise<void> {
    const from = this.startPoint();
    const d = this.dest();
    if (!from || !d) {
      this.errorKey.set('nav.noPosition');
      return;
    }
    const to: LngLat = [d.lon, d.lat];
    this.phase.set('planning');
    this.errorKey.set(null);
    this.straight.set(false);
    try {
      const plan = await this.routing.plan(from, to);
      this.plan.set(plan);
      this.alt.set(0);
      const short = straightLine(from, to, 'foot').distanceM < 1200;
      this.mode.set(short && plan.foot ? 'foot' : plan.car ? 'car' : 'foot');
    } catch (e) {
      if (e instanceof AppError && e.code === 'CANCELLED') return;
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
    this.engine = new NavigationEngine(r);
    this.failures = 0;
    this.lastReroute = 0;
    this.headingOnly.set(false);
    this.rerouting.set(false);
    this.state.set(this.engine.current);
    this.phase.set('navigating');
    this.compass.start();
    void this.keepAwake();
    this.tickTimer = setInterval(() => {
      if (this.engine) this.state.set(this.engine.tick(this.now.now()));
    }, 2000);
    const p = this.loc.position();
    if (p) this.onPosition(p, this.compass.heading());
  }

  finish(): void {
    this.endGuidance();
    this.reset();
    this.stopTrackingIfNeeded();
  }

  /** À la sortie des écrans d'itinéraire sans guidage en cours. */
  leave(): void {
    if (this.phase() === 'navigating') return;
    this.reset();
    this.stopTrackingIfNeeded();
  }

  message(key: string, params?: Record<string, string | number>): string {
    return this.t.translate(key, params);
  }

  private onPosition(p: NonNullable<ReturnType<LocationService['position']>>, compass: number | null): void {
    const e = this.engine;
    if (!e) return;
    const fix: Fix = {
      lat: p.lat,
      lon: p.lon,
      accuracyM: p.accuracyM,
      at: p.at,
      headingDeg: p.headingDeg ?? null,
      speedMps: p.speedMps ?? null,
    };
    const s = e.update(fix, compass);
    this.state.set(s);
    if (s.announce && !this.headingOnly()) this.speakStep(e.route, s.announce.stepIndex, s.announce.atM);
    if (s.phase === 'arrived') {
      this.voice.speak(this.t.translate('nav.m.arrive'));
      this.endGuidance(false);
      this.phase.set('arrived');
      return;
    }
    if (s.phase === 'offRoute' && !this.headingOnly()) void this.maybeReroute(p);
  }

  private async maybeReroute(p: { lat: number; lon: number }): Promise<void> {
    const d = this.dest();
    const t = Date.now();
    if (!d || this.rerouting() || t - this.lastReroute < MIN_REROUTE_GAP_MS) return;
    this.lastReroute = t;
    this.rerouting.set(true);
    try {
      const r = await this.routing.reroute([p.lon, p.lat], [d.lon, d.lat], this.mode());
      this.activeRoute.set(r);
      this.engine = new NavigationEngine(r);
      this.failures = 0;
      this.state.set(this.engine.current);
    } catch (e) {
      if (e instanceof AppError && e.code === 'CANCELLED') return;
      this.failures++;
      this.log.warn('recalcul impossible');
      if (this.failures >= MAX_REROUTE_FAILURES) this.headingOnly.set(true);
    } finally {
      this.rerouting.set(false);
    }
  }

  private speakStep(route: Route, index: number, atM: number): void {
    const step = route.steps[index];
    if (!step) return;
    const ins = maneuverInstruction(step);
    let text = this.t.translate(ins.key, ins.params);
    if (step.name && step.kind !== 'arrive') text += ` ${this.t.translate('nav.onStreet', { name: step.name })}`;
    const dist = formatDistance(atM, this.settings.all().units, this.settings.all().lang);
    this.voice.speak(atM <= 30 ? text : this.t.translate('nav.speak', { dist, text }));
  }

  private endGuidance(keepState = true): void {
    clearInterval(this.tickTimer);
    this.tickTimer = undefined;
    this.compass.stop();
    this.voice.stop();
    void this.wake?.release().catch(() => undefined);
    this.wake = undefined;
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

  private async keepAwake(): Promise<void> {
    try {
      if ('wakeLock' in navigator && !this.wake) {
        this.wake = await navigator.wakeLock.request('screen');
        this.wake.addEventListener('release', () => (this.wake = undefined));
      }
    } catch {
      /* l'écran peut s'éteindre : le guidage continue tant que l'application est visible */
    }
  }
}
