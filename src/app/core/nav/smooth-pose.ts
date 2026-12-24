import { angleDiff, bearingDeg, distM, offsetM, pointAlong, shiftBy } from './geom';
import type { LngLat, Route } from './route';

type Line = Pick<Route, 'coords' | 'cum'>;

export interface Pose {
  lon: number;
  lat: number;
  bearing: number;
  /** Sur le tracé : le repère suit la rue, virages compris, au lieu de couper en ligne droite. */
  path?:
    | {
        line: Line;
        along: number;
        /** Vitesse mesurée ; 0 si inconnue ou à l'arrêt */
        speedMps: number;
        /** Le repère s'oriente comme la rue, à chaque image */
        aligned?: boolean;
      }
    | undefined;
}

/** Au-delà, ce n'est pas un déplacement mais une correction : pas d'animation à travers la ville. */
const TELEPORT_M = 300;
const STEP_S = 1 / 120;
/** Application restée en pause plus longtemps : on se place directement au bon endroit. */
const GAP_S = 2;
const TURN_RATE = 5;
const OFFSET_TAU_S = 0.45;
/** En roulant, une petite correction vers l'arrière se rattrape en ralentissant : le repère ne recule pas. */
const BACK_M = 12;

/**
 * Mouvement continu du repère. Le GPS donne une position par seconde, avec de l'avance ou du retard : relier les positions
 * une à une fait avancer le repère par à-coups. Ici il a une vitesse propre, comme un véhicule : il roule à la vitesse
 * mesurée et corrige doucement son écart à la dernière position (ressort amorti sans rebond). Vitesse et cap ne sautent
 * jamais. Pur : l'heure est fournie par l'appelant.
 */
export class SmoothPose {
  private started = false;
  private now = 0;
  /** Dernière position reçue */
  private sampleAt = 0;
  private horizon = 1.2;
  // Sur le tracé
  private line: Line | null = null;
  private along = 0;
  private x = 0;
  private u = 0;
  private speed = 0;
  private measured = false;
  private aligned = false;
  // Hors du tracé : mètres est et nord depuis `ref`
  private ref: LngLat = [0, 0];
  private goal = { x: 0, y: 0 };
  private at2 = { x: 0, y: 0 };
  private vel = { x: 0, y: 0 };
  private goalVel = { x: 0, y: 0 };
  /** Écart résorbé en douceur quand le repère rejoint ou quitte un tracé */
  private offset = { x: 0, y: 0 };
  private bearing = 0;
  private bearingTo = 0;
  private spin = 0;

  get active(): boolean {
    return this.started;
  }

  set(p: Pose, now: number): void {
    const to: LngLat = [p.lon, p.lat];
    if (!this.started) {
      this.started = true;
      this.now = now;
      this.bearing = p.bearing;
      this.jump(p, now);
      return;
    }
    this.advance(now);
    if (distM(this.point(), to) > TELEPORT_M) {
      this.jump(p, now);
      this.bearing = this.bearingTo = p.bearing;
      return;
    }
    this.bearingTo = p.bearing;
    this.aligned = p.path?.aligned ?? false;
    if (p.path) this.onPath(p.path, now);
    else this.free(to, now);
  }

  at(now: number): Pose {
    this.advance(now);
    const [lon, lat] = this.point();
    return { lon, lat, bearing: this.bearing };
  }

  /** Distance parcourue affichée ; null hors du tracé. */
  progress(now: number): number | null {
    this.advance(now);
    return this.line ? this.x : null;
  }

  settled(now: number): boolean {
    this.advance(now);
    const t = this.target();
    const still = this.line
      ? Math.abs(t.x - this.x) < 0.05 && Math.abs(this.u) < 0.05 && t.v === 0
      : Math.hypot(this.goal.x - this.at2.x, this.goal.y - this.at2.y) < 0.05 &&
        Math.hypot(this.vel.x, this.vel.y) < 0.05 &&
        this.age() > this.horizon * 2;
    return (
      still &&
      Math.hypot(this.offset.x, this.offset.y) < 0.05 &&
      Math.abs(angleDiff(this.bearing, this.heading())) < 0.2 &&
      Math.abs(this.spin) < 0.5
    );
  }

  /** Aller directement à la dernière position. */
  finish(): void {
    this.x = this.along;
    this.at2 = { ...this.goal };
    this.offset = { x: 0, y: 0 };
    this.stop();
    this.speed = 0;
    this.goalVel = { x: 0, y: 0 };
    this.bearing = this.heading();
  }

  private stop(): void {
    this.u = this.spin = 0;
    this.vel = { x: 0, y: 0 };
  }

  private jump(p: Pose, now: number): void {
    this.line = p.path?.line ?? null;
    this.x = this.along = p.path?.along ?? 0;
    this.speed = p.path?.speedMps ?? 0;
    this.measured = this.speed > 0;
    this.aligned = p.path?.aligned ?? false;
    this.ref = [p.lon, p.lat];
    this.goal = { x: 0, y: 0 };
    this.at2 = { x: 0, y: 0 };
    this.goalVel = { x: 0, y: 0 };
    this.offset = { x: 0, y: 0 };
    this.stop();
    this.u = this.speed;
    this.bearingTo = p.bearing;
    this.sampleAt = now;
  }

