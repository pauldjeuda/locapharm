import { distM, lerpAngle } from './geom';
import type { LngLat, Route } from './route';

export interface Pose {
  lon: number;
  lat: number;
  bearing: number;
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

  get active(): boolean {
    return this.started;
  }

  set(p: Pose, now: number): void {
    const to: LngLat = [p.lon, p.lat];
    if (!this.started) {
      this.started = true;
      this.from = this.to = to;
      this.posAt = this.lastFixAt = this.turnAt = now;
      this.turnFrom = this.turnTo = p.bearing;
      return;
    }
    if (to[0] !== this.to[0] || to[1] !== this.to[1]) {
      const cur = this.at(now);
      this.from = distM([cur.lon, cur.lat], to) > TELEPORT_M ? to : [cur.lon, cur.lat];
      this.to = to;
      this.posMs = Math.min(POS_MAX_MS, Math.max(POS_MIN_MS, now - this.lastFixAt));
      this.posAt = this.lastFixAt = now;
    }
    if (p.bearing !== this.turnTo) {
      this.turnFrom = this.at(now).bearing;
      this.turnTo = p.bearing;
      this.turnAt = now;
    }
  }

  at(now: number): Pose {
    const t = this.posMs > 0 ? clamp01((now - this.posAt) / this.posMs) : 1;
    const k = clamp01((now - this.turnAt) / TURN_MS);
    return {
      lon: this.from[0] + (this.to[0] - this.from[0]) * t,
      lat: this.from[1] + (this.to[1] - this.from[1]) * t,
      bearing: lerpAngle(this.turnFrom, this.turnTo, k),
    };
  }

  settled(now: number): boolean {
    return now - this.posAt >= this.posMs && now - this.turnAt >= TURN_MS;
  }

  /** Mode économie : aller directement à la dernière position. */
  finish(): void {
    this.from = this.to;
    this.posMs = 0;
    this.turnFrom = this.turnTo;
  }
}

type Line = Pick<Route, 'coords' | 'cum'>;

function pointAt({ coords, cum }: Line, along: number): LngLat {
  const last = coords.length - 1;
  if (along <= 0) return coords[0] as LngLat;
  if (along >= (cum[last] as number)) return coords[last] as LngLat;
  let i = 1;
  while ((cum[i] as number) < along) i++;
  const a = coords[i - 1] as LngLat;
  const b = coords[i] as LngLat;
  const len = (cum[i] as number) - (cum[i - 1] as number);
  const t = len > 0 ? (along - (cum[i - 1] as number)) / len : 0;
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}

/** Portion du tracé entre deux distances parcourues ; vide si elle est nulle. */
export function sliceRoute(line: Line, fromM: number, toM: number): LngLat[] {
  const total = line.cum[line.cum.length - 1] ?? 0;
  const a = Math.max(0, fromM);
  const b = Math.min(total, toM);
  if (line.coords.length < 2 || b <= a) return [];
  const inside = line.coords.filter((_, i) => (line.cum[i] as number) > a && (line.cum[i] as number) < b);
  return [pointAt(line, a), ...inside, pointAt(line, b)];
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
