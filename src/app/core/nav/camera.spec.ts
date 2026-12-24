import { describe, expect, it } from 'vitest';
import { SmoothPose, followZoom, sliceRoute, turnArrow } from './camera';
import { angleDiff, distM } from './geom';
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

describe('SmoothPose', () => {
  it('avance régulièrement entre deux positions au lieu de sauter', () => {
    const s = new SmoothPose();
    s.set({ lon: 9.7, lat: 4.05, bearing: 90 }, 0);
    s.set({ lon: 9.7001, lat: 4.05, bearing: 90 }, 1000);
    expect(s.at(1000).lon).toBeCloseTo(9.7, 7);
    expect(s.at(1500).lon).toBeCloseTo(9.70005, 7);
    expect(s.at(2000).lon).toBeCloseTo(9.7001, 7);
    expect(s.settled(1500)).toBe(false);
    expect(s.settled(2000)).toBe(true);
  });
  it('la boussole ne modifie pas la vitesse du repère', () => {
    const s = new SmoothPose();
    s.set({ lon: 9.7, lat: 4.05, bearing: 0 }, 0);
    s.set({ lon: 9.7001, lat: 4.05, bearing: 0 }, 1000);
    s.set({ lon: 9.7001, lat: 4.05, bearing: 40 }, 1200);
    s.set({ lon: 9.7001, lat: 4.05, bearing: 60 }, 1400);
    expect(s.at(1500).lon).toBeCloseTo(9.70005, 7);
  });
  it('tourne par le plus court chemin (350° vers 10°)', () => {
    const s = new SmoothPose();
    s.set({ lon: 9.7, lat: 4.05, bearing: 350 }, 0);
    s.set({ lon: 9.7, lat: 4.05, bearing: 10 }, 1000);
    expect(Math.abs(angleDiff(s.at(1175).bearing, 0))).toBeLessThan(1);
  });
  it('correction de plus de 300 m : pas de traversée de la ville', () => {
    const s = new SmoothPose();
    s.set({ lon: 9.7, lat: 4.05, bearing: 0 }, 0);
    s.set({ lon: 9.75, lat: 4.05, bearing: 0 }, 1000);
    expect(s.at(1001).lon).toBeCloseTo(9.75, 7);
  });
});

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
