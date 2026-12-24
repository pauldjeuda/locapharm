import { Injectable, computed, inject, signal } from '@angular/core';
import { APP_CONFIG } from '../config/app-config';

const KEY = 'lp.routeConsent';

/**
 * Accord pour envoyer le trajet au service d'itinéraire. Il vaut pour le service nommé à l'écran : si l'éditeur change de
 * service, l'accord est redemandé. Il se retire dans Réglages.
 */
@Injectable({ providedIn: 'root' })
export class RoutingConsent {
  readonly service = new URL(inject(APP_CONFIG).routingEndpoints.car).host;
  private readonly granted = signal(localStorage.getItem(KEY));
  readonly given = computed(() => this.granted() === this.service);

  set(on: boolean): void {
    if (on) localStorage.setItem(KEY, this.service);
    else localStorage.removeItem(KEY);
    this.granted.set(on ? this.service : null);
  }
}
