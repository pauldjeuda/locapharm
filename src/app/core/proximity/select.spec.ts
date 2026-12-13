import { describe, expect, it } from 'vitest';
import { PharmacyIndex } from '../geo/pharmacy-index';
import type { Coverage, Duty, Pharmacy } from '../models/types';
import { OsmHoursEvaluator } from '../status/hours';
import { DEFAULT_FILTERS, filterCount, is24h, selectNearby, type Filters, type StatusContext } from './select';

const mk = (id: string, dLat: number, over: Partial<Pharmacy> = {}): Pharmacy => ({
  lpId: id,
  refs: {},
  name: `Pharmacie ${id}`,
  aliases: [],
  lat: 4.05 + dLat,
  lon: 9.7,
  phones: ['+237233421588'],
  city: 'douala',
  openingHours: 'Mo-Su 08:00-20:00',
  sources: [],
  ...over,
});
// 0,009° ≈ 1 km
const P = [
  mk('A', 0.0045),
  mk('B', 0.018),
  mk('C', 0.027, { phones: [] }),
  mk('D', 0.036, { openingHours: '24/7' }),
  mk('E', 0.09, { openingHours: 'Mo-Su 22:00-23:00' }),
  mk('F', 0.5, { openingHours: undefined }),
];
const index = new PharmacyIndex(P);
const origin = { lat: 4.05, lon: 9.7 };
const NOW = Date.parse('2026-12-15T12:00:00+01:00');
const coverage: Coverage = {
  id: 'C1',
  city: 'douala',
  start: '2026-12-14T08:00:00+01:00',
  end: '2026-12-21T08:00:00+01:00',
  source: { name: 'Fixture de test', authorization: 'test', retrievedAt: '2026-12-13' },
};
const ctx = (duties: Duty[] = [], cov: Coverage[] = duties.length ? [coverage] : []): StatusContext => ({
  coverages: cov,
  duties,
  hours: new OsmHoursEvaluator(),
  isHoliday: () => false,
});
const f = (over: Partial<Filters> = {}): Filters => ({ ...DEFAULT_FILTERS, ...over });
const ids = (r: { items: { p: Pharmacy }[] }): string[] => r.items.map((i) => i.p.lpId);

