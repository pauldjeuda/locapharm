import type { Units } from '../models/types';
import { spokenDistance } from './format';
import type { Route, RouteStep } from './route';

/** En dessous, l'écart au tracé se confond avec la largeur de la rue et l'imprécision du GPS. */
const JOIN_SAY_M = 20;

export interface Instruction {
  key: string;
  params?: Record<string, string | number>;
}

/** Clé i18n de la manœuvre (le nom de la voie est ajouté à part : jamais inventé s'il est inconnu). */
export function maneuverInstruction(step: RouteStep): Instruction {
  switch (step.kind) {
    case 'depart':
      return { key: 'nav.m.depart' };
    case 'arrive':
      return { key: 'nav.m.arrive' };
    case 'continue':
      return { key: 'nav.m.continue' };
    case 'merge':
      return { key: 'nav.m.merge' };
    case 'roundabout':
      return step.exit
        ? { key: step.exit === 1 ? 'nav.m.roundaboutFirst' : 'nav.m.roundabout', params: { exit: step.exit } }
        : { key: 'nav.m.roundaboutNoExit' };
    case 'roundaboutExit':
      return { key: 'nav.m.roundaboutExit' };
    case 'fork':
      return {
        key: step.side.includes('left')
          ? 'nav.m.forkLeft'
          : step.side.includes('right')
            ? 'nav.m.forkRight'
            : 'nav.m.forkStraight',
      };
    default:
      return { key: `nav.s.${step.side}` };
  }
}

/** Phrase lue à voix haute : « Dans 150 mètres, tournez à gauche sur… », sans la distance quand on y est. */
export function spokenInstruction(
  step: RouteStep,
  atM: number,
  { units, lang }: { units: Units; lang: 'fr' | 'en' },
  t: (key: string, params?: Record<string, string | number>) => string,
): string {
  const ins = maneuverInstruction(step);
  let text = t(ins.key, ins.params);
  if (step.name && step.kind !== 'arrive') text += ` ${t('nav.onStreet', { name: step.name })}`;
  if (atM <= 30) return text;
  const d = spokenDistance(atM, units, lang);
  return t('nav.speak', { dist: t(d.key, { n: d.n }), text: text.charAt(0).toLowerCase() + text.slice(1) });
}

/**
 * Première phrase, dès « Démarrer » : la rue à prendre, puis le premier virage. Si le départ est en retrait (cour, immeuble),
 * elle dit d'abord de rejoindre l'itinéraire.
 */
export function startInstruction(
  route: Route,
  next: number,
  atM: number,
  gapM: number,
  settings: { units: Units; lang: 'fr' | 'en' },
  t: (key: string, params?: Record<string, string | number>) => string,
): string {
  const parts: string[] = [];
  const name = route.steps[0]?.name;
  if (gapM > JOIN_SAY_M) {
    const d = spokenDistance(gapM, settings.units, settings.lang);
    const dist = t(d.key, { n: d.n });
    parts.push(name ? t('nav.voiceJoinStreet', { name, dist }) : t('nav.voiceJoin', { dist }));
  } else if (name) parts.push(t('nav.voiceFollow', { name }));
  const step = route.steps[next];
  if (step) {
    const text = spokenInstruction(step, atM, settings, t);
    parts.push(`${text.charAt(0).toUpperCase()}${text.slice(1)}.`);
  }
  return parts.join(' ');
}
