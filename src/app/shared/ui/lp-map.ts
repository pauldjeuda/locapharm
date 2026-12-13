import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  effect,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import type { GeoJSONSource, Map as MlMap, Marker } from 'maplibre-gl';
import { circlePolygon, pharmaciesGeoJson } from '../../core/map/map-geo';
import { loadMaplibre } from '../../core/map/ml-loader';
import { MapStyleProvider } from '../../core/map/map-style';
import { LogService } from '../../core/system/log.service';
import type { ListItem } from '../../core/proximity/select';
import { PIN_KINDS, drawPin } from './map-pins';
import { collapseAttribution } from './route-map-layers';

export interface MapUser {
  lat: number;
  lon: number;
  accuracyM: number;
}

type Maplibre = typeof import('maplibre-gl');

/**
 * Carte MapLibre : une seule carte vivante, regroupements GeoJSON, un seul marqueur HTML (l'utilisateur),
 * `map.remove()` à la destruction, ratio de pixels plafonné à 2. Attribution toujours visible.
 */
@Component({
  selector: 'lp-map',
  imports: [TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block h-full w-full' },
  template: `<div
    #host
    class="h-full w-full bg-canvas dark:bg-lp-bg"
    role="img"
    [attr.aria-label]="'a11y.mapRegion' | transloco"
  ></div>`,
})
export class LpMap {
  readonly items = input<readonly ListItem[]>([]);
  readonly selectedId = input<string | null>(null);
  readonly user = input<MapUser | null>(null);
  readonly center = input.required<{ lat: number; lon: number }>();
  readonly dark = input(false);
  readonly eco = input(false);
  readonly interactive = input(true);
  readonly bottomPadding = input(0);
  /** Inclinaison de la vue (0 = à plat). */
  readonly tilt = input(0);
  readonly picked = output<string>();
  readonly gesture = output<void>();
  readonly failed = output<void>();

  private readonly hostEl = viewChild.required<ElementRef<HTMLElement>>('host');
  private readonly styles = inject(MapStyleProvider);
  private readonly log = inject(LogService);
  private ml: Maplibre | undefined;
  private map: MlMap | undefined;
  private userMarker: Marker | undefined;
  private loaded = false;
  private destroyed = false;
  private prevSelected: string | null = null;
  private lastCenterKey = '';

  constructor() {
    afterNextRender(() => void this.init());
    inject(DestroyRef).onDestroy(() => {
      this.destroyed = true;
      this.userMarker?.remove();
      this.map?.remove();
      this.map = undefined;
    });
    effect(() => {
      const data = pharmaciesGeoJson(this.items());
      if (this.loaded) (this.map?.getSource('pharmacies') as GeoJSONSource | undefined)?.setData(data);
    });
    effect(() => {
      const id = this.selectedId();
      if (!this.loaded || !this.map) return;
      if (this.prevSelected)
        this.map.setFeatureState({ source: 'pharmacies', id: this.prevSelected }, { selected: false });
      if (id) {
        this.map.setFeatureState({ source: 'pharmacies', id }, { selected: true });
        const it = this.items().find((i) => i.p.lpId === id);
        if (it)
          this.map.easeTo({
            center: [it.p.lon, it.p.lat],
            zoom: Math.max(this.map.getZoom(), 15),
            padding: { bottom: this.bottomPadding() },
            duration: this.eco() ? 0 : 700,
          });
      }
      this.prevSelected = id;
    });
    effect(() => {
      const c = this.center();
      const key = `${c.lat.toFixed(4)},${c.lon.toFixed(4)}`;
      if (this.map && key !== this.lastCenterKey) {
        this.lastCenterKey = key;
        this.map.easeTo({
          center: [c.lon, c.lat],
          padding: { bottom: this.bottomPadding() },
          duration: this.eco() ? 0 : 700,
        });
      }
    });
    effect(() => {
      const bottom = this.bottomPadding();
      if (this.map && this.loaded) this.map.setPadding({ top: 0, left: 0, right: 0, bottom });
    });
    effect(() => {
      const pitch = this.tilt();
      this.map?.easeTo({ pitch, duration: this.eco() ? 0 : 500 });
    });
    effect(() => this.drawUser(this.user()));
    effect(() => {
      const dark = this.dark();
      if (this.loaded) void this.applyStyle(dark);
    });
  }

  private async init(): Promise<void> {
    try {
      const [ml, style] = await Promise.all([loadMaplibre(), this.styles.style(this.dark() ? 'dark' : 'light')]);
      if (this.destroyed) return;
      this.ml = ml;
      const c = this.center();
      this.map = new ml.Map({
        container: this.hostEl().nativeElement,
        style: style as never,
        center: [c.lon, c.lat],
        zoom: 14,
        pixelRatio: Math.min(window.devicePixelRatio || 1, 2),
        attributionControl: { compact: true, customAttribution: '© OpenFreeMap' },
        interactive: this.interactive(),
        dragRotate: false,
        pitchWithRotate: false,
        touchPitch: false,
        fadeDuration: this.eco() ? 0 : 150,
      });
      // Le centre de la carte est la zone visible au-dessus de la liste, pas l'écran entier.
      this.map.setPadding({ top: 0, left: 0, right: 0, bottom: this.bottomPadding() });
      this.map.touchZoomRotate.disableRotation();
      this.map.on('dragstart', () => this.gesture.emit());
      let errors = 0;
      this.map.on('error', (e) => {
        const err = (e as { error?: { status?: number; message?: string } }).error;
        this.log.warn(`carte : ${err?.message ?? 'erreur'}${err?.status ? ` (${err.status})` : ''}`);
        // Style absent, ou tuiles qui échouent de façon répétée : le bandeau explique la carte vide.
        if ((err?.status !== undefined && !this.loaded) || ++errors === 4) this.failed.emit();
      });
      this.map.on('load', () => {
        this.onStyle();
        collapseAttribution(this.hostEl().nativeElement);
      });
    } catch {
      if (!this.destroyed) this.failed.emit();
    }
  }

  private async applyStyle(dark: boolean): Promise<void> {
    try {
      const style = await this.styles.style(dark ? 'dark' : 'light');
      this.map?.setStyle(style as never);
      this.map?.once('style.load', () => this.onStyle());
    } catch {
      this.failed.emit();
    }
  }

  /** (Re)crée images, source et couches : nécessaire à chaque changement de style (thème). */
  private onStyle(): void {
    const map = this.map;
    if (!map || map.getSource('pharmacies')) return;
    for (const k of PIN_KINDS) {
      map.addImage(`pin-${k}`, drawPin(k, 1), { pixelRatio: 2 });
      map.addImage(`pin-${k}-sel`, drawPin(k, 1.3, true), { pixelRatio: 2 });
    }
    map.addSource('pharmacies', {
      type: 'geojson',
      data: pharmaciesGeoJson(this.items()),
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
    map.addSource('accuracy', { type: 'geojson', data: this.accuracyData() });
    map.addLayer(
      { id: 'accuracy', type: 'fill', source: 'accuracy', paint: { 'fill-color': '#C8F000', 'fill-opacity': 0.18 } },
      'clusters',
    );
    map.on('click', 'pins', (e) => {
      const id = e.features?.[0]?.properties?.['id'];
      if (typeof id === 'string') this.picked.emit(id);
    });
    map.on('click', 'clusters', (e) => {
      const f = e.features?.[0];
      const src = map.getSource('pharmacies') as GeoJSONSource;
      const cid = f?.properties?.['cluster_id'] as number | undefined;
      if (f && cid !== undefined)
        void src
          .getClusterExpansionZoom(cid)
          .then((z) => map.easeTo({ center: (f.geometry as GeoJSON.Point).coordinates as [number, number], zoom: z }));
    });
    map.on('mouseenter', 'pins', () => (map.getCanvas().style.cursor = 'pointer'));
    map.on('mouseleave', 'pins', () => (map.getCanvas().style.cursor = ''));
    this.loaded = true;
    this.prevSelected = null;
    this.drawUser(this.user());
  }

  private accuracyData(): GeoJSON.FeatureCollection {
    const u = this.user();
    return {
      type: 'FeatureCollection',
      features: u && u.accuracyM < 1500 ? [circlePolygon(u.lat, u.lon, u.accuracyM)] : [],
    };
  }

  /** Seul marqueur HTML : le point de l'utilisateur (lime, cône de cap non affiché en R1). */
  private drawUser(u: MapUser | null): void {
    if (!this.map || !this.ml) return;
    (this.map.getSource('accuracy') as GeoJSONSource | undefined)?.setData(this.accuracyData());
    if (!u) {
      this.userMarker?.remove();
      this.userMarker = undefined;
      return;
    }
    if (!this.userMarker) {
      const el = document.createElement('div');
      el.setAttribute('role', 'img');
      el.setAttribute('aria-label', 'Position');
      el.style.cssText =
        'width:20px;height:20px;border-radius:9999px;background:#C8F000;border:4px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.25),inset 0 0 0 3px #0F1110';
      this.userMarker = new this.ml.Marker({ element: el }).setLngLat([u.lon, u.lat]).addTo(this.map);
    } else this.userMarker.setLngLat([u.lon, u.lat]);
  }

  recenter(lat: number, lon: number): void {
    this.map?.easeTo({
      center: [lon, lat],
      zoom: 15,
      padding: { bottom: this.bottomPadding() },
      duration: this.eco() ? 0 : 700,
    });
  }
}
