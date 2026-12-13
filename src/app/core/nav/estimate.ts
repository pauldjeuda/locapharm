import { localParts } from '../time/clock';
import type { Route, TravelMode } from './route';

/**
 * Estimation des durées. Le service de routage donne une durée « route libre » : sans embouteillage ni arrêts.
 * À Douala et Yaoundé, la circulation urbaine allonge nettement les trajets motorisés ; on applique donc un
 * coefficient moyen selon l'heure locale du Cameroun. Ce sont des ordres de grandeur, pas des mesures :
 * toute durée motorisée est présentée avec « ~ ». La marche n'est jamais corrigée.
 */

/** Rapport moto / voiture à vide : la moto se faufile et coupe par les petites voies. */
export const MOTO_FACTOR = 0.85;
/** Part de la congestion que subit une moto par rapport à une voiture. */
export const MOTO_CONGESTION_SHARE = 0.4;
/** Rapport moyen entre le chemin par les rues et la ligne droite en ville. */
export const ROAD_DETOUR = 1.35;
/** Vitesses à vide (m/s) utilisées seulement quand aucun itinéraire n'est calculé. */
export const FREE_SPEED_MPS: Record<TravelMode, number> = { foot: 1.39, car: 11, moto: 11 };

/** Coefficient moyen de circulation selon l'heure locale (UTC+1) : pointes, journée, nuit. */
export function congestion(nowMs: number): number {
  const h = localParts(nowMs).minutes / 60;
  if (h >= 21 || h < 5) return 1.05;
  if ((h >= 6.5 && h < 9.5) || (h >= 16 && h < 19.5)) return 1.7;
  return 1.35;
}

/** Multiplicateur appliqué à la durée « route libre » du service de routage. */
export function durationFactor(mode: TravelMode, nowMs: number): number {
  if (mode === 'foot') return 1;
  const c = congestion(nowMs);
  return mode === 'car' ? c : MOTO_FACTOR * (1 + (c - 1) * MOTO_CONGESTION_SHARE);
}

/** Durée estimée d'un trajet en ligne droite (aucun itinéraire joignable) : détour des rues + circulation. */
export function straightDurationS(distanceM: number, mode: TravelMode, nowMs: number): number {
  return Math.max(1, ((distanceM * ROAD_DETOUR) / FREE_SPEED_MPS[mode]) * durationFactor(mode, nowMs));
}

/**
 * Temps restant à parcourir, en secondes : somme des durées des tronçons restants (une rue rapide et une ruelle
 * ne pèsent pas pareil), recalée sur la durée totale de l'itinéraire. Sans durées par tronçon : au prorata.
 */
export function remainingSeconds(route: Route, alongM: number): number {
  const along = Math.min(Math.max(0, alongM), route.distanceM);
  const steps = route.steps;
  const total = steps.reduce((s, st) => s + st.durationS, 0);
  if (total <= 0) return route.distanceM > 0 ? (route.durationS * (route.distanceM - along)) / route.distanceM : 0;
  let left = 0;
  for (let i = 0; i < steps.length; i++) {
    const st = steps[i] as Route['steps'][number];
    const end = steps[i + 1]?.startAlongM ?? route.distanceM;
    const span = end - st.startAlongM;
    if (st.durationS <= 0 || span <= 0) continue;
    const ahead = Math.min(span, Math.max(0, end - Math.max(along, st.startAlongM)));
    left += (st.durationS * ahead) / span;
  }
  return (left * route.durationS) / total;
}
