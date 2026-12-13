import type { Map as MlMap } from 'maplibre-gl';
import type { LngLat } from '../../core/nav/route';

export const lineCollection = (c: readonly LngLat[]): GeoJSON.FeatureCollection => ({
  type: 'FeatureCollection',
  features:
    c.length > 1
      ? [{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: c as LngLat[] } }]
      : [],
});

/** Sources et couches de l'itinéraire ; renvoie false si elles existent déjà (changement de style). */
export function addRouteLayers(map: MlMap): boolean {
  if (map.getSource('route')) return false;
  map.addSource('route', { type: 'geojson', data: lineCollection([]) });
  map.addSource('alts', { type: 'geojson', data: lineCollection([]) });
  map.addSource('accuracy', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
  map.addLayer({
    id: 'accuracy',
    type: 'fill',
    source: 'accuracy',
    paint: { 'fill-color': '#C8F000', 'fill-opacity': 0.18 },
  });
  map.addLayer({
    id: 'alts',
    type: 'line',
    source: 'alts',
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': '#FFFFFF', 'line-width': 6, 'line-opacity': 0.9 },
  });
  map.addLayer({
    id: 'route-casing',
    type: 'line',
    source: 'route',
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': '#FFFFFF', 'line-width': 12 },
  });
  map.addLayer({
    id: 'route',
    type: 'line',
    source: 'route',
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': '#C8F000', 'line-width': 7 },
  });
  return true;
}

export function destinationElement(): HTMLElement {
  const el = document.createElement('div');
  el.setAttribute('role', 'img');
  el.style.cssText = 'width:36px;height:44px;display:flex;align-items:flex-start;justify-content:center';
  el.innerHTML =
    '<svg viewBox="0 0 64 64" width="36" height="44" aria-hidden="true"><path d="M32 3C19.3 3 9 13.2 9 25.8 9 42.6 32 61 32 61s23-18.4 23-35.2C55 13.2 44.7 3 32 3Z" fill="#3F5A36"/><path d="M28 14h8v9h9v8h-9v9h-8v-9h-9v-8h9z" fill="#C8F000"/></svg>';
  return el;
}

export function userElement(): HTMLElement {
  const el = document.createElement('div');
  el.setAttribute('role', 'img');
  el.setAttribute('aria-label', 'Position');
  el.style.cssText = 'width:64px;height:64px;position:relative';
  el.innerHTML =
    '<div data-cone style="position:absolute;left:12px;top:-14px;width:40px;height:44px;background:linear-gradient(to top,rgba(200,240,0,.55),rgba(200,240,0,0));clip-path:polygon(50% 100%,0 0,100% 0);transform-origin:50% 100%"></div><div style="position:absolute;left:22px;top:22px;width:20px;height:20px;border-radius:9999px;background:#C8F000;border:4px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.25),inset 0 0 0 3px #0F1110"></div>';
  return el;
}
