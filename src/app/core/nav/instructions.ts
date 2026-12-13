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
      return step.exit ? { key: 'nav.m.roundabout', params: { exit: step.exit } } : { key: 'nav.m.roundaboutNoExit' };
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

/** Rotation (degrés) de la flèche « haut » du sprite pour représenter la manœuvre. */
export function arrowRotation(step: RouteStep): number {
  const by: Record<string, number> = {
    straight: 0,
    slight_right: 45,
    right: 90,
    sharp_right: 135,
    uturn: 180,
    sharp_left: -135,
    left: -90,
    slight_left: -45,
  };
  return by[step.side] ?? 0;
}

export const maneuverIcon = (step: RouteStep): string =>
  step.kind === 'arrive' ? 'location' : step.kind === 'roundabout' ? 'sync-outline' : 'arrow-up';
