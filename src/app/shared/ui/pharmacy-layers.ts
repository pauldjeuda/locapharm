import type { Map as MlMap } from 'maplibre-gl';
import { PIN_KINDS, drawPin } from './map-pins';

/** Images, sources et couches des pharmacies : regroupements, halo de sélection, repères, précision de la position. */
export function addPharmacyLayers(
  map: MlMap,
  pharmacies: GeoJSON.FeatureCollection,
  accuracy: GeoJSON.FeatureCollection,
): void {
  for (const k of PIN_KINDS) {
    map.addImage(`pin-${k}`, drawPin(k, 1), { pixelRatio: 2 });
    map.addImage(`pin-${k}-sel`, drawPin(k, 1.3, true), { pixelRatio: 2 });
  }
  map.addSource('pharmacies', {
    type: 'geojson',
    data: pharmacies,
    cluster: true,
    clusterRadius: 48,
    clusterMaxZoom: 15,
    promoteId: 'id',
  });
  map.addLayer({
    id: 'clusters',
    type: 'circle',
    source: 'pharmacies',
    filter: ['has', 'point_count'],
    paint: {
      'circle-color': '#3F5A36',
      'circle-radius': ['step', ['get', 'point_count'], 18, 10, 22, 50, 28],
      'circle-stroke-width': 3,
      'circle-stroke-color': '#C8F000',
    },
  });
  map.addLayer({
    id: 'cluster-count',
    type: 'symbol',
    source: 'pharmacies',
    filter: ['has', 'point_count'],
    layout: { 'text-field': ['get', 'point_count_abbreviated'], 'text-size': 13, 'text-font': ['Noto Sans Bold'] },
    paint: { 'text-color': '#FFFFFF' },
  });
  map.addLayer({
    id: 'halo',
    type: 'circle',
    source: 'pharmacies',
    filter: ['!', ['has', 'point_count']],
    paint: {
      'circle-radius': 26,
      'circle-color': '#C8F000',
      'circle-opacity': ['case', ['boolean', ['feature-state', 'selected'], false], 0.35, 0],
    },
  });
  map.addLayer({
    id: 'pins',
    type: 'symbol',
    source: 'pharmacies',
    filter: ['!', ['has', 'point_count']],
    layout: {
      'icon-image': ['concat', 'pin-', ['get', 'kind']],
      'icon-anchor': 'bottom',
      'icon-allow-overlap': true,
    },
  });
  map.addSource('accuracy', { type: 'geojson', data: accuracy });
  map.addLayer(
    { id: 'accuracy', type: 'fill', source: 'accuracy', paint: { 'fill-color': '#C8F000', 'fill-opacity': 0.18 } },
    'clusters',
  );
}
