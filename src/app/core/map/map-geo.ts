import type { Feature, FeatureCollection, Point, Polygon } from 'geojson';
import type { ListItem } from '../proximity/select';

/** Fonctions pures de la carte : GeoJSON des pharmacies, cercle de précision, style sombre dérivé. */
export type PinKind = 'garde' | 'ouverte' | 'fermee' | 'a_confirmer';

export function pharmaciesGeoJson(
  items: readonly ListItem[],
): FeatureCollection<Point, { id: string; kind: PinKind; name: string }> {
  return {
    type: 'FeatureCollection',
    features: items.map((i): Feature<Point, { id: string; kind: PinKind; name: string }> => ({
      type: 'Feature',
      id: i.p.lpId,
      properties: { id: i.p.lpId, kind: i.status.kind, name: i.p.name },
      geometry: { type: 'Point', coordinates: [i.p.lon, i.p.lat] },
    })),
  };
}

/** Disque de précision autour d'un point (rayon en mètres), approximé par un polygone. */
export function circlePolygon(lat: number, lon: number, radiusM: number, steps = 48): Feature<Polygon> {
  const coords: [number, number][] = [];
  const dLat = radiusM / 111_320;
  const dLon = radiusM / (111_320 * Math.cos((lat * Math.PI) / 180));
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * 2 * Math.PI;
    coords.push([lon + dLon * Math.cos(a), lat + dLat * Math.sin(a)]);
  }
  return { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [coords] } };
}

type Rgb = [number, number, number];

function parseColor(c: string): { rgb: Rgb; a: number } | null {
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(c.trim());
  if (hex) {
    let h = hex[1] as string;
    if (h.length === 3) h = [...h].map((x) => x + x).join('');
    return { rgb: [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)], a: 1 };
  }
  const m = /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.]+)\s*)?\)$/i.exec(c.trim());
  if (m) return { rgb: [Number(m[1]), Number(m[2]), Number(m[3])], a: m[4] === undefined ? 1 : Number(m[4]) };
  const hsl = /^hsla?\(\s*([\d.]+)\s*,\s*([\d.]+)%\s*,\s*([\d.]+)%\s*(?:,\s*([\d.]+)\s*)?\)$/i.exec(c.trim());
  if (hsl) {
    const [h, s, l] = [Number(hsl[1]) / 360, Number(hsl[2]) / 100, Number(hsl[3]) / 100];
    const f = (n: number): number => {
      const k = (n + h * 12) % 12;
      return l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    };
    return {
      rgb: [Math.round(f(0) * 255), Math.round(f(8) * 255), Math.round(f(4) * 255)],
      a: hsl[4] === undefined ? 1 : Number(hsl[4]),
    };
  }
  return null;
}

/** Inverse la luminosité d'une couleur en conservant la teinte : clair → sombre, sombre → clair. */
export function darkenColor(c: string): string {
  const p = parseColor(c);
  if (!p) return c;
  const [r, g, b] = p.rgb.map((v) => v / 255) as Rgb;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  let h = 0;
  if (d !== 0) h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h = (h * 60 + 360) % 360;
  const nl = Math.min(0.9, Math.max(0.08, 1 - l * 0.92));
  return `hsla(${Math.round(h)}, ${Math.round(s * 60)}%, ${Math.round(nl * 100)}%, ${p.a})`;
}

type Json = null | boolean | number | string | Json[] | { [k: string]: Json };

function darkenValue(v: Json): Json {
  if (typeof v === 'string') return darkenColor(v);
  if (Array.isArray(v)) return v.map(darkenValue);
  if (v && typeof v === 'object')
    return Object.fromEntries(
      Object.entries(v).map(([k, x]) => [
        k,
        k === 'stops'
          ? (x as Json[]).map((s) => (Array.isArray(s) ? [s[0] as Json, darkenValue(s[1] as Json)] : s))
          : darkenValue(x),
      ]),
    );
  return v;
}

/** Style sombre dérivé d'un style clair (OpenFreeMap n'en fournit pas) : seules les propriétés `*-color` changent. */
export function deriveDarkStyle<T extends { layers: { paint?: Record<string, unknown> }[] }>(style: T): T {
  const copy = structuredClone(style);
  for (const layer of copy.layers) {
    if (!layer.paint) continue;
    for (const [k, v] of Object.entries(layer.paint)) {
      if (k.endsWith('-color')) layer.paint[k] = darkenValue(v as Json);
    }
  }
  return copy;
}
