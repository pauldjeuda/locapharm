import { Injectable, effect, signal } from '@angular/core';
import type { CityId, Units } from '../models/types';
import { MAX_RADIUS_KM, MIN_RADIUS_KM } from '../proximity/select';

export type Lang = 'fr' | 'en';
export type ThemeMode = 'light' | 'dark' | 'auto';
export type EcoMode = 'auto' | 'on' | 'off';

export interface Settings {
  lang: Lang;
  theme: ThemeMode;
  units: Units;
  radiusKm: number;
  defaultCity: CityId | null;
  haptics: boolean;
  /** Consignes vocales pendant le guidage */
  voice: boolean;
  /** Notification d'arrivée, et suivi écran verrouillé pendant le guidage ; null : pas encore proposé */
  notifyArrival: boolean | null;
  /** Informations importantes envoyées par l'éditeur ; null : pas encore proposé */
  notifyInfo: boolean | null;
  /** Annonce des nouvelles versions (APK de GitHub) */
  notifyVersion: boolean;
  eco: EcoMode;
  onboardingDone: boolean;
  termsAcceptedAt: string | null;
}

const KEY = 'lp.settings';

export function defaultSettings(deviceLang: string): Settings {
  return {
    lang: deviceLang.toLowerCase().startsWith('en') ? 'en' : 'fr',
    theme: 'auto',
    units: 'km',
    radiusKm: 5,
    defaultCity: null,
    haptics: true,
    voice: true,
    notifyArrival: null,
    notifyInfo: null,
    notifyVersion: false,
    eco: 'auto',
    onboardingDone: false,
    termsAcceptedAt: null,
  };
}

/** Réglages : lus de façon synchrone avant le premier rendu (aucun flash de thème ou de langue). */
@Injectable({ providedIn: 'root' })
export class SettingsService {
  private readonly state = signal<Settings>(this.read());
  readonly all = this.state.asReadonly();

  constructor() {
    effect(() => {
      const s = this.state();
      try {
        localStorage.setItem(KEY, JSON.stringify(s));
        localStorage.setItem('lp.theme', s.theme);
      } catch {
        /* stockage plein : les réglages restent valables pour la session */
      }
    });
  }

  private read(): Settings {
    const base = defaultSettings(typeof navigator === 'undefined' ? 'fr' : navigator.language);
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return base;
      const j = JSON.parse(raw) as Partial<Settings>;
      return {
        ...base,
        ...j,
        radiusKm: Math.min(MAX_RADIUS_KM, Math.max(MIN_RADIUS_KM, Number(j.radiusKm ?? base.radiusKm))),
        lang: j.lang === 'en' ? 'en' : 'fr',
      };
    } catch {
      return base;
    }
  }

  set<K extends keyof Settings>(key: K, value: Settings[K]): void {
    this.state.update((s) => ({ ...s, [key]: value }));
  }
}

/** Langue initiale lue de façon synchrone (avant l'injection) pour configurer Transloco sans flash. */
export function readInitialLang(): Lang {
  try {
    const j = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Settings> | null;
    if (j?.lang === 'en' || j?.lang === 'fr') return j.lang;
  } catch {
    /* langue de l'appareil */
  }
  return defaultSettings(typeof navigator === 'undefined' ? 'fr' : navigator.language).lang;
}
