import { Injectable, signal } from '@angular/core';

interface OrientationEvent extends DeviceOrientationEvent {
  webkitCompassHeading?: number;
}

/** Boussole du téléphone (cap magnétique en degrés), active seulement pendant le guidage. */
@Injectable({ providedIn: 'root' })
export class CompassService {
  readonly heading = signal<number | null>(null);
  private listening = false;
  private last = 0;
  private readonly handler = (e: Event): void => {
    const o = e as OrientationEvent;
    const now = performance.now();
    if (now - this.last < 200) return;
    let h: number | null = null;
    if (typeof o.webkitCompassHeading === 'number') h = o.webkitCompassHeading;
    else if (o.absolute && typeof o.alpha === 'number') h = (360 - o.alpha) % 360;
    if (h === null || !Number.isFinite(h)) return;
    this.last = now;
    this.heading.set(h);
  };

  /** À appeler depuis un appui : iOS n'accorde la boussole qu'à la suite d'un geste de l'utilisateur. */
  start(): void {
    if (this.listening || typeof window === 'undefined') return;
    this.listening = true;
    const ask = (
      globalThis.DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> } | undefined
    )?.requestPermission;
    if (!ask) {
      this.listen();
      return;
    }
    void ask()
      .then((r) => {
        if (r === 'granted' && this.listening) this.listen();
      })
      .catch(() => undefined);
  }

  private listen(): void {
    window.addEventListener('deviceorientationabsolute', this.handler as EventListener, true);
    window.addEventListener('deviceorientation', this.handler as EventListener, true);
  }

  stop(): void {
    if (!this.listening) return;
    this.listening = false;
    window.removeEventListener('deviceorientationabsolute', this.handler as EventListener, true);
    window.removeEventListener('deviceorientation', this.handler as EventListener, true);
    this.heading.set(null);
  }
}
