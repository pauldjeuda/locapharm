import type { RouteStep } from './route';

export type ManeuverShape =
  'straight' | 'slight' | 'turn' | 'sharp' | 'uturn' | 'roundabout' | 'fork' | 'merge' | 'arrive' | 'depart';

/** Dessin de la manœuvre et sens : les virages à gauche sont le miroir des virages à droite. */
export function maneuverShape(step: Pick<RouteStep, 'kind' | 'side'>): { shape: ManeuverShape; mirrored: boolean } {
  const mirrored = step.side.includes('left') || step.side === 'uturn' || step.kind === 'uturn';
  switch (step.kind) {
    case 'arrive':
      return { shape: 'arrive', mirrored: false };
    case 'depart':
      return { shape: 'depart', mirrored: false };
    case 'roundabout':
      return { shape: 'roundabout', mirrored: false };
    case 'roundaboutExit':
      return { shape: 'slight', mirrored: false };
    case 'uturn':
      return { shape: 'uturn', mirrored: true };
    case 'merge':
      return { shape: 'merge', mirrored };
    case 'fork':
      return step.side === 'straight' ? { shape: 'straight', mirrored: false } : { shape: 'fork', mirrored };
    default: {
      if (step.side === 'uturn') return { shape: 'uturn', mirrored: true };
      if (step.side === 'straight') return { shape: 'straight', mirrored: false };
      return {
        shape: step.side.startsWith('slight') ? 'slight' : step.side.startsWith('sharp') ? 'sharp' : 'turn',
        mirrored,
      };
    }
  }
}
