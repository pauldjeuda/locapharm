import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  output,
  untracked,
  viewChild,
} from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import type { Map as MlMap, Marker } from 'maplibre-gl';
import { loadMaplibre } from '../../core/map/ml-loader';
import { MapStyleProvider } from '../../core/map/map-style';
import {
  addRouteLayers,
  collapseAttribution,
  createRouteMap,
  createUserMarker,
  destinationElement,
  drawAccuracy,
  fitCamera,
  placeAttribution,
  updateCone,
} from './route-map-layers';
import { RouteCamera, type RouteUser } from './route-camera';
import { RouteTrace, altAt } from './route-trace';
import { pointAlong } from '../../core/nav/geom';
import type { LngLat, Route } from '../../core/nav/route';
import { LogService } from '../../core/system/log.service';

type Maplibre = typeof import('maplibre-gl');
/** En roulant, la carte revient d'elle-même sur la position après ce délai ; à l'arrêt, on peut explorer sans limite. */
const FOLLOW_RESUME_MS = 10_000;
const RESUME_SPEED_MPS = 2;

/**
 * Carte d'itinéraire : tracé (liseré blanc + ligne lime), alternatives, destination, position en direct avec cône de cap.
 * Mode `fit` : cadre le tracé. Mode `follow` : la caméra accompagne le repère image par image (cap ou nord en haut, zoom
 * selon la vitesse et l'approche d'un virage). Un geste de l'utilisateur libère la carte jusqu'à « recentrer » (D-023).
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
  /** Guidage : flèche à la place du point, partie parcourue grisée, prochain virage dessiné. */
  readonly guidance = input(false);
  /** Distance parcourue sur le tracé, en mètres. */
  readonly along = input(0);
  /** Position du prochain virage sur le tracé, en mètres ; null : aucun. */
  readonly turnAt = input<number | null>(null);
  readonly northUp = input(false);
  readonly followChange = output<boolean>();
  /** Alternative touchée sur la carte (identifiant de l'itinéraire). */
  readonly altPicked = output<string>();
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
  private readonly hasUser = computed(() => !!this.user());
  private following = true;
  private wasFollow = false;
  private resume: ReturnType<typeof setTimeout> | undefined;
  private readonly trace = new RouteTrace();
  private readonly camera = new RouteCamera(() => ({
    map: this.ready && !this.destroyed ? this.map : undefined,
    marker: this.userMarker,
    host: this.hostEl().nativeElement,
    active: this.mode() === 'follow' && this.following,
    rotateMarker: this.guidance(),
    eco: this.eco(),
    speedMps: this.speedMps(),
    toTurnM: this.turnAt() === null ? null : (this.turnAt() as number) - this.along(),
    northUp: this.northUp(),
    onProgress: () => this.drawProgress(),
    padding: this.padding(),
  }));

  constructor() {
    afterNextRender(() => void this.init());
    inject(DestroyRef).onDestroy(() => {
      this.destroyed = true;
      clearTimeout(this.resume);
      this.trace.stop();
      this.camera.destroy();
      this.userMarker?.remove();
      this.destMarker?.remove();
      this.map?.remove();
    });
    effect(() => {
      const r = this.route();
      const alts = this.alternatives();
      if (this.ready && this.map) this.trace.routes(this.map, r, alts, this.guidance(), this.eco());
    });
    effect(() => {
      const d = this.dest();
      if (this.ready) this.drawDest(d);
    });
    effect(() => {
      const u = this.user();
      untracked(() => this.drawUser(u));
    });
    // Seul un changement de mode ou de tracé recadre la carte. Lire la position ici relançait le suivi à chaque
    // position GPS : la carte revenait toute seule et « recentrer » n'avait plus rien à faire.
    effect(() => {
      const m = this.mode();
      this.route();
      if (m === 'fit') {
        this.padding();
        this.hasUser();
      }
      untracked(() => {
        if (!this.ready) return;
        if (m === 'fit') this.fit();
        else if (this.following || !this.wasFollow) this.recenter();
        this.wasFollow = m === 'follow';
      });
    });
    effect(() => {
      this.northUp();
      untracked(() => {
        if (!this.ready || this.mode() !== 'follow' || !this.following) return;
        this.camera.blend();
        this.camera.wake();
      });
    });
    effect(() => {
      this.turnAt();
      this.padding();
      untracked(() => {
        this.placeCredits();
        this.camera.wake();
      });
    });
    effect(() => {
      this.along();
      this.turnAt();
      this.route();
      untracked(() => this.drawProgress());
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
    clearTimeout(this.resume);
    this.setFollowing(true);
    this.camera.blend();
    this.camera.wake();
  }

  /** Cadre tout le tracé et la position. */
  fit(): void {
    const map = this.map;
    const r = this.route();
    if (!map || !this.ml) return;
    const ends = [this.user(), this.dest()].flatMap((p): LngLat[] => (p ? [[p.lon, p.lat]] : []));
    const pts = [...(r?.coords ?? []), ...ends];
    if (pts.length === 0) return;
    const { top, bottom } = this.padding();
    const opts = fitCamera(map, this.ml, pts, { top, bottom, left: 48, right: 48 }, this.tilt());
    if (opts) map.easeTo({ ...opts, duration: this.eco() ? 0 : 600 });
    this.camera.wake();
  }

  private async init(): Promise<void> {
    try {
      const [ml, style] = await Promise.all([loadMaplibre(), this.styles.style(this.dark() ? 'dark' : 'light')]);
      if (this.destroyed) return;
      this.ml = ml;
      const u = this.user();
      const d = this.dest();
      const c = u ? [u.lon, u.lat] : d ? [d.lon, d.lat] : [9.7, 4.05];
      this.map = createRouteMap(ml, this.hostEl().nativeElement, style, c as LngLat, this.eco());
      const stop = (): void => {
        if (this.mode() !== 'follow') return;
        this.setFollowing(false);
        this.scheduleResume();
      };
      // Dès que le doigt est posé, la caméra s'arrête : sinon elle interrompait le geste avant qu'il ne commence.
      this.camera.listen(this.hostEl().nativeElement);
      this.map.on('dragstart', stop);
      this.map.on('zoomstart', (e) => {
        if ((e as { originalEvent?: unknown }).originalEvent) stop();
      });
      this.map.on('click', (e) => {
        const id = this.map ? altAt(this.map, e.point) : null;
        if (id) this.altPicked.emit(id);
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
    if (this.map && addRouteLayers(this.map)) this.trace.reset();
    this.ready = true;
    collapseAttribution(this.hostEl().nativeElement);
    this.placeCredits();
    if (this.dashed()) this.map?.setPaintProperty('route', 'line-dasharray', [2, 1.4]);
    if (this.map) this.trace.routes(this.map, this.route(), this.alternatives(), this.guidance(), this.eco());
    this.drawDest(this.dest());
    this.drawUser(this.user());
    this.drawProgress();
    this.wasFollow = this.mode() === 'follow';
    if (this.mode() === 'fit') this.fit();
    else if (this.following) this.recenter();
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
    drawAccuracy(map, u);
    if (!u) {
      this.userMarker?.remove();
      this.userMarker = undefined;
      return;
    }
    const line = this.route();
    const on =
      line && u.alongM != null
        ? { line, along: u.alongM, speedMps: u.leadMps ?? 0, aligned: u.aligned ?? false }
        : undefined;
    this.camera.moveTo({ lon: u.lon, lat: u.lat, path: on }, u.headingDeg, this.eco() && !this.guidance());
    this.drawProgress();
    if (!this.userMarker) {
      this.userMarker = createUserMarker(this.ml, map, this.guidance(), [u.lon, u.lat]);
      this.cone = this.userMarker.getElement().querySelector<HTMLElement>('[data-cone]') ?? undefined;
    }
    updateCone(this.cone, u.headingDeg, false);
    this.camera.wake();
  }

  private drawProgress(): void {
    const r = this.route();
    if (!this.map || !this.ready || !r) return;
    if (this.guidance()) this.trace.progress(this.map, r, this.camera.progress ?? this.along(), this.turnAt());
    // Pas encore sur le tracé : pointillés jusqu'à la rue, comme au départ d'une cour ou d'un immeuble.
    const off = this.user()?.alongM == null ? this.camera.shown : null;
    this.trace.join(this.map, off, pointAlong(r, this.guidance() ? this.along() : 0));
  }

  private placeCredits(): void {
    // En guidage, la colonne de droite porte les boutons : les crédits se placent à sa gauche.
    placeAttribution(this.hostEl().nativeElement, this.padding().bottom - 8, this.guidance() ? 60 : 0);
  }

  private scheduleResume(): void {
    clearTimeout(this.resume);
    this.resume = setTimeout(() => {
      if (this.following || this.mode() !== 'follow') return;
      if (this.speedMps() > RESUME_SPEED_MPS && !this.camera.touching) this.recenter();
      else this.scheduleResume();
    }, FOLLOW_RESUME_MS);
  }

  private setFollowing(v: boolean): void {
    if (this.following === v) return;
    this.following = v;
    this.followChange.emit(v);
  }
}
