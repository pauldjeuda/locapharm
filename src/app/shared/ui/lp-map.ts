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
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import type { GeoJSONSource, Map as MlMap, Marker } from 'maplibre-gl';
import { haversineM } from '../../core/geo/geo';
import { circlePolygon, pharmaciesGeoJson } from '../../core/map/map-geo';
import { MarkerGlide } from './marker-glide';
import { loadMaplibre } from '../../core/map/ml-loader';
import { MapStyleProvider } from '../../core/map/map-style';
import { LogService } from '../../core/system/log.service';
import type { ListItem } from '../../core/proximity/select';
import { addPharmacyLayers } from './pharmacy-layers';
import { collapseAttribution, placeAttribution } from './route-map-layers';

export interface MapUser {
  lat: number;
  lon: number;
  accuracyM: number;
}

const CITY_JUMP_M = 1500;
const EASE_MS = 700;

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
  /** Appui sur la carte hors d'un repère. */
  readonly background = output<void>();
  /** La carte suit la position (vrai) ou l'utilisateur l'explore (faux). */
  readonly followChange = output<boolean>();
  readonly failed = output<void>();

  private readonly hostEl = viewChild.required<ElementRef<HTMLElement>>('host');
  private readonly styles = inject(MapStyleProvider);
  private readonly log = inject(LogService);
  private ml: Maplibre | undefined;
  private map: MlMap | undefined;
  private userMarker: Marker | undefined;
  private readonly glide = new MarkerGlide(() => this.userMarker);
  private loaded = false;
  /** Une sélection demandée avant le chargement de la carte est appliquée dès qu'elle est prête. */
  private readonly ready = signal(false);
  private destroyed = false;
  private prevSelected: string | null = null;
  private following = true;
  private aimUntil = 0;
  private aim: { lat: number; lon: number; zoom: number | undefined } | null = null;
  private last: { lat: number; lon: number } | null = null;

  constructor() {
    afterNextRender(() => void this.init());
    inject(DestroyRef).onDestroy(() => {
      this.destroyed = true;
      this.glide.stop();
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
      this.ready();
      const items = this.items();
      untracked(() => {
        if (!this.loaded || !this.map) return;
        if (id === this.prevSelected) return;
        if (this.prevSelected)
          this.map.setFeatureState({ source: 'pharmacies', id: this.prevSelected }, { selected: false });
        if (id) {
          this.map.setFeatureState({ source: 'pharmacies', id }, { selected: true });
          const it = items.find((i) => i.p.lpId === id);
          if (it) {
            this.setFollowing(false);
            this.ease(it.p.lat, it.p.lon, Math.max(this.map.getZoom(), 15));
          }
        }
        this.prevSelected = id;
      });
    });
    effect(() => {
      const c = this.center();
      untracked(() => {
        const moved = this.last ? haversineM(this.last.lat, this.last.lon, c.lat, c.lon) : Infinity;
        this.last = c;
        if (!this.map || moved < 5) return;
        // Changement de ville ou de quartier : toujours recadrer. Simple déplacement : seulement si la carte suit,
        // pour ne pas arracher la carte des mains de quelqu'un qui l'explore.
        if (moved > CITY_JUMP_M) this.setFollowing(true);
        if (this.following) this.ease(c.lat, c.lon);
      });
    });
    effect(() => {
      this.bottomPadding();
      if (!this.map || !this.loaded) return;
      placeAttribution(this.hostEl().nativeElement, this.padding().bottom);
      // Le panneau change de hauteur pendant un déplacement de carte : poursuivre vers la même cible, sans l'interrompre.
      if (this.aim && performance.now() < this.aimUntil) this.ease(this.aim.lat, this.aim.lon, this.aim.zoom);
      else this.map.setPadding(this.padding());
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
      this.map.setPadding(this.padding());
      this.map.touchZoomRotate.disableRotation();
      this.map.on('dragstart', () => {
        this.setFollowing(false);
        this.gesture.emit();
      });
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
        placeAttribution(this.hostEl().nativeElement, this.padding().bottom);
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
    addPharmacyLayers(map, pharmaciesGeoJson(this.items()), this.accuracyData());
    map.on('click', 'pins', (e) => {
      const id = e.features?.[0]?.properties?.['id'];
      if (typeof id === 'string') this.picked.emit(id);
    });
    map.on('click', 'clusters', (e) => {
      const f = e.features?.[0];
      this.setFollowing(false);
      const src = map.getSource('pharmacies') as GeoJSONSource;
      const cid = f?.properties?.['cluster_id'] as number | undefined;
      if (f && cid !== undefined)
        void src
          .getClusterExpansionZoom(cid)
          .then((z) => map.easeTo({ center: (f.geometry as GeoJSON.Point).coordinates as [number, number], zoom: z }));
    });
    map.on('click', (e) => {
      if (map.queryRenderedFeatures(e.point, { layers: ['pins', 'clusters'] }).length === 0) this.background.emit();
    });
    map.on('mouseenter', 'pins', () => (map.getCanvas().style.cursor = 'pointer'));
    map.on('mouseleave', 'pins', () => (map.getCanvas().style.cursor = ''));
    this.loaded = true;
    this.prevSelected = null;
    this.ready.set(true);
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
      this.userMarker = new this.ml.Marker({ element: el, subpixelPositioning: true })
        .setLngLat([u.lon, u.lat])
        .addTo(this.map);
    }
    this.glide.to(u.lon, u.lat, this.eco());
  }

  /** Bouton « recentrer » : revient sur le point donné et reprend le suivi. */
  recenter(lat: number, lon: number): void {
    this.last = { lat, lon };
    this.setFollowing(true);
    this.ease(lat, lon, Math.max(this.map?.getZoom() ?? 15, 15));
  }

  private ease(lat: number, lon: number, zoom?: number): void {
    this.aim = { lat, lon, zoom };
    this.aimUntil = performance.now() + EASE_MS;
    this.map?.easeTo({
      center: [lon, lat],
      ...(zoom === undefined ? {} : { zoom }),
      padding: this.padding(),
      duration: this.eco() ? 0 : EASE_MS,
    });
  }

  /** Liste en plein écran : la marge est plafonnée, sinon le centre de la carte sort de l'écran. */
  private padding(): { top: number; left: number; right: number; bottom: number } {
    const max = this.hostEl().nativeElement.clientHeight * 0.6;
    return { top: 0, left: 0, right: 0, bottom: Math.min(this.bottomPadding(), max) };
  }

  private setFollowing(v: boolean): void {
    if (this.following === v) return;
    this.following = v;
    this.followChange.emit(v);
  }
}
