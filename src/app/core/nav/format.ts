import type { Units } from '../models/types';
import { localParts } from '../time/clock';

/** Durée en minutes entières (au moins 1) ; l'appelant choisit le libellé « min » ou « h min ». */
export function splitDuration(s: number): { h: number; m: number } {
  const total = Math.max(1, Math.round(s / 60));
  return { h: Math.floor(total / 60), m: total % 60 };
}

/** Heure d'arrivée au fuseau du Cameroun, « HH:MM ». */
export function etaClock(nowMs: number, durationS: number): string {
  // Même arrondi que la durée affichée : « 5 min » donne toujours l'heure actuelle + 5 min.
  const shown = Math.max(1, Math.round(durationS / 60)) * 60;
  const mins = localParts(nowMs + shown * 1000).minutes;
  return `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;
}

/** Distance en toutes lettres (clé i18n et nombre) : les voix lisent mal « 150 m » ou « 1,2 km ». */
export function spokenDistance(m: number, units: Units, lang: 'fr' | 'en'): { key: string; n: string } {
  const say = (unit: string, v: number): { key: string; n: string } => ({
    // En français, le pluriel commence à 2 : « 1,5 kilomètre ».
    key: `nav.voice${unit}${(lang === 'fr' ? v < 2 : v === 1) ? '1' : ''}`,
    n: String(v).replace('.', lang === 'fr' ? ',' : '.'),
  });
  const tenth = (v: number): number => Math.round(v * 10) / 10;
  if (units === 'mi') return m >= 161 ? say('Mi', tenth(m / 1609.344)) : say('Ft', Math.round(m / 3.048) * 10);
  return m >= 950 ? say('Km', tenth(m / 1000)) : say('M', Math.round(m / 10) * 10);
}
