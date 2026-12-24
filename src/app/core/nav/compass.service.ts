import { Injectable, signal } from '@angular/core';

interface OrientationEvent extends DeviceOrientationEvent {
  webkitCompassHeading?: number;
  webkitCompassAccuracy?: number;
}

const rad = (d: number): number => (d * Math.PI) / 180;

/**
 * Cap visé d'après l'orientation du téléphone. `360 - alpha` n'est juste que posé à plat : on additionne la direction du haut
 * de l'écran et celle du dos du téléphone, ce qui reste exact incliné ou tenu debout.
 */
export function headingFrom(alpha: number, beta: number, gamma: number): number | null {
  const [a, b, g] = [rad(alpha), rad(beta), rad(gamma)];
  const east = -Math.sin(a) * Math.cos(b) - Math.cos(a) * Math.sin(g) - Math.sin(a) * Math.sin(b) * Math.cos(g);
  const north = Math.cos(a) * Math.cos(b) - Math.sin(a) * Math.sin(g) + Math.cos(a) * Math.sin(b) * Math.cos(g);
  return Math.hypot(east, north) < 0.2 ? null : ((Math.atan2(east, north) * 180) / Math.PI + 360) % 360;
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
    // Précision négative : boussole non étalonnée, valeur sans signification.
    if (typeof o.webkitCompassHeading === 'number') {
      if ((o.webkitCompassAccuracy ?? 0) >= 0) h = o.webkitCompassHeading;
    } else if (o.absolute && typeof o.alpha === 'number') h = headingFrom(o.alpha, o.beta ?? 0, o.gamma ?? 0);
    if (h === null || !Number.isFinite(h)) return;
    this.last = now;
    // Écran tourné en paysage : le haut de l'affichage n'est plus le haut du téléphone.
    this.heading.set((h + (globalThis.screen?.orientation?.angle ?? 0)) % 360);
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
