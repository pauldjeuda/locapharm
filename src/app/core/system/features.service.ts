import { Injectable, inject, signal } from '@angular/core';
import { APP_CONFIG } from '../config/app-config';

/** Fonctions que l'éditeur peut couper à distance (data/app.json, liste contrôlée par scripts/data/lib/validate-lib.mjs). */
export type Feature = 'route' | 'navigation' | 'voice' | 'duty' | 'update';

/**
 * Une fonction défectueuse est coupée sans nouvelle version : son nom est ajouté à `disabled` dans le manifeste publié,
 * lu à la vérification suivante des données (au démarrage puis toutes les heures au plus).
 */
@Injectable({ providedIn: 'root' })
export class FeaturesService {
  private readonly flags = inject(APP_CONFIG).flags;
  /** Écrit par DataService à chaque lecture du manifeste. */
  readonly disabled = signal<readonly string[]>([]);

  on(f: Feature): boolean {
    if (this.disabled().includes(f)) return false;
    return f === 'voice' || f === 'update' ? true : this.flags[f];
  }
}
