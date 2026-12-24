import { describe, expect, it } from 'vitest';
import { cityAt, formatDistance, haversineM, inBounds } from './geo';

describe('haversineM', () => {
  it('0 pour le même point', () => expect(haversineM(4.05, 9.7, 4.05, 9.7)).toBe(0));
  it('Douala–Yaoundé ≈ 200 km', () => {
    const d = haversineM(4.0511, 9.7679, 3.848, 11.5021) / 1000;
    expect(d).toBeGreaterThan(190);
    expect(d).toBeLessThan(205);
  });
  it('1 degré de latitude à l’équateur : 110,574 km sur l’ellipsoïde (111,195 sur une sphère)', () => {
    expect(haversineM(0, 0, 1, 0) / 1000).toBeCloseTo(110.574, 2);
  });
  it('symétrique', () => {
    expect(haversineM(4, 9.7, 3.9, 9.8)).toBeCloseTo(haversineM(3.9, 9.8, 4, 9.7), 6);
  });
});

describe('cityAt / inBounds', () => {
  it('centre de Douala', () => expect(cityAt(4.05, 9.76)).toBe('douala'));
  it('centre de Yaoundé', () => expect(cityAt(3.85, 11.5)).toBe('yaounde'));
  it('Paris : hors zones', () => expect(cityAt(48.85, 2.35)).toBeNull());
  it('Garoua : hors zones du lancement', () => expect(cityAt(9.3, 13.4)).toBeNull());
  it('emprise', () => {
    expect(inBounds('douala', 4.0, 9.7)).toBe(true);
    expect(inBounds('douala', 3.0, 9.7)).toBe(false);
  });
});

describe('formatDistance', () => {
  it.each([
    [45, 'km', 'fr', '50 m'],
    [450, 'km', 'fr', '450 m'],
    [994, 'km', 'fr', '990 m'],
    [999, 'km', 'fr', '1,0 km'],
    [9960, 'km', 'fr', '10 km'],
    [1200, 'km', 'fr', '1,2 km'],
    [1200, 'km', 'en', '1.2 km'],
    [12_400, 'km', 'fr', '12 km'],
    [1609, 'mi', 'en', '1.0 mi'],
    [20, 'mi', 'en', '70 ft'],
  ] as const)('%d m (%s, %s) → %s', (m, u, l, out) => expect(formatDistance(m, u, l)).toBe(out));
});
