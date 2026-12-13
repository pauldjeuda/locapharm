import { describe, expect, it } from 'vitest';
import { detentAt, detentPositions, nearest, rubberBand, stepDetent, velocity } from './snap';

describe('rubberBand', () => {
  it('identique dans les bornes', () => expect(rubberBand(50, 0, 100)).toBe(50));
  it('résiste au-delà de la borne haute et basse', () => {
    expect(rubberBand(-40, 0, 100)).toBeLessThan(0);
    expect(rubberBand(-40, 0, 100)).toBeGreaterThan(-40);
    expect(rubberBand(160, 0, 100)).toBeGreaterThan(100);
    expect(rubberBand(160, 0, 100)).toBeLessThan(160);
  });
  it('plafonne la dérive', () => expect(rubberBand(-10_000, 0, 100)).toBeGreaterThan(-121));
  it('est monotone', () => expect(rubberBand(-80, 0, 100)).toBeLessThan(rubberBand(-40, 0, 100)));
});

describe('velocity / nearest', () => {
  it('vitesse nulle sans échantillon ou sans durée', () => {
    expect(velocity([])).toBe(0);
    expect(
      velocity([
        { y: 0, t: 5 },
        { y: 10, t: 5 },
      ]),
    ).toBe(0);
  });
  it('px par ms, signée', () => {
    expect(
      velocity([
        { y: 100, t: 0 },
        { y: 50, t: 50 },
      ]),
    ).toBe(-1);
    expect(
      velocity([
        { y: 0, t: 0 },
        { y: 100, t: 100 },
      ]),
    ).toBe(1);
  });
  it('cran le plus proche', () => {
    expect(nearest([0, 300, 600], 340)).toBe(300);
    expect(nearest([0, 300, 600], 460)).toBe(600);
    expect(nearest([0, 300, 600], -50)).toBe(0);
  });
  it('un balayage rapide vers le haut dépasse le cran voisin', () => {
    const y = 600; // aperçu
    const v = -1.2; // px/ms vers le haut
    expect(nearest([0, 300, 600], y + v * 180)).toBe(300);
  });
});

describe('crans', () => {
  it('trois positions ordonnées pour 800 px', () => {
    const p = detentPositions(800);
    expect(p.full).toBe(0);
    expect(p.half).toBeGreaterThan(p.full);
    expect(p.peek).toBeGreaterThan(p.half);
    expect(p.peek).toBe(800 - 300);
  });
  it('petit écran : jamais négatif', () => {
    const p = detentPositions(200);
    expect(p.half).toBeGreaterThanOrEqual(0);
    expect(p.peek).toBeGreaterThanOrEqual(0);
  });
  it('detentAt retrouve le cran', () => {
    const p = detentPositions(800);
    expect(detentAt(p, p.peek + 5)).toBe('peek');
    expect(detentAt(p, p.half - 5)).toBe('half');
    expect(detentAt(p, 3)).toBe('full');
  });
  it('stepDetent borne', () => {
    expect(stepDetent('peek', 'up')).toBe('half');
    expect(stepDetent('half', 'up')).toBe('full');
    expect(stepDetent('full', 'up')).toBe('full');
    expect(stepDetent('peek', 'down')).toBe('peek');
  });
});
