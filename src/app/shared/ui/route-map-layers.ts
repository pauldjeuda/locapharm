import type { LngLatBoundsLike, Map as MlMap } from 'maplibre-gl';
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
    id: 'alts-casing',
    type: 'line',
    source: 'alts',
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': '#B9C1C4', 'line-width': 9, 'line-opacity': 0.8 },
  });
  map.addLayer({
    id: 'alts',
    type: 'line',
    source: 'alts',
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': '#FFFFFF', 'line-width': 5.5 },
  });
  map.addLayer({
    id: 'route-casing',
    type: 'line',
    source: 'route',
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': '#FFFFFF', 'line-width': 13 },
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

export const followZoom = (speedMps: number): number =>
  speedMps > 14 ? 15.5 : speedMps > 6 ? 16.3 : speedMps > 2 ? 17 : 17.5;

/** Cône de cap : en mode suivi la carte tourne avec le cap, le cône pointe donc vers le haut de l'écran. */
export function updateCone(cone: HTMLElement | undefined, headingDeg: number | null, follow: boolean): void {
  if (!cone) return;
  cone.style.display = headingDeg === null ? 'none' : 'block';
  cone.style.transform = `rotate(${follow ? 0 : (headingDeg ?? 0)}deg)`;
}

/** Cadrage à plat puis inclinaison : fitBounds avec un pitch décale le tracé hors de la zone visible. */
export function fitCamera(
  map: MlMap,
  ml: typeof import('maplibre-gl'),
  pts: readonly LngLat[],
  padding: { top: number; bottom: number; left: number; right: number },
  tilt: number,
) {
  const first = pts[0] as LngLat;
  const b = pts.reduce((bb, p) => bb.extend(p), new ml.LngLatBounds(first, first));
  const cam = map.cameraForBounds(b as LngLatBoundsLike, { padding, maxZoom: 17, bearing: 0 });
  if (!cam?.center) return null;
  return { center: cam.center, zoom: Math.max(1, (cam.zoom ?? 14) - (tilt > 0 ? 0.4 : 0)), pitch: tilt, bearing: 0 };
}

/** Attribution réduite à l'icône ⓘ (obligation de licence conservée, texte déplié sur appui). */
export function collapseAttribution(host: HTMLElement): void {
  const el = host.querySelector('.maplibregl-ctrl-attrib');
  el?.classList.remove('maplibregl-compact-show');
  el?.removeAttribute('open');
}
