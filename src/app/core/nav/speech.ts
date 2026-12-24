import type { Units } from '../models/types';
import type { Tier } from './announcer';
import { spokenDistance } from './format';
import { maneuverInstruction } from './instructions';
import type { Route, RouteStep } from './route';
import { sayStreet } from './street-name';

/** En dessous, l'écart au tracé se confond avec la largeur de la rue et l'imprécision du GPS. */
const JOIN_SAY_M = 20;
/** Deux virages plus rapprochés que cela sont annoncés dans la même phrase : il n'y aurait pas le temps d'en dire deux. */
const CHAIN_M = { foot: 30, vehicle: 80 };

interface Say {
  units: Units;
  lang: 'fr' | 'en';
}
type T = (key: string, params?: Record<string, string | number>) => string;

const lower = (s: string): string => s.charAt(0).toLowerCase() + s.slice(1);
const upper = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

function distance(m: number, { units, lang }: Say, t: T): string {
  const d = spokenDistance(m, units, lang);
  return t(d.key, { n: d.n });
}

/** L'action seule. De loin, au futur (« vous tournerez à gauche ») ; de près, à l'impératif. */
function action(step: RouteStep, far: boolean, { lang }: Say, t: T): string {
  let text: string;
  if (step.kind === 'roundabout' && step.exit && step.exit >= 2 && step.exit <= 8)
    text = t('nav.voiceRoundabout', { exit: t(`nav.ord.${step.exit}`) });
  else {
    const ins = maneuverInstruction(step);
    text = far && ins.key.startsWith('nav.s.') ? t(ins.key.replace('nav.s.', 'nav.f.')) : t(ins.key, ins.params);
  }
  return step.name ? `${text} ${sayStreet(step.name, lang).into}` : text;
}

/** « …, puis tout de suite à droite » quand la manœuvre suivante est trop proche pour une phrase à part. */
function chained(route: Route, i: number, t: T): string {
  const a = route.steps[i];
  const b = route.steps[i + 1];
  if (!a || !b || b.kind !== 'turn') return '';
  if (b.startAlongM - a.startAlongM > CHAIN_M[route.mode === 'foot' ? 'foot' : 'vehicle']) return '';
  const side = b.side.includes('left') ? 'left' : b.side.includes('right') ? 'right' : null;
  return side ? t(`nav.voiceThen.${side}`) : '';
}

/** Phrase dite pour la manœuvre `i`, à `atM` mètres d'elle. */
export function spokenInstruction(route: Route, i: number, atM: number, tier: Tier, say: Say, t: T): string {
  const step = route.steps[i];
  if (!step) return '';
  const dist = distance(atM, say, t);
  if (tier === 'cruise') return t('nav.voiceCruise', { dist });
  if (step.kind === 'arrive') return tier === 'now' ? t('nav.voiceAlmost') : t('nav.voiceArriveIn', { dist });
  const text = action(step, tier === 'far', say, t);
  const then = tier === 'far' ? '' : chained(route, i, t);
  return tier === 'now' ? `${upper(text)}${then}.` : `${t('nav.speak', { dist, text: lower(text) })}${then}.`;
}

/**
 * Première phrase, dès « Démarrer » : la rue à prendre, puis le premier virage. Si le départ est en retrait (cour, immeuble),
 * elle dit d'abord de rejoindre l'itinéraire.
 */
export function startInstruction(route: Route, next: number, atM: number, gapM: number, say: Say, t: T): string {
  const parts: string[] = [];
  const raw = route.steps[0]?.name;
  const name = raw ? sayStreet(raw, say.lang).name : '';
  if (gapM > JOIN_SAY_M) {
    const dist = distance(gapM, say, t);
    parts.push(name ? t('nav.voiceJoinStreet', { name, dist }) : t('nav.voiceJoin', { dist }));
  } else if (name) parts.push(t('nav.voiceFollow', { name }));
  parts.push(spokenInstruction(route, next, atM, atM <= 30 ? 'now' : 'mid', say, t));
  return parts.filter((p) => p).join(' ');
}
