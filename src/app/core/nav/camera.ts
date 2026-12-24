import { distM, lerpAngle, pointAlong } from './geom';
import type { LngLat, Route } from './route';

type Line = Pick<Route, 'coords' | 'cum'>;

export interface Pose {
  lon: number;
  lat: number;
  bearing: number;
  /** Sur le tracé : le repère suit la rue, virages compris, au lieu de couper en ligne droite. */
  path?: { line: Line; along: number; speedMps: number } | undefined;
}

const POS_MIN_MS = 250;
const POS_MAX_MS = 1200;
const TURN_MS = 350;
/** Au-delà, ce n'est pas un déplacement mais une correction : pas d'animation à travers la ville. */
const TELEPORT_M = 300;

const clamp01 = (t: number): number => Math.min(1, Math.max(0, t));

/**
 * Déplacement fluide du repère entre deux positions GPS. Le GPS donne environ une position par seconde : le repère
 * parcourt l'écart pendant la durée observée entre deux positions, au lieu de sauter. Position et cap sont indépendants :
 * la boussole (plusieurs fois par seconde) ne doit pas accélérer le déplacement. Pur : l'heure est fournie par l'appelant.
 */
export class SmoothPose {
  private from: LngLat = [0, 0];
  private to: LngLat = [0, 0];
  private posAt = 0;
  private posMs = 0;
  private lastFixAt = 0;
  private turnFrom = 0;
  private turnTo = 0;
  private turnAt = 0;
  private started = false;
  private line: Line | null = null;
  private alongFrom = 0;
  private alongTo = 0;
  private lastAlong = NaN;
  private lastSpeed = 0;

  get active(): boolean {
    return this.started;
  }

  set(p: Pose, now: number): void {
    const to: LngLat = [p.lon, p.lat];
    if (!this.started) {
      this.started = true;
      this.from = this.to = to;
      this.posAt = this.lastFixAt = this.turnAt = now;
      this.line = p.path?.line ?? null;
      this.alongFrom = this.alongTo = this.lastAlong = p.path?.along ?? 0;
      this.turnFrom = this.turnTo = p.bearing;
      return;
    }
    const { path } = p;
    const moved = to[0] !== this.to[0] || to[1] !== this.to[1] || path?.line !== (this.line ?? undefined);
    if (moved || (path && (path.along !== this.lastAlong || path.speedMps !== this.lastSpeed))) {
      const cur = this.at(now);
      const ms = Math.min(POS_MAX_MS, Math.max(POS_MIN_MS, now - this.lastFixAt));
      if (path) {
        const total = path.line.cum[path.line.cum.length - 1] ?? 0;
        const same = this.line === path.line;
        const shown = this.along(now);
        // Où l'on sera à la fin de l'animation : sans cela le repère a toujours une seconde de retard (14 m à 50 km/h).
        const goal = Math.min(total, path.along + (path.speedMps * ms) / 1000);
        this.alongFrom = same && Math.abs(shown - goal) <= TELEPORT_M ? shown : path.along;
        this.alongTo = goal;
        this.lastAlong = path.along;
        this.lastSpeed = path.speedMps;
      }
      this.line = path?.line ?? null;
      this.from = distM([cur.lon, cur.lat], to) > TELEPORT_M ? to : [cur.lon, cur.lat];
      this.to = to;
      this.posMs = ms;
      this.posAt = this.lastFixAt = now;
    }
    if (p.bearing !== this.turnTo) {
      this.turnFrom = this.at(now).bearing;
      this.turnTo = p.bearing;
      this.turnAt = now;
    }
  }

  at(now: number): Pose {
    const t = this.ratio(now);
    const k = clamp01((now - this.turnAt) / TURN_MS);
    const [lon, lat] = this.line
      ? pointAlong(this.line, this.along(now))
      : [this.from[0] + (this.to[0] - this.from[0]) * t, this.from[1] + (this.to[1] - this.from[1]) * t];
    return { lon, lat, bearing: lerpAngle(this.turnFrom, this.turnTo, k) };
  }

  /** Distance parcourue affichée ; null hors du tracé. */
  progress(now: number): number | null {
    return this.line ? this.along(now) : null;
  }

  private ratio(now: number): number {
    return this.posMs > 0 ? clamp01((now - this.posAt) / this.posMs) : 1;
  }

  private along(now: number): number {
    return this.alongFrom + (this.alongTo - this.alongFrom) * this.ratio(now);
  }

  settled(now: number): boolean {
    return now - this.posAt >= this.posMs && now - this.turnAt >= TURN_MS;
  }

  /** Mode économie : aller directement à la dernière position. */
  finish(): void {
    this.from = this.to;
    this.alongFrom = this.alongTo = this.lastAlong;
    this.posMs = 0;
    this.turnFrom = this.turnTo;
  }
}

/** Portion du tracé entre deux distances parcourues ; vide si elle est nulle. */
export function sliceRoute(line: Line, fromM: number, toM: number): LngLat[] {
  const total = line.cum[line.cum.length - 1] ?? 0;
  const a = Math.max(0, fromM);
  const b = Math.min(total, toM);
  if (line.coords.length < 2 || b <= a) return [];
  const inside = line.coords.filter((_, i) => (line.cum[i] as number) > a && (line.cum[i] as number) < b);
  return [pointAlong(line, a), ...inside, pointAlong(line, b)];
}

/** Zoom du suivi : plus large quand on roule vite, rapproché à l'approche d'une manœuvre. */
export function followZoom(speedMps: number, toTurnM: number | null = null): number {
  const base = speedMps > 14 ? 15.6 : speedMps > 6 ? 16.4 : speedMps > 2 ? 17 : 17.4;
  return toTurnM !== null && toTurnM < 120 ? Math.max(base, 17.6) : base;
}

/** Flèche de la prochaine manœuvre dessinée sur la carte : quelques mètres avant et après le virage. */
export function turnArrow(route: Line, along: number, beforeM = 22, afterM = 26): LngLat[] {
  const total = route.cum[route.cum.length - 1] ?? 0;
  return along <= 1 || along >= total - 1 ? [] : sliceRoute(route, along - beforeM, along + afterM);
}
