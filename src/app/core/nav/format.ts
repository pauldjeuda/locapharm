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
