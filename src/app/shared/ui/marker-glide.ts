import type { Marker } from 'maplibre-gl';
import { SmoothPose } from '../../core/nav/smooth-pose';

/** Fait glisser un repère vers sa nouvelle position au lieu de le faire sauter ; ne tourne que pendant le mouvement. */
export class MarkerGlide {
  private readonly pose = new SmoothPose();
  private frame = 0;

  constructor(private readonly marker: () => Marker | undefined) {}

  to(lon: number, lat: number, direct: boolean): void {
    this.pose.set({ lon, lat, bearing: 0 }, performance.now());
    if (direct) this.pose.finish();
    if (!this.frame) this.step();
  }

  stop(): void {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
  }

  private step(): void {
    this.frame = 0;
    const now = performance.now();
    const p = this.pose.at(now);
    this.marker()?.setLngLat([p.lon, p.lat]);
    if (!this.pose.settled(now)) this.frame = requestAnimationFrame(() => this.step());
  }
}