describe('selectNearby', () => {
  it('rayon par défaut 5 km, triés par distance', () => {
    const r = selectNearby(index, origin, NOW, ctx(), f());
    expect(ids(r)).toEqual(['A', 'B', 'C', 'D']);
    expect(r.total).toBe(4);
  });
  it('rayon 1 km', () => expect(ids(selectNearby(index, origin, NOW, ctx(), f({ radiusKm: 1 })))).toEqual(['A']));
  it('rayon 20 km inclut E et exclut F (55 km)', () => {
    expect(ids(selectNearby(index, origin, NOW, ctx(), f({ radiusKm: 20 })))).toEqual(['A', 'B', 'C', 'D', 'E']);
  });
  it('« avec téléphone » masque C', () =>
    expect(ids(selectNearby(index, origin, NOW, ctx(), f({ withPhone: true })))).toEqual(['A', 'B', 'D']));
  it('tri par nom', () => {
    const r = selectNearby(index, origin, NOW, ctx(), f({ sort: 'name' }));
    expect(ids(r)).toEqual(['A', 'B', 'C', 'D']);
  });
  it('filtre De garde : seules les gardes', () => {
    const r = selectNearby(index, origin, NOW, ctx([{ coverageId: 'C1', lpId: 'B' }]), f({ statuses: ['garde'] }));
    expect(ids(r)).toEqual(['B']);
    expect(r.items[0]?.status.kind).toBe('garde');
  });
  it('filtre Ouvertes : ouvertes et de garde', () => {
    const r = selectNearby(
      index,
      origin,
      NOW,
      ctx([{ coverageId: 'C1', lpId: 'B' }]),
      f({ statuses: ['ouverte'], radiusKm: 20 }),
    );
    expect(ids(r)).toEqual(['A', 'B', 'C', 'D']); // E fermée à 12:00
  });
  it('filtre 24h/24', () =>
    expect(ids(selectNearby(index, origin, NOW, ctx(), f({ statuses: ['h24'] })))).toEqual(['D']));
  it('combinaison OU garde + 24h', () => {
    const r = selectNearby(
      index,
      origin,
      NOW,
      ctx([{ coverageId: 'C1', lpId: 'A' }]),
      f({ statuses: ['garde', 'h24'] }),
    );
    expect(ids(r)).toEqual(['A', 'D']);
  });
  it('N exact = nombre de résultats filtrés', () => {
    const r = selectNearby(index, origin, NOW, ctx(), f({ statuses: ['ouverte'], withPhone: true }));
    expect(r.total).toBe(r.items.length);
    expect(r.total).toBe(3);
  });
  it('garde vide dans le rayon → gardes hors rayon signalées', () => {
    const r = selectNearby(
      index,
      origin,
      NOW,
      ctx([{ coverageId: 'C1', lpId: 'E' }]),
      f({ statuses: ['garde'], radiusKm: 5 }),
    );
    expect(r.items).toEqual([]);
    expect(ids({ items: r.outOfRadius })).toEqual(['E']);
  });
  it('aucune garde connue : pas de repli inventé', () => {
    const r = selectNearby(index, origin, NOW, ctx(), f({ statuses: ['garde'] }));
    expect(r.items).toEqual([]);
    expect(r.outOfRadius).toEqual([]);
  });
  it('fermée définitivement jamais listée', () => {
    const idx2 = new PharmacyIndex([mk('Z', 0.001, { closedPermanently: true })]);
    expect(selectNearby(idx2, origin, NOW, ctx(), f()).items).toEqual([]);
  });
  it('autre rive signalée', () => {
    const idx3 = new PharmacyIndex([mk('L', 0.001, { bank: 'left' }), mk('R', 0.02, { bank: 'right' })]);
    const r = selectNearby(idx3, origin, NOW, ctx(), f());
    expect(r.items.find((i) => i.p.lpId === 'R')?.otherBank).toBe(true);
    expect(r.items.find((i) => i.p.lpId === 'L')?.otherBank).toBe(false);
  });
  it('index vide', () => expect(selectNearby(new PharmacyIndex([]), origin, NOW, ctx(), f()).total).toBe(0));
});

describe('divers', () => {
  it('is24h', () => {
    expect(is24h('24/7')).toBe(true);
    expect(is24h('Mo-Su 00:00-24:00')).toBe(true);
    expect(is24h('Mo-Fr 00:00-24:00')).toBe(false);
    expect(is24h(undefined)).toBe(false);
  });
  it('filterCount', () => {
    expect(filterCount(DEFAULT_FILTERS)).toBe(0);
    expect(filterCount(f({ radiusKm: 10, statuses: ['garde', 'h24'], withPhone: true, sort: 'name' }))).toBe(5);
  });
  it('p95 < 16 ms sur 2 000 fiches', () => {
    const big = new PharmacyIndex(
      Array.from({ length: 2000 }, (_, i) =>
        mk(String(i), (i % 50) * 0.002 - 0.05, { lon: 9.7 + (Math.floor(i / 50) - 20) * 0.002 }),
      ),
    );
    const t: number[] = [];
    for (let i = 0; i < 60; i++) {
      const t0 = performance.now();
      selectNearby(big, origin, NOW, ctx([{ coverageId: 'C1', lpId: '7' }]), f({ radiusKm: 10 }));
      t.push(performance.now() - t0);
    }
    t.sort((a, b) => a - b);
    // Budget produit : 16 ms. Les exécuteurs partagés de CI sont jusqu'à 2 à 3 fois plus lents et bruités : budget élargi.
    const budget = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env?.['CI']
      ? 40
      : 16;
    expect(t[56] as number).toBeLessThan(budget);
  });
});
