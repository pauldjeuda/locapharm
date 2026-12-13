import { Injectable, inject } from '@angular/core';
import { APP_CONFIG } from '../config/app-config';
import { deriveDarkStyle } from './map-geo';

/** Fournisseur de style de carte : changer d'hébergeur (PMTiles, etc.) ne touche que cette classe. */
export abstract class MapStyleProvider {
  abstract style(theme: 'light' | 'dark'): Promise<object>;
}

@Injectable({ providedIn: 'root' })
export class OpenFreeMapStyle extends MapStyleProvider {
  private readonly cfg = inject(APP_CONFIG);
  private cache: { layers: { paint?: Record<string, unknown> }[] } | undefined;

  async style(theme: 'light' | 'dark'): Promise<object> {
    if (!this.cache) {
      const res = await fetch(this.cfg.tileStyleUrl, { credentials: 'omit', signal: AbortSignal.timeout(10_000) });
      if (!res.ok) throw new Error(`style HTTP ${res.status}`);
      this.cache = (await res.json()) as { layers: { paint?: Record<string, unknown> }[] };
    }
    return theme === 'dark' ? deriveDarkStyle(this.cache) : this.cache;
  }
}
