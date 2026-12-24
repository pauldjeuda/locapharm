import { describe, expect, it } from 'vitest';
import { followZoom, sliceRoute, turnArrow } from './camera';
import { distM } from './geom';
import { cumulative, type LngLat } from './route';
import { spokenDistance } from './format';
import { maneuverShape } from './maneuver-shape';

const coords: LngLat[] = [
  [9.7, 4.05],
  [9.701, 4.05],
  [9.701, 4.051],
];
const line = { coords, cum: cumulative(coords) };
const total = line.cum[2] as number;

describe('tracé parcouru et prochain virage', () => {
  it('coupe le tracé au point atteint, sans trou ni recouvrement', () => {
    const done = sliceRoute(line, 0, 50);
    const left = sliceRoute(line, 50, Infinity);
    expect(done.at(-1)).toEqual(left[0]);
    expect((cumulative(done).at(-1) as number) + (cumulative(left).at(-1) as number)).toBeCloseTo(total, 3);
  });
  it('rien de parcouru au départ, rien à parcourir au bout', () => {
    expect(sliceRoute(line, 0, 0)).toEqual([]);
    expect(sliceRoute(line, total, Infinity)).toEqual([]);
  });
  it('la flèche passe par le virage', () => {
    const at = line.cum[1] as number;
    const a = turnArrow(line, at);
    expect(a).toContainEqual(coords[1]);
    expect(distM(a[0] as LngLat, coords[1] as LngLat)).toBeCloseTo(22, 0);
    expect(turnArrow(line, 0)).toEqual([]);
    expect(turnArrow(line, total)).toEqual([]);
  });
  it('le zoom se rapproche avant un virage, même à vive allure', () => {
    expect(followZoom(20, 80)).toBeGreaterThan(followZoom(20, 800));
    expect(followZoom(20)).toBeLessThan(followZoom(1));
  });
  it('le zoom ne saute jamais quand la vitesse ou la distance varient un peu', () => {
    for (let v = 0; v < 30; v += 0.1) expect(Math.abs(followZoom(v + 0.1) - followZoom(v))).toBeLessThan(0.02);
    for (let d = 0; d < 300; d++) expect(Math.abs(followZoom(10, d + 1) - followZoom(10, d))).toBeLessThan(0.03);
  });
});

describe('pictogrammes', () => {
  it('gauche = miroir de droite ; le rond-point et l’arrivée ne sont jamais inversés', () => {
    expect(maneuverShape({ kind: 'turn', side: 'left' })).toEqual({ shape: 'turn', mirrored: true });
    expect(maneuverShape({ kind: 'turn', side: 'right' })).toEqual({ shape: 'turn', mirrored: false });
    expect(maneuverShape({ kind: 'turn', side: 'uturn' }).shape).toBe('uturn');
    expect(maneuverShape({ kind: 'roundabout', side: 'left' }).mirrored).toBe(false);
    expect(maneuverShape({ kind: 'arrive', side: 'left' })).toEqual({ shape: 'arrive', mirrored: false });
  });
});

describe('distance parlée', () => {
  it.each([
    [148, 'km', 'fr', 'nav.voiceM', '150'],
    [1110, 'km', 'fr', 'nav.voiceKm1', '1,1'],
    [2400, 'km', 'fr', 'nav.voiceKm', '2,4'],
    [1000, 'km', 'en', 'nav.voiceKm1', '1'],
    [1500, 'km', 'en', 'nav.voiceKm', '1.5'],
    [100, 'mi', 'en', 'nav.voiceFt', '330'],
  ] as const)('%d m (%s, %s)', (m, u, l, key, n) => expect(spokenDistance(m, u, l)).toEqual({ key, n }));
});
