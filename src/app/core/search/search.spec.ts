import { describe, expect, it } from 'vitest';
import type { Pharmacy } from '../models/types';
import { normalize, withinOneEdit } from './normalize';
import { SearchIndex } from './search';

const mk = (id: string, name: string, extra: Partial<Pharmacy> = {}): Pharmacy => ({
  lpId: id,
  refs: {},
  name,
  aliases: [],
  lat: 4,
  lon: 9.7,
  phones: [],
  city: 'douala',
  sources: [],
  ...extra,
});
const data = [
  mk('1', 'Pharmacie du Centre', { quartier: 'Akwa', landmark: 'face Marché Central' }),
  mk('2', 'Pharmacie des Palmiers', { quartier: 'Bonanjo' }),
  mk('3', 'Grande Pharmacie de l’Avenue', { quartier: 'Bonapriso', aliases: ['Ph. Avenue'] }),
  mk('4', 'Pharmacie Saint-Paul', { quartier: 'Bonapriso' }),
  mk('5', 'Pharmacie Nouvelle de Deido', { quartier: 'Deïdo' }),
];
const idx = new SearchIndex(data);
const ids = (q: string): string[] => idx.search(q).hits.map((h) => h.p.lpId);

describe('normalize', () => {
  it.each([
    ['Pharmacie Deïdo', 'pharmacie deido'],
    ['  Saint-Paul  ', 'saint paul'],
    ['Ph. Avenue', 'pharmacie avenue'],
    ['ÉCOLE', 'ecole'],
    ["L'Avenue", 'l avenue'],
  ])('%s → %s', (i, o) => expect(normalize(i)).toBe(o));
});

describe('withinOneEdit', () => {
  it.each([
    ['palmiers', 'palmier', true],
    ['palmiers', 'palmiars', true],
    ['palmiers', 'plamiers', true],
    ['palmiers', 'palmieers', true],
    ['palmiers', 'palmiaaa', false],
    ['abc', 'abcde', false],
  ] as const)('%s ~ %s = %s', (a, b, r) => expect(withinOneEdit(a, b)).toBe(r));
});

describe('SearchIndex', () => {
  it('préfixe du nom avant tout', () => expect(ids('pharmacie du')[0]).toBe('1'));
  it('un mot du nom', () => expect(ids('palmiers')).toEqual(['2']));
  it('sans accents', () => expect(ids('deido')).toEqual(['5']));
  it('quartier', () => expect(ids('bonapriso').sort()).toEqual(['3', '4']));
  it('repère', () => expect(ids('marche')).toEqual(['1']));
  it('alias', () => expect(ids('ph avenue')).toContain('3'));
  it('une faute tolérée (≥ 4 lettres)', () => expect(ids('palmiars')).toEqual(['2']));
  it('pas de tolérance sous 4 lettres', () => expect(ids('pxl')).toEqual([]));
  it('tous les mots doivent correspondre', () => expect(ids('pharmacie akwa')).toEqual(['1']));
  it('requête vide', () => expect(idx.search('  ').total).toBe(0));
  it('rien trouvé', () => expect(idx.search('zzzzzz').total).toBe(0));
  it('quartiers réels de la ville', () =>
    expect(idx.quartiers('douala')).toEqual(['Akwa', 'Bonanjo', 'Bonapriso', 'Deïdo']));
  it('pagination 30', () => {
    const many = new SearchIndex(Array.from({ length: 70 }, (_, i) => mk(String(i), `Pharmacie ${i}`)));
    const p0 = many.search('pharmacie', 0);
    expect(p0.hits).toHaveLength(30);
    expect(p0.hasMore).toBe(true);
    expect(many.search('pharmacie', 2).hits).toHaveLength(10);
    expect(many.search('pharmacie', 2).hasMore).toBe(false);
  });
  it('p95 < 16 ms sur 2 000 fiches', () => {
    const words = ['Soleil', 'Centre', 'Palmiers', 'Avenue', 'Rail', 'Wouri', 'Cathédrale', 'Espoir'];
    const big = new SearchIndex(
      Array.from({ length: 2000 }, (_, i) =>
        mk(String(i), `Pharmacie ${words[i % 8]} ${i}`, { quartier: words[(i * 3) % 8] }),
      ),
    );
    const times: number[] = [];
    for (let i = 0; i < 100; i++) {
      const t0 = performance.now();
      big.search(['pharm', 'palmiers', 'cathedrale', 'avenu', 'soleil 12'][i % 5] as string);
      times.push(performance.now() - t0);
    }
    times.sort((a, b) => a - b);
    expect(times[94] as number).toBeLessThan(16);
  });
});