  private onPath(path: NonNullable<Pose['path']>, now: number): void {
    const dt = this.age();
    if (this.line !== path.line) {
      // Départ du tracé, ou itinéraire recalculé : on part d'où le repère est affiché.
      const shown = this.point();
      const v = this.line ? this.u : Math.hypot(this.vel.x, this.vel.y);
      this.line = path.line;
      this.x = path.along;
      this.u = path.speedMps || v;
      this.offset = offsetM(pointAlong(path.line, path.along), shown);
      this.speed = path.speedMps;
    } else if (path.along === this.along && path.speedMps === this.speed && this.measured === path.speedMps > 0) {
      return; // Seule la boussole a bougé.
    } else if (path.speedMps === 0 && dt > 0.2) {
      // Vitesse non mesurée : estimée sur les dernières positions, sans croire un à-coup isolé.
      const est = Math.max(0, (path.along - this.along) / dt);
      this.speed = est < 0.4 ? 0 : this.speed * 0.5 + est * 0.5;
    } else this.speed = path.speedMps;
    this.measured = path.speedMps > 0;
    this.along = path.along;
    this.sample(dt, now);
  }

  private free(to: LngLat, now: number): void {
    const dt = this.age();
    if (this.line) {
      const shown = this.point();
      const b = (this.bearing * Math.PI) / 180;
      this.line = null;
      this.ref = shown;
      this.at2 = { x: 0, y: 0 };
      this.offset = { x: 0, y: 0 };
      this.vel = { x: this.u * Math.sin(b), y: this.u * Math.cos(b) };
      this.goalVel = { x: 0, y: 0 };
      this.goal = offsetM(this.ref, to);
    } else {
      const g = offsetM(this.ref, to);
      const moved = Math.hypot(g.x - this.goal.x, g.y - this.goal.y);
      if (moved < 0.01) return;
      // Moins de 2 m : tremblement du GPS à l'arrêt, pas un déplacement.
      const k = moved > 2 && dt > 0.2 ? 0.5 / dt : 0;
      this.goalVel = {
        x: this.goalVel.x * 0.5 + (g.x - this.goal.x) * k,
        y: this.goalVel.y * 0.5 + (g.y - this.goal.y) * k,
      };
      this.goal = g;
    }
    this.sample(dt, now);
  }

  private sample(dt: number, now: number): void {
    this.horizon = Math.min(2.5, Math.max(1, dt * 1.4));
    this.sampleAt = now;
  }

  private age(): number {
    return Math.max(0, (this.now - this.sampleAt) / 1000);
  }

  /** Temps pendant lequel on prolonge la dernière position. Vitesse seulement estimée : l'avance est ensuite rendue. */
  private lead(measured: boolean): { s: number; on: number } {
    const a = this.age();
    if (a <= this.horizon) return { s: a, on: 1 };
    if (measured) return { s: this.horizon, on: 0 };
    return { s: Math.max(0, this.horizon - (a - this.horizon)), on: 0 };
  }

  private target(): { x: number; v: number } {
    const { s, on } = this.lead(this.measured);
    const total = this.line?.cum[this.line.cum.length - 1] ?? 0;
    const x = Math.min(total, this.along + this.speed * s);
    return { x, v: x >= total ? 0 : this.speed * on };
  }

  private heading(): number {
    const { line } = this;
    if (!line || !this.aligned) return this.bearingTo;
    const total = line.cum[line.cum.length - 1] ?? 0;
    const a = Math.max(0, Math.min(total - 5, this.x - 4));
    const b = Math.min(total, this.x + Math.max(8, this.speed * 0.9));
    return b - a < 3 ? this.bearingTo : bearingDeg(pointAlong(line, a), pointAlong(line, b));
  }

  private point(): LngLat {
    if (!this.line) return shiftBy(this.ref, this.at2.x, this.at2.y);
    return shiftBy(pointAlong(this.line, this.x), this.offset.x, this.offset.y);
  }

  private advance(now: number): void {
    let left = (now - this.now) / 1000;
    if (left <= 0) return;
    if (left > GAP_S) {
      this.now = now;
      const t = this.target();
      this.x = t.x;
      this.at2 = { ...this.goal };
      this.offset = { x: 0, y: 0 };
      this.stop();
      this.u = t.v;
      this.bearing = this.heading();
      return;
    }
    const start = this.now;
    let done = 0;
    while (left > 1e-9) {
      const h = Math.min(STEP_S, left);
      left -= h;
      done += h;
      this.now = start + done * 1000;
      this.step(h);
    }
    this.now = now;
  }

  private step(h: number): void {
    if (this.line) {
      const t = this.target();
      // Plus vif en voiture, plus doux à pied, où quelques mètres d'erreur représentent plusieurs secondes de marche.
      const w = 1 + Math.min(1.6, this.speed / 7);
      const gap = t.x - this.x;
      this.u += (w * w * gap + 2 * w * (t.v - this.u)) * h;
      if (this.speed > 0.3 && gap > -BACK_M) this.u = Math.max(0, this.u);
      this.x = Math.max(0, this.x + this.u * h);
      const k = Math.exp(-h / OFFSET_TAU_S);
      this.offset = { x: this.offset.x * k, y: this.offset.y * k };
    } else {
      const w = 1.8;
      const { s, on } = this.lead(false);
      for (const c of ['x', 'y'] as const) {
        const gap = this.goal[c] + this.goalVel[c] * s - this.at2[c];
        this.vel[c] += (w * w * gap + 2 * w * (this.goalVel[c] * on - this.vel[c])) * h;
        this.at2[c] += this.vel[c] * h;
      }
    }
    const turn = angleDiff(this.bearing, this.heading());
    this.spin += (TURN_RATE * TURN_RATE * turn - 2 * TURN_RATE * this.spin) * h;
    this.bearing = (((this.bearing + this.spin * h) % 360) + 360) % 360;
  }
}
