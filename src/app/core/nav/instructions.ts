import type { Units } from '../models/types';
import { spokenDistance } from './format';
import type { RouteStep } from './route';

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
  return t('nav.speak', { dist: t(d.key, { n: d.n }), text });
}
