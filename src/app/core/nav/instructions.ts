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
