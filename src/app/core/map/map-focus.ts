import { Injectable, signal } from '@angular/core';

/** Pharmacie à montrer sur la carte principale, demandée depuis un autre écran (« Voir sur la carte »). */
@Injectable({ providedIn: 'root' })
export class MapFocus {
  readonly lpId = signal<string | null>(null);
}
