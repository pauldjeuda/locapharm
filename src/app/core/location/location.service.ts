import { ApplicationRef, DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { DataService } from '../data/data.service';
import { AppError } from '../errors/app-error';
import { CITY_CENTERS, cityAt, haversineM } from '../geo/geo';
import type { CityId } from '../models/types';
import { SettingsService } from '../system/settings.service';
import { CapacitorLocation } from './capacitor-location';
import { PositionFilter } from './position-filter';
import type { GeoPosition, PermissionLevel } from './location.port';

export interface ManualPlace {
  city: CityId;
  quartier?: string;
  lat: number;
  lon: number;
}

@Injectable({ providedIn: 'root' })
export class LocationService {
  private readonly port = inject(CapacitorLocation);
  private readonly settings = inject(SettingsService);
  private readonly data = inject(DataService);
  private readonly app = inject(ApplicationRef);

  readonly permission = signal<PermissionLevel>('unknown');
  readonly position = signal<GeoPosition | null>(null);
  readonly locating = signal(false);
  readonly error = signal<AppError | null>(null);
  readonly manual = signal<ManualPlace | null>(null);

  readonly positionCity = computed(() => {
    const p = this.position();
    return p ? cityAt(p.lat, p.lon) : null;
  });
  /** Position connue mais hors de Douala et Yaoundé. */
  readonly outOfCoverage = computed(() => !!this.position() && this.positionCity() === null);
  readonly city = computed<CityId>(
    () => this.manual()?.city ?? this.positionCity() ?? this.settings.all().defaultCity ?? 'douala',
  );
  readonly origin = computed(() => {
    const m = this.manual();
    if (m) return { lat: m.lat, lon: m.lon };
    const p = this.position();
    if (p && this.positionCity()) return { lat: p.lat, lon: p.lon };
    return CITY_CENTERS[this.city()];
  });
  /** Point de départ des distances affichées : ma position réelle, quelle que soit la ville consultée ; null si inconnue (distance masquée). */
  readonly distanceOrigin = computed(() => {
    const p = this.position();
    return p ? { lat: p.lat, lon: p.lon } : null;
  });
  readonly usingPosition = computed(() => !this.manual() && !!this.position() && !!this.positionCity());
  readonly approximate = computed(() => this.permission() === 'approximate' && this.usingPosition());
  /** Rayon d'incertitude à annoncer (m) quand les distances affichées ne sont plus fiables ; null si la position est bonne. */
  readonly imprecision = computed(() => {
    const a = this.position()?.accuracyM ?? 0;
    return a > 100 ? a : null;
  });

  async init(): Promise<void> {
    this.permission.set(await this.port.check());
    if (this.permission() === 'precise' || this.permission() === 'approximate') void this.locate();
  }

  /** Accueil : la position approximative suffit pour classer les pharmacies. */
  async ask(): Promise<PermissionLevel> {
    const level = await this.port.request(false);
    this.permission.set(level);
    if (level === 'precise' || level === 'approximate') {
      this.manual.set(null);
      void this.locate();
    }
    return level;
  }

  private preciseAsked = false;

  /** « Y aller » : le guidage a besoin de la position précise. Demandé une fois par session, un refus ne bloque rien. */
  async askPrecise(again = false): Promise<void> {
    const now = this.permission();
    if ((now !== 'approximate' && now !== 'unknown') || (this.preciseAsked && !again)) return;
    this.preciseAsked = true;
    this.permission.set(await this.port.request(true));
    if (this.permission() !== 'precise') return;
    if (this.stopWatch) await this.restart();
    await this.locate();
  }

  private precise(): boolean {
    return this.permission() !== 'approximate';
  }

  private stopWatch: (() => void) | undefined;
  private readonly filter = new PositionFilter();
  private watchers = 0;
  private starting = false;
  private guidance = false;
  /** Aperçu d'un itinéraire : une position par seconde, pour partir du bon endroit */
  private fine = false;
  private fixSeen = -Infinity;
  /** Le suivi en cours continue écran verrouillé */
  private locked = false;
  private lockedFailed = false;
  /** Texte de la notification permanente exigée par Android, donné par le guidage. */
  notice = { title: 'Locapharm', message: '' };
  /** Vrai tant que le suivi continu est actif. */
  readonly tracking = signal(false);

  constructor() {
    // Application non visible : suivi suspendu, repris au retour. Seule exception, un guidage avec notification d'arrivée.
    const onVis = (): void => {
      if (this.paused()) {
        this.stopWatch?.();
        this.stopWatch = undefined;
        this.tracking.set(false);
      } else void this.ensureWatch();
    };
    document.addEventListener('visibilitychange', onVis);
    inject(DestroyRef).onDestroy(() => document.removeEventListener('visibilitychange', onVis));
  }

  /**
   * Suivi en temps réel (compté par demandeur : carte, navigation). Pas de localisation en arrière-plan :
   * l'appelant arrête le suivi quand l'écran se ferme ou que l'application passe en arrière-plan.
   */
  async startTracking(): Promise<void> {
    this.watchers++;
    await this.ensureWatch();
  }

  /** Guidage : une position par seconde. Hors guidage : toutes les 5 s, pour la batterie. */
  async setGuidance(on: boolean): Promise<void> {
    if (this.guidance === on) return;
    this.guidance = on;
    if (this.stopWatch) await this.restart();
    if (!this.stopWatch) this.tracking.set(false);
  }

  /** Aperçu : le GPS a besoin de quelques secondes de mesures rapprochées pour se préciser. */
  async setFine(on: boolean): Promise<void> {
    if (this.fine === on) return;
    this.fine = on;
    if (this.stopWatch && !this.guidance) await this.restart();
  }

  /** Dernière position reçue il y a moins de `ms` et assez précise pour servir de départ. */
  fresh(ms: number, accuracyM: number): boolean {
    return performance.now() - this.fixSeen < ms && (this.position()?.accuracyM ?? Infinity) <= accuracyM;
  }

  /**
   * Démarre le suivi si quelqu'un le demande et que c'est permis. Sans autorisation, la demande reste en attente :
   * le suivi démarre dès que l'autorisation est accordée (voir `locate`).
   */
  private async ensureWatch(): Promise<void> {
    if (this.watchers === 0 || this.stopWatch || this.starting || this.paused()) return;
    this.starting = true;
    const { guidance, fine } = this;
    try {
      if (!this.allowed()) this.permission.set(await this.port.check());
      if (!this.allowed()) return;
      const onFix = (p: GeoPosition): void => this.onFix(p);
      const onError = (e: AppError): void => this.onError(e);
      const stop = guidance && this.wantsLocked() ? await this.port.watchLocked(onFix, onError, this.notice) : null;
      this.locked = stop !== null;
      this.stopWatch = stop ?? (await this.port.watch(onFix, onError, this.precise(), guidance || fine ? 1000 : 5000));
      this.tracking.set(true);
    } catch (e) {
      this.error.set(AppError.from(e));
    } finally {
      this.starting = false;
    }
    if (!this.stopWatch) return;
    // La demande a pu changer pendant le démarrage.
    if (this.watchers === 0 || this.paused() || guidance !== this.guidance || (!guidance && fine !== this.fine)) {
      this.stopWatch();
      this.stopWatch = undefined;
      this.tracking.set(false);
      await this.ensureWatch();
    }
  }

  /** Le réglage vient de changer pendant un guidage : repart dans le bon mode. */
  async restart(): Promise<void> {
    this.stopWatch?.();
    this.stopWatch = undefined;
    await this.ensureWatch();
  }

  private wantsLocked(): boolean {
    return this.settings.all().notifyArrival === true && !this.lockedFailed;
  }

  private paused(): boolean {
    return document.visibilityState === 'hidden' && !(this.locked && this.guidance);
  }

  private onError(e: AppError): void {
    this.error.set(e);
    if (e.code === 'GPS_OFF') this.permission.set('gps_off');
    else if (e.code === 'PERMISSION') this.permission.set('denied');
    else if (this.locked) {
      // Service de suivi indisponible sur ce téléphone : guidage normal, écran allumé.
      this.lockedFailed = true;
      void this.restart();
    }
  }

  private allowed(): boolean {
    return this.permission() === 'precise' || this.permission() === 'approximate';
  }

  stopTracking(force = false): void {
    this.watchers = force ? 0 : Math.max(0, this.watchers - 1);
    if (this.watchers > 0) return;
    this.stopWatch?.();
    this.stopWatch = undefined;
    this.tracking.set(false);
  }

  /** Ignore les mises à jour sans intérêt (moins de 3 m en moins de 2 s) pour ne pas redessiner pour rien. En guidage, tout sert au calcul. */
  private onFix(p: GeoPosition): void {
    if (!this.filter.accept(p, performance.now())) return;
    this.fixSeen = performance.now();
    const prev = this.position();
    if (
      !this.guidance &&
      !this.fine &&
      prev &&
      p.at - prev.at < 2000 &&
      haversineM(prev.lat, prev.lon, p.lat, p.lon) < 3 &&
      p.accuracyM >= prev.accuracyM
    )
      return;
    this.error.set(null);
    // GPS rallumé : l'autorisation est celle d'avant la coupure, peut-être seulement approximative.
    if (this.permission() === 'gps_off')
      void this.port.check().then((l) => {
        if (this.permission() === 'gps_off') this.permission.set(l === 'approximate' ? l : 'precise');
      });
    this.position.set(p);
    // Écran verrouillé : les minuteries du navigateur sont ralenties, on fait suivre la position au guidage tout de suite.
    if (document.visibilityState === 'hidden') this.app.tick();
  }

  /** Ne touche pas à la ville consultée : une localisation automatique ne doit pas remplacer un choix de l'utilisateur. */
  async locate(): Promise<void> {
    this.locating.set(true);
    this.error.set(null);
    try {
      // Hors guidage, la position approximative suffit : ne pas laisser le système proposer d'emblée la position précise.
      if (this.permission() === 'unknown') this.permission.set(await this.port.request(false));
      if (this.permission() === 'denied') throw new AppError('PERMISSION');
      const p = await this.port.current(this.precise());
      if (this.filter.accept(p, performance.now()) || !this.position()) {
        this.position.set(p);
        this.fixSeen = performance.now();
      }
      // La demande de position a pu accorder l'autorisation : le suivi en attente démarre maintenant.
      if (!this.allowed()) this.permission.set(await this.port.check());
      void this.ensureWatch();
    } catch (e) {
      const err = AppError.from(e);
      this.error.set(err);
      if (err.code === 'GPS_OFF') this.permission.set('gps_off');
      else if (err.code === 'PERMISSION') this.permission.set('denied');
    } finally {
      this.locating.set(false);
    }
  }

  chooseCity(city: CityId): void {
    // La ville où je me trouve : retour à ma position réelle, pas au centre-ville.
    if (this.position() && this.positionCity() === city) {
      this.manual.set(null);
      this.settings.set('defaultCity', city);
      return;
    }
    this.manual.set({ city, ...CITY_CENTERS[city] });
    this.settings.set('defaultCity', city);
  }

  /** Quartier : centre des fiches connues du quartier (aucune coordonnée inventée). */
  chooseQuartier(city: CityId, quartier: string): void {
    const list = this.data.pharmacies().filter((p) => p.city === city && p.quartier === quartier);
    if (list.length === 0) return this.chooseCity(city);
    const lat = list.reduce((s, p) => s + p.lat, 0) / list.length;
    const lon = list.reduce((s, p) => s + p.lon, 0) / list.length;
    this.manual.set({ city, quartier, lat, lon });
    this.settings.set('defaultCity', city);
  }

  useMyPosition(): void {
    this.manual.set(null);
    void this.locate();
  }
}
