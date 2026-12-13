import { Injectable, computed, inject, signal } from '@angular/core';
import { DataService } from '../data/data.service';
import { AppError } from '../errors/app-error';
import { CITY_CENTERS, cityAt } from '../geo/geo';
import type { CityId } from '../models/types';
import { SettingsService } from '../system/settings.service';
import { CapacitorLocation } from './capacitor-location';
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
  readonly usingPosition = computed(() => !this.manual() && !!this.position() && !!this.positionCity());
  readonly approximate = computed(() => this.permission() === 'approximate' && this.usingPosition());
  readonly lowAccuracy = computed(() => (this.position()?.accuracyM ?? 0) > 500);

  async init(): Promise<void> {
    this.permission.set(await this.port.check());
    if (this.permission() === 'precise' || this.permission() === 'approximate') void this.locate();
  }

  async ask(): Promise<PermissionLevel> {
    const level = await this.port.request();
    this.permission.set(level);
    if (level === 'precise' || level === 'approximate') void this.locate();
    return level;
  }

  async locate(): Promise<void> {
    this.locating.set(true);
    this.error.set(null);
    try {
      this.position.set(await this.port.current());
      this.manual.set(null);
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
