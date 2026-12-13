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
import { circlePolygon } from '../../core/map/map-geo';
import { loadMaplibre } from '../../core/map/ml-loader';
import { MapStyleProvider } from '../../core/map/map-style';
import {
  addRouteLayers,
  collapseAttribution,
  destinationElement,
  fitCamera,
  followZoom,
  lineCollection,
  updateCone,
  userElement,
} from './route-map-layers';
import type { LngLat, Route } from '../../core/nav/route';
import { LogService } from '../../core/system/log.service';

export interface RouteUser {
  lat: number;
  lon: number;
  accuracyM: number;
  headingDeg: number | null;
}

type Maplibre = typeof import('maplibre-gl');
const FOLLOW_RESUME_MS = 5000;

const line = lineCollection;

/**
 * Carte d'itinéraire : tracé (liseré blanc + ligne lime), alternatives, destination, position en direct avec cône de cap.
 * Mode `fit` : cadre le tracé ; mode `follow` : l'utilisateur à 65 % de la hauteur, cap en haut, zoom selon la vitesse,
 * reprise du suivi 5 s après le dernier geste (PLAN § 10.2).
 */
@Component({
  selector: 'lp-route-map',
  imports: [TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block h-full w-full' },
  template: `<div
    #host
    class="h-full w-full bg-canvas dark:bg-lp-bg"
    role="img"
    [attr.aria-label]="'nav.mapRegion' | transloco"
  ></div>`,
})
export class LpRouteMap {
  readonly route = input<Route | null>(null);
  readonly alternatives = input<readonly Route[]>([]);
  readonly dest = input<{ lat: number; lon: number } | null>(null);
  readonly user = input<RouteUser | null>(null);
  readonly dark = input(false);
  readonly mode = input<'fit' | 'follow'>('fit');
  readonly speedMps = input(0);
  readonly padding = input<{ top: number; bottom: number }>({ top: 120, bottom: 300 });
  readonly eco = input(false);
  /** Tracé pointillé (aperçu) ou plein (guidage). */
  readonly dashed = input(false);
  /** Inclinaison de la vue d'ensemble, en degrés (aperçu 3D). */
  readonly tilt = input(0);
  readonly followChange = output<boolean>();
  readonly failed = output<string>();

  private readonly hostEl = viewChild.required<ElementRef<HTMLElement>>('host');
  private readonly styles = inject(MapStyleProvider);
  private readonly log = inject(LogService);
  private ml: Maplibre | undefined;
  private map: MlMap | undefined;
  private userMarker: Marker | undefined;
  private destMarker: Marker | undefined;
  private cone: HTMLElement | undefined;
  private ready = false;
  private destroyed = false;
  private following = true;
  private resume: ReturnType<typeof setTimeout> | undefined;
  private drawn = '';
  private anim = 0;

  constructor() {
    afterNextRender(() => void this.init());
    inject(DestroyRef).onDestroy(() => {
      this.destroyed = true;
      clearTimeout(this.resume);
      cancelAnimationFrame(this.anim);
      this.userMarker?.remove();
      this.destMarker?.remove();
      this.map?.remove();
    });
    effect(() => {
      const r = this.route();
      const alts = this.alternatives();
      if (this.ready) this.drawRoutes(r, alts);
    });
    effect(() => {
      const d = this.dest();
      if (this.ready) this.drawDest(d);
    });
    effect(() => {
      const u = this.user();
      this.drawUser(u);
      if (this.ready && this.mode() === 'follow' && this.following && u) this.follow(u);
    });
    effect(() => {
      const m = this.mode();
      this.route();
      if (!this.ready) return;
      if (m === 'fit') this.fit();
      else {
        this.setFollowing(true);
        const u = this.user();
        if (u) this.follow(u);
      }
    });
    effect(() => {
      const dashed = this.dashed();
      if (this.ready) this.map?.setPaintProperty('route', 'line-dasharray', dashed ? [2, 1.4] : [1, 0]);
    });
    effect(() => {
      const dark = this.dark();
      if (this.ready) void this.applyStyle(dark);
    });
  }

  /** Reprend le suivi (bouton « recentrer »). */
  recenter(): void {
    this.setFollowing(true);
    const u = this.user();
    if (u) this.follow(u);
  }

  /** Cadre tout le tracé et la position. */
  fit(): void {
    const map = this.map;
    const r = this.route();
    if (!map || !this.ml) return;
    const u = this.user();
    const d = this.dest();
    const pts: LngLat[] = [
      ...(r?.coords ?? []),
      ...(u ? [[u.lon, u.lat] as LngLat] : []),
      ...(d ? [[d.lon, d.lat] as LngLat] : []),
    ];
    if (pts.length === 0) return;
    const { top, bottom } = this.padding();
    const opts = fitCamera(map, this.ml, pts, { top, bottom, left: 48, right: 48 }, this.tilt());
    if (opts) map.easeTo({ ...opts, duration: this.eco() ? 0 : 600 });
  }

  private async init(): Promise<void> {
    try {
      const [ml, style] = await Promise.all([loadMaplibre(), this.styles.style(this.dark() ? 'dark' : 'light')]);
      if (this.destroyed) return;
      this.ml = ml;
      const u = this.user();
      const d = this.dest();
      const c = u ? [u.lon, u.lat] : d ? [d.lon, d.lat] : [9.7, 4.05];
      this.map = new ml.Map({
        container: this.hostEl().nativeElement,
        style: style as never,
        center: c as [number, number],
        zoom: 14,
        pixelRatio: Math.min(window.devicePixelRatio || 1, 2),
        attributionControl: { compact: true, customAttribution: '© OpenFreeMap' },
        dragRotate: false,
        pitchWithRotate: false,
        touchPitch: false,
        fadeDuration: this.eco() ? 0 : 150,
      });
      this.map.touchZoomRotate.disableRotation();
      const stop = (): void => {
        if (this.mode() !== 'follow') return;
        this.setFollowing(false);
        clearTimeout(this.resume);
        this.resume = setTimeout(() => this.recenter(), FOLLOW_RESUME_MS);
      };
      this.map.on('dragstart', stop);
      this.map.on('zoomstart', (e) => {
        if ((e as { originalEvent?: unknown }).originalEvent) stop();
      });
      this.map.on('error', (e) => {
        const err = (e as { error?: { message?: string; status?: number } }).error;
        this.log.warn(`carte : ${err?.message ?? 'erreur'}${err?.status ? ` (${err.status})` : ''}`);
        if (err?.status !== undefined && !this.ready) this.failed.emit(err.message ?? 'style');
      });
      this.map.on('load', () => this.onStyle());
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'style';
      this.log.warn(`carte : ${msg}`);
      if (!this.destroyed) this.failed.emit(msg);
    }
  }

  private async applyStyle(dark: boolean): Promise<void> {
    try {
      const style = await this.styles.style(dark ? 'dark' : 'light');
      this.map?.setStyle(style as never);
      this.map?.once('style.load', () => this.onStyle());
    } catch (e) {
      this.failed.emit(e instanceof Error ? e.message : 'style');
    }
  }

  private onStyle(): void {
    if (this.map && addRouteLayers(this.map)) this.drawn = '';
    this.ready = true;
    collapseAttribution(this.hostEl().nativeElement);
    if (this.dashed()) this.map?.setPaintProperty('route', 'line-dasharray', [2, 1.4]);
    this.drawRoutes(this.route(), this.alternatives());
    this.drawDest(this.dest());
    this.drawUser(this.user());
    if (this.mode() === 'fit') this.fit();
    else {
      const u = this.user();
      if (u) this.follow(u);
    }
  }

  /** Le tracé se dessine progressivement (400 ms), sauf en mode économie ou si l'utilisateur réduit les animations. */
  private drawRoutes(r: Route | null, alts: readonly Route[]): void {
    const map = this.map;
    if (!map) return;
    const others = alts.length > 1 ? alts.filter((a) => a.id !== r?.id) : [];
    (map.getSource('alts') as GeoJSONSource | undefined)?.setData({
      type: 'FeatureCollection',
      features: others.flatMap((a) => line(a.coords).features),
    });
    const src = map.getSource('route') as GeoJSONSource | undefined;
    if (!src) return;
    const key = r ? `${r.id}:${r.coords.length}:${r.distanceM}` : '';
    if (key === this.drawn) return;
    this.drawn = key;
    cancelAnimationFrame(this.anim);
    if (!r) {
      src.setData(line([]));
      return;
    }
    const reduce = this.eco() || matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce || r.coords.length < 3) {
      src.setData(line(r.coords));
      return;
    }
    const t0 = performance.now();
    const step = (now: number): void => {
      const t = Math.min(1, (now - t0) / 400);
      src.setData(line(r.coords.slice(0, Math.max(2, Math.ceil(r.coords.length * t)))));
      if (t < 1) this.anim = requestAnimationFrame(step);
    };
    this.anim = requestAnimationFrame(step);
  }

  private drawDest(d: { lat: number; lon: number } | null): void {
    if (!this.map || !this.ml) return;
    if (!d) {
      this.destMarker?.remove();
      this.destMarker = undefined;
    } else if (this.destMarker) this.destMarker.setLngLat([d.lon, d.lat]);
    else {
      const m = new this.ml.Marker({ element: destinationElement(), anchor: 'bottom' });
      this.destMarker = m.setLngLat([d.lon, d.lat]).addTo(this.map);
    }
  }

  private drawUser(u: RouteUser | null): void {
    const map = this.map;
    if (!map || !this.ml || !this.ready) return;
    (map.getSource('accuracy') as GeoJSONSource | undefined)?.setData({
      type: 'FeatureCollection',
      features: u && u.accuracyM < 1500 ? [circlePolygon(u.lat, u.lon, u.accuracyM)] : [],
    });
    if (!u) {
      this.userMarker?.remove();
      this.userMarker = undefined;
      return;
    }
    if (!this.userMarker) {
      const el = userElement();
      this.cone = el.querySelector<HTMLElement>('[data-cone]') ?? undefined;
      const m = new this.ml.Marker({ element: el, rotationAlignment: 'map' });
      this.userMarker = m.setLngLat([u.lon, u.lat]).addTo(map);
    } else this.userMarker.setLngLat([u.lon, u.lat]);
    updateCone(this.cone, u.headingDeg, this.mode() === 'follow');
  }

  private follow(u: RouteUser): void {
    const map = this.map;
    if (!map) return;
    const v = this.speedMps();
    const pad = this.padding();
    map.easeTo({
      center: [u.lon, u.lat],
      zoom: followZoom(v),
      bearing: u.headingDeg ?? map.getBearing(),
      pitch: 50,
      // Utilisateur à 65 % de la hauteur : la marge du haut pousse le centre vers le bas.
      padding: {
        top: Math.max(0, pad.top + (innerHeight - pad.top - pad.bottom) * 0.3),
        bottom: pad.bottom * 0.4,
        left: 0,
        right: 0,
      },
      duration: this.eco() ? 0 : 900,
      easing: (t) => t,
    });
  }

  private setFollowing(v: boolean): void {
    if (this.following === v) return;
    this.following = v;
    this.followChange.emit(v);
  }
}
