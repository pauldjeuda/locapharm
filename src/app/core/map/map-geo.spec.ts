import { describe, expect, it } from 'vitest';
import { haversineM } from '../geo/geo';
import type { ListItem } from '../proximity/select';
import { fx } from '../testing/fixtures';
import { circlePolygon, darkenColor, deriveDarkStyle, pharmaciesGeoJson } from './map-geo';

describe('pharmaciesGeoJson', () => {
  it('une entité par pharmacie, avec statut et ordre lon/lat', () => {
    const items: ListItem[] = [
      {
        p: fx('A', { lat: 4.1, lon: 9.8 }),
        distanceM: 10,
        otherBank: false,
        status: { kind: 'garde', until: 1, source: 's', retrievedAt: 'x' },
      },
    ];
    const fc = pharmaciesGeoJson(items);
    expect(fc.features[0]?.geometry.coordinates).toEqual([9.8, 4.1]);
    expect(fc.features[0]?.properties.kind).toBe('garde');
    expect(fc.features[0]?.id).toBe(items[0]?.p.lpId);
  });
  it('vide', () => expect(pharmaciesGeoJson([]).features).toEqual([]));
});

describe('circlePolygon', () => {
  it('polygone fermé dont les points sont au rayon demandé', () => {
    const f = circlePolygon(4.05, 9.7, 200);
    const ring = f.geometry.coordinates[0] as [number, number][];
    expect(ring[0]).toEqual(ring[ring.length - 1]);
    for (const [lon, lat] of ring) expect(haversineM(4.05, 9.7, lat, lon)).toBeGreaterThan(195);
    for (const [lon, lat] of ring) expect(haversineM(4.05, 9.7, lat, lon)).toBeLessThan(205);
  });
});

describe('style sombre dérivé', () => {
  it('inverse la luminosité', () => {
    expect(darkenColor('#ffffff')).toMatch(/hsla\(\d+, 0%, 8%, 1\)/);
    expect(darkenColor('#000000')).toMatch(/hsla\(\d+, 0%, 9\d%?|90%/);
  });
  it('conserve l’alpha et ignore ce qui n’est pas une couleur', () => {
    expect(darkenColor('rgba(255,255,255,0.5)')).toMatch(/, 0\.5\)$/);
    expect(darkenColor('transparent')).toBe('transparent');
  });
  it('ne change que les propriétés *-color', () => {
    const style = {
      version: 8,
      layers: [
        { id: 'bg', paint: { 'background-color': '#eeeeee', 'fill-opacity': 0.5 } },
        {
          id: 'l',
          paint: {
            'line-color': {
              stops: [
                [5, '#ffffff'],
                [10, '#cccccc'],
              ],
            },
          },
        },
      ],
    };
    const dark = deriveDarkStyle(style);
    expect(dark.layers[0]?.paint?.['background-color']).not.toBe('#eeeeee');
    expect(dark.layers[0]?.paint?.['fill-opacity']).toBe(0.5);
    expect(style.layers[0]?.paint?.['background-color']).toBe('#eeeeee'); // original intact
    expect(JSON.stringify(dark.layers[1]?.paint)).toContain('hsla');
  });
});
