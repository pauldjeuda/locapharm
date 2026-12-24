import type { GeoJSONSource, LngLatBoundsLike, Map as MlMap, Marker } from 'maplibre-gl';
import { circlePolygon } from '../../core/map/map-geo';
import { bearingDeg } from '../../core/nav/geom';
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
  map.addSource('join', { type: 'geojson', data: lineCollection([]) });
  map.addSource('done', { type: 'geojson', data: lineCollection([]) });
  map.addSource('turn', { type: 'geojson', data: lineCollection([]) });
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
    id: 'join',
    type: 'line',
    source: 'join',
    layout: { 'line-cap': 'round' },
    paint: { 'line-color': '#7C868B', 'line-width': 6, 'line-dasharray': [0, 1.8] },
  });
  // Partie déjà parcourue, sous le tracé restant.
  map.addLayer({
    id: 'done',
    type: 'line',
    source: 'done',
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': '#9AA3A8', 'line-width': 7, 'line-opacity': 0.75 },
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
  // Prochain virage : trait blanc bordé de noir et pointe, par-dessus le tracé.
  map.addImage('turn-tip', turnTip(), { pixelRatio: 2 });
  for (const [id, color, width] of [
    ['turn-casing', '#0F1110', 9],
    ['turn', '#FFFFFF', 5],
  ] as const)
    map.addLayer({
      id,
      type: 'line',
      source: 'turn',
      filter: ['==', ['geometry-type'], 'LineString'],
      minzoom: 15,
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': color, 'line-width': width },
    });
  map.addLayer({
    id: 'turn-tip',
    type: 'symbol',
    source: 'turn',
    filter: ['==', ['geometry-type'], 'Point'],
    minzoom: 15,
    layout: {
      'icon-image': 'turn-tip',
      'icon-rotate': ['get', 'bearing'],
      'icon-rotation-alignment': 'map',
      'icon-pitch-alignment': 'map',
      'icon-allow-overlap': true,
      'icon-ignore-placement': true,
    },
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

/** Pointe de flèche dessinée une fois (canvas), orientée vers le haut. */
function turnTip(): ImageData {
  const c = document.createElement('canvas');
  c.width = c.height = 48;
  const x = c.getContext('2d') as CanvasRenderingContext2D;
  x.beginPath();
  x.moveTo(24, 5);
  x.lineTo(42, 34);
  x.lineTo(6, 34);
  x.closePath();
  x.lineJoin = 'round';
  x.lineWidth = 8;
  x.strokeStyle = '#0F1110';
  x.stroke();
  x.fillStyle = '#FFFFFF';
  x.fill();
  return x.getImageData(0, 0, 48, 48);
}

/** Virage à venir : la portion de tracé et sa pointe. */
export function turnCollection(line: readonly LngLat[]): GeoJSON.FeatureCollection {
  const fc = lineCollection(line);
  const tip = line[line.length - 1];
  const before = line[line.length - 2];
  if (tip && before)
    fc.features.push({
      type: 'Feature',
      properties: { bearing: bearingDeg(before, tip) },
      geometry: { type: 'Point', coordinates: tip },
    });
  return fc;
}

/** Repère de guidage : flèche posée à plat sur la carte, orientée selon le cap. */
export function puckElement(): HTMLElement {
  const el = document.createElement('div');
  el.setAttribute('role', 'img');
  el.setAttribute('aria-label', 'Position');
  el.dataset['puck'] = '';
  el.style.cssText = 'width:56px;height:56px';
  el.innerHTML =
    '<svg viewBox="0 0 56 56" width="56" height="56" aria-hidden="true"><circle cx="28" cy="28" r="25" fill="#fff" fill-opacity=".92"/><circle cx="28" cy="28" r="25" fill="none" stroke="#0F1110" stroke-opacity=".12" stroke-width="2"/><path d="M28 9 42 43 28 35.5 14 43Z" fill="#3F5A36" stroke="#C8F000" stroke-width="3" stroke-linejoin="round"/></svg>';
  return el;
}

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
  const cam = map.cameraForBounds(b as LngLatBoundsLike, {
    padding,
    maxZoom: 17,
    bearing: 0,
    // Sans cela, les marges laissées par le suivi s'ajoutent à celles-ci et le tracé sort de l'écran.
    absolutePadding: true,
  });
  if (!cam?.center) return null;
  return {
    center: cam.center,
    zoom: Math.max(1, (cam.zoom ?? 14) - (tilt > 0 ? 0.4 : 0)),
    pitch: tilt,
    bearing: 0,
    padding,
  };
}

/** Crédits de carte (obligatoires) : toujours dans la partie visible de la carte, jamais sous ou sur un panneau. */
export function placeAttribution(host: HTMLElement, bottomPx: number, rightPx = 0): void {
  const el = host.querySelector<HTMLElement>('.maplibregl-ctrl-bottom-right');
  if (!el) return;
  el.style.bottom = `${Math.round(bottomPx)}px`;
  el.style.right = `${rightPx}px`;
}

/** Attribution réduite à l'icône ⓘ (obligation de licence conservée, texte déplié sur appui). */
export function collapseAttribution(host: HTMLElement): void {
  const el = host.querySelector('.maplibregl-ctrl-attrib');
  el?.classList.remove('maplibregl-compact-show');
  el?.removeAttribute('open');
}

export function createRouteMap(
  ml: typeof import('maplibre-gl'),
  container: HTMLElement,
  style: unknown,
  center: LngLat,
  eco: boolean,
): MlMap {
  const map = new ml.Map({
    container,
    style: style as never,
    center,
    zoom: 14,
    pixelRatio: Math.min(window.devicePixelRatio || 1, 2),
    attributionControl: { compact: true, customAttribution: '© OpenFreeMap' },
    dragRotate: false,
    pitchWithRotate: false,
    touchPitch: false,
    fadeDuration: eco ? 0 : 150,
  });
  map.touchZoomRotate.disableRotation();
  return map;
}

/** Cercle de précision ; au-delà de 1,5 km il ne renseigne plus sur rien. */
export function drawAccuracy(map: MlMap, u: { lat: number; lon: number; accuracyM: number } | null): void {
  (map.getSource('accuracy') as GeoJSONSource | undefined)?.setData({
    type: 'FeatureCollection',
    features: u && u.accuracyM < 1500 ? [circlePolygon(u.lat, u.lon, u.accuracyM)] : [],
  });
}

/** Repère de la position. Au demi-pixel près : arrondi au pixel, il tremblerait à chaque image. */
export function createUserMarker(ml: typeof import('maplibre-gl'), map: MlMap, guidance: boolean, at: LngLat): Marker {
  const element = guidance ? puckElement() : userElement();
  return new ml.Marker({ element, rotationAlignment: 'map', pitchAlignment: 'map', subpixelPositioning: true })
    .setLngLat(at)
    .addTo(map);
}
