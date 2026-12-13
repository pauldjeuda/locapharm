import { Injectable, computed, inject, signal } from '@angular/core';
import { SettingsService, type EcoMode } from './settings.service';

/** Seuil de batterie faible du mode automatique. */
export const LOW_BATTERY = 0.2;

export interface EcoSignals {
  reducedMotion: boolean;
  /** Niveau 0..1, null si le système ne le dit pas. */
  batteryLevel: number | null;
  charging: boolean;
  saveData: boolean;
}

/** Mode automatique : actif si l'appareil demande moins d'animations, économise les données, ou a une batterie faible hors charge. */
export function autoEco(s: EcoSignals): boolean {
  const low = s.batteryLevel !== null && s.batteryLevel <= LOW_BATTERY && !s.charging;
  return s.reducedMotion || s.saveData || low;
}

export function ecoActive(mode: EcoMode, s: EcoSignals): boolean {
  return mode === 'on' ? true : mode === 'off' ? false : autoEco(s);
}

interface BatteryManager extends EventTarget {
  level: number;
  charging: boolean;
}

/** Mode économie : réduit les animations des cartes (réglage « Activé », ou « Automatique » selon l'appareil). */
@Injectable({ providedIn: 'root' })
export class EcoService {
  private readonly settings = inject(SettingsService);
  private readonly reducedMotion = signal(false);
  private readonly batteryLevel = signal<number | null>(null);
  private readonly charging = signal(true);
  private readonly saveData = signal(false);

  readonly signals = computed<EcoSignals>(() => ({
    reducedMotion: this.reducedMotion(),
    batteryLevel: this.batteryLevel(),
    charging: this.charging(),
    saveData: this.saveData(),
  }));
  /** Décision du mode automatique, indépendamment du réglage (affichée dans Réglages). */
  readonly auto = computed(() => autoEco(this.signals()));
  readonly active = computed(() => ecoActive(this.settings.all().eco, this.signals()));

  constructor() {
    if (typeof matchMedia === 'function') {
      const mq = matchMedia('(prefers-reduced-motion: reduce)');
      this.reducedMotion.set(mq.matches);
      mq.addEventListener('change', () => this.reducedMotion.set(mq.matches));
    }
    const nav = navigator as Navigator & {
      getBattery?: () => Promise<BatteryManager>;
      connection?: { saveData?: boolean };
    };
    this.saveData.set(nav.connection?.saveData === true);
    void nav
      .getBattery?.()
      .then((b) => {
        const read = (): void => {
          this.batteryLevel.set(b.level);
          this.charging.set(b.charging);
        };
        read();
        b.addEventListener('levelchange', read);
        b.addEventListener('chargingchange', read);
      })
      .catch(() => undefined);
  }
}
