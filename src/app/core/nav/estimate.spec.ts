import { describe, expect, it } from 'vitest';
import { congestion, durationFactor, remainingSeconds, ROAD_DETOUR, straightDurationS } from './estimate';
import { etaClock, splitDuration } from './format';
import { cumulative, straightLine, type LngLat, type Route } from './route';

// Heures locales du Cameroun (UTC+1)
const at = (h: number, m = 0): number => Date.UTC(2026, 0, 14, h - 1, m);

describe('congestion selon l’heure locale', () => {
  it.each([
    [7, 0, 1.7],
    [12, 0, 1.35],
    [17, 30, 1.7],
    [23, 0, 1.05],
    [3, 0, 1.05],
  ])('%i h %i → %f', (h, m, c) => expect(congestion(at(h, m))).toBe(c));
  it('la marche n’est jamais corrigée ; la moto subit moins que la voiture', () => {
    expect(durationFactor('foot', at(8))).toBe(1);
    expect(durationFactor('moto', at(8))).toBeLessThan(durationFactor('car', at(8)));
    expect(durationFactor('car', at(8))).toBeGreaterThan(durationFactor('car', at(12)));
    expect(durationFactor('car', at(12))).toBeGreaterThan(durationFactor('car', at(23)));
  });
});

describe('ligne droite (aucun itinéraire joignable)', () => {
  it('tient compte du détour des rues : plus long que la ligne droite à vitesse libre', () => {
    const d = 1000;
    expect(straightDurationS(d, 'foot', at(12))).toBeCloseTo((d * ROAD_DETOUR) / 1.39, 5);
    expect(straightDurationS(d, 'car', at(8))).toBeGreaterThan(straightDurationS(d, 'car', at(12)));
  });
  it('reste annoncée comme estimée', () => {
    expect(straightLine([9.7, 4.05], [9.71, 4.06], 'car', at(12)).estimated).toBe(true);
  });
});

describe('temps restant par tronçons', () => {
  const coords: LngLat[] = [
    [9.7, 4.05],
    [9.71, 4.05],
    [9.72, 4.05],
  ];
  const cum = cumulative(coords);
  const total = cum[2] as number;
  const half = cum[1] as number;
  const step = (kind: 'depart' | 'turn' | 'arrive', i: number, durationS: number) => ({
    kind,
    side: 'straight' as const,
    name: '',
    distanceM: 0,
    durationS,
    at: coords[i] as LngLat,
    startIndex: i,
    startAlongM: cum[i] as number,
  });
  // Premier tronçon lent (300 s), second rapide (100 s), de même longueur
  const route: Route = {
    id: 't',
    mode: 'car',
    coords,
    cum,
    distanceM: total,
    durationS: 400,
    steps: [step('depart', 0, 300), step('turn', 1, 100), step('arrive', 2, 0)],
    via: '',
    estimated: true,
  };
  it('au départ : durée totale', () => expect(remainingSeconds(route, 0)).toBeCloseTo(400, 3));
  it('à l’arrivée : zéro', () => expect(remainingSeconds(route, total)).toBeCloseTo(0, 3));
  it('à mi-parcours : seul reste le tronçon rapide (≠ la moitié du temps)', () =>
    expect(remainingSeconds(route, half)).toBeCloseTo(100, 3));
  it('au milieu du tronçon lent : moitié de 300 s + tronçon rapide', () =>
    expect(remainingSeconds(route, half / 2)).toBeCloseTo(250, 3));
  it('décroît toujours', () => {
    let prev = Infinity;
    for (let a = 0; a <= total; a += total / 20) {
      const r = remainingSeconds(route, a);
      expect(r).toBeLessThanOrEqual(prev + 1e-9);
      prev = r;
    }
  });
  it('sans durées par tronçon : au prorata de la distance', () => {
    const flat = { ...route, steps: route.steps.map((s) => ({ ...s, durationS: 0 })) };
    expect(remainingSeconds(flat, half)).toBeCloseTo(200, 3);
  });
});

describe('heure d’arrivée cohérente avec la durée affichée', () => {
  it('« 5 min » à 12:00:40 → arrivée 12:05, même pour 4 min 31 s', () => {
    expect(splitDuration(271)).toEqual({ h: 0, m: 5 });
    expect(etaClock(at(12, 0) + 40_000, 271)).toBe('12:05');
  });
  it('au moins une minute', () => expect(etaClock(at(12, 0), 5)).toBe('12:01'));
  it('passe minuit à l’heure du Cameroun', () => expect(etaClock(at(23, 58), 600)).toBe('00:08'));
});
