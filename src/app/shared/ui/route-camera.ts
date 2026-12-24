import type { Map as MlMap, Marker } from 'maplibre-gl';
import { followZoom } from '../../core/nav/camera';
import { SmoothPose, type Pose } from '../../core/nav/smooth-pose';
import { lerpAngle } from '../../core/nav/geom';
import type { LngLat } from '../../core/nav/route';

/** Durée de la transition vers le suivi (démarrage, « recentrer », changement d'orientation). */
const BLEND_MS = 700;
const PROGRESS_MS = 200;

export interface RouteUser {
  lat: number;
  lon: number;
  accuracyM: number;
  headingDeg: number | null;
  /** Avancement sur le tracé ; null ou absent : position brute. */
  alongM?: number | null;
  leadMps?: number;
  aligned?: boolean;
}

interface View {
  center: LngLat;
  zoom: number;
  bearing: number;
  pitch: number;
  padding: { top: number; bottom: number; left: number; right: number };
}

/** Situation lue à chaque image. */
export interface CameraContext {
  map: MlMap | undefined;
  marker: Marker | undefined;
  host: HTMLElement;
  /** La caméra accompagne le repère */
  active: boolean;
  rotateMarker: boolean;
  eco: boolean;
  speedMps: number;
  toTurnM: number | null;
  northUp: boolean;
  onProgress: () => void;
  padding: { top: number; bottom: number };
}

const mix = (a: number, b: number, t: number): number => a + (b - a) * t;

/**
 * Déplace le repère puis la caméra, image par image. La boucle s'arrête d'elle-même quand plus rien ne bouge, et la caméra
 * ne touche plus à la carte tant qu'un doigt est posé dessus.
 */
export class RouteCamera {
  touching = false;
  private readonly pose = new SmoothPose();
  private frame = 0;
  private lastFrame = 0;
  private lastDraw = 0;
  private from: View | null = null;
  private fromAt = 0;
  private zoom: number | null = null;
  private stopped = false;
  private readonly release = (): void => {
    this.touching = false;
    this.wake();
  };

  constructor(private readonly ctx: () => CameraContext) {}

  listen(host: HTMLElement): void {
    host.addEventListener('pointerdown', () => (this.touching = true));
    window.addEventListener('pointerup', this.release);
    window.addEventListener('pointercancel', this.release);
  }

  destroy(): void {
    this.stopped = true;
    cancelAnimationFrame(this.frame);
    window.removeEventListener('pointerup', this.release);
    window.removeEventListener('pointercancel', this.release);
  }

  moveTo(u: Omit<Pose, 'bearing'>, headingDeg: number | null, eco: boolean): void {
    const now = performance.now();
    this.pose.set({ ...u, bearing: headingDeg ?? this.pose.at(now).bearing }, now);
    if (eco) this.pose.finish();
  }

  /** Position du repère telle qu'elle est dessinée. */
  get shown(): LngLat | null {
    if (!this.pose.active) return null;
    const p = this.pose.at(performance.now());
    return [p.lon, p.lat];
  }

  /** Avancement du repère tel qu'il est dessiné ; null hors du tracé. */
  get progress(): number | null {
    return this.pose.active ? this.pose.progress(performance.now()) : null;
  }

  /** Part de la vue actuelle pour rejoindre le suivi en douceur. */
  blend(): void {
    const { map } = this.ctx();
    if (!map) return;
    const c = map.getCenter();
    const p = map.getPadding();
    this.from = {
      center: [c.lng, c.lat],
      zoom: map.getZoom(),
      bearing: map.getBearing(),
      pitch: map.getPitch(),
      padding: { top: p.top ?? 0, bottom: p.bottom ?? 0, left: 0, right: 0 },
    };
    this.zoom = null;
    this.fromAt = performance.now();
  }

  wake(): void {
    if (this.frame || this.stopped || !this.pose.active || !this.ctx().map) return;
    this.lastFrame = performance.now();
    this.frame = requestAnimationFrame(() => this.step());
  }

  private step(): void {
    this.frame = 0;
    const c = this.ctx();
    if (!c.map || this.stopped) return;
    const now = performance.now();
    const p = this.pose.at(now);
    c.marker?.setLngLat([p.lon, p.lat]);
    if (c.rotateMarker) c.marker?.setRotation(p.bearing);
    let moving = !this.pose.settled(now);
    if (c.active && !this.touching) moving = this.follow(c.map, c, p, now) || moving;
    // La partie grisée s'arrête sous le repère, pas à la dernière position reçue.
    if (!moving || now - this.lastDraw >= PROGRESS_MS) {
      this.lastDraw = now;
      c.onProgress();
    }
    this.lastFrame = now;
    if (moving) this.frame = requestAnimationFrame(() => this.step());
  }

  private follow(map: MlMap, c: CameraContext, p: Pose, now: number): boolean {
    const wanted = followZoom(c.speedMps, c.toTurnM);
    // Le zoom rejoint sa cible en douceur, quel que soit le nombre d'images par seconde.
    this.zoom =
      this.zoom === null || c.eco ? wanted : mix(this.zoom, wanted, 1 - Math.exp(-(now - this.lastFrame) / 1200));
    if (Math.abs(this.zoom - wanted) < 0.005) this.zoom = wanted;
    const { top, bottom } = c.padding;
    const visible = Math.max(0, c.host.clientHeight - top - bottom);
    const goal: View = {
      center: [p.lon, p.lat],
      zoom: this.zoom,
      bearing: c.northUp ? 0 : p.bearing,
      pitch: c.northUp ? 0 : 50,
      // Repère aux trois quarts de la zone libre (au centre si le nord est en haut) : on voit surtout ce qui vient.
      padding: { top: top + (c.northUp ? 0 : visible * 0.46), bottom, left: 0, right: 0 },
    };
    const f = this.from;
    const t = f && !c.eco ? Math.min(1, (now - this.fromAt) / BLEND_MS) : 1;
    if (f && t < 1) {
      const k = t * t * (3 - 2 * t);
      map.jumpTo({
        center: [mix(f.center[0], goal.center[0], k), mix(f.center[1], goal.center[1], k)],
        zoom: mix(f.zoom, goal.zoom, k),
        bearing: lerpAngle(f.bearing, goal.bearing, k),
        pitch: mix(f.pitch, goal.pitch, k),
        padding: {
          top: mix(f.padding.top, goal.padding.top, k),
          bottom: mix(f.padding.bottom, goal.padding.bottom, k),
          left: 0,
          right: 0,
        },
      });
      return true;
    }
    this.from = null;
    map.jumpTo(goal);
    return this.zoom !== wanted;
  }
}
