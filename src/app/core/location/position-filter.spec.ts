import { describe, expect, it } from 'vitest';
import { offsetPoint } from '../nav/geom';
import type { GeoPosition } from './location.port';
import { PositionFilter } from './position-filter';

const at = (eastM: number, accuracyM: number, s: number, speedMps: number | null = null): GeoPosition => {
  const [lon, lat] = offsetPoint([9.7, 4.05], 90, eastM);
  return { lon, lat, accuracyM, at: s * 1000, speedMps };
};
const run = (...fixes: GeoPosition[]): boolean[] => {
  const f = new PositionFilter();
  return fixes.map((p) => f.accept(p, p.at));
};

describe('PositionFilter : fausses localisations', () => {
  it('antenne-relais à 800 m juste après une bonne position GPS : écartée', () =>
    expect(run(at(0, 8, 0), at(800, 1500, 20), at(5, 8, 25))).toEqual([true, false, true]));
  it('première position grossière acceptée, remplacée dès que le GPS répond', () =>
    expect(run(at(0, 1500, 0), at(900, 10, 5))).toEqual([true, true]));
  it('GPS perdu longtemps : la position grossière finit par être acceptée', () =>
    expect(run(at(0, 10, 0), at(300, 400, 300))).toEqual([true, true]));
  it('saut impossible isolé : écarté ; confirmé par une seconde position : accepté', () => {
    expect(run(at(0, 8, 0), at(5000, 8, 5), at(10, 8, 10))).toEqual([true, false, true]);
    expect(run(at(0, 8, 0), at(5000, 8, 5), at(5010, 8, 10))).toEqual([true, false, true]);
  });
  it('position plus ancienne que la dernière : écartée', () =>
    expect(run(at(0, 8, 10), at(50, 8, 8))).toEqual([true, false]));
  it('0, 0 et valeurs absurdes : écartées', () => {
    const f = new PositionFilter();
    expect(f.accept({ lat: 0, lon: 0, accuracyM: 5, at: 1 }, 1)).toBe(false);
    expect(f.accept({ lat: NaN, lon: 9, accuracyM: 5, at: 1 }, 1)).toBe(false);
    expect(f.accept({ lat: 95, lon: 9, accuracyM: 5, at: 1 }, 1)).toBe(false);
  });
  it('conduite normale à 50 km/h : rien n’est écarté', () =>
    expect(run(...Array.from({ length: 60 }, (_, i) => at(i * 14, 6 + (i % 5) * 8, i, 14))).every(Boolean)).toBe(true));
});
