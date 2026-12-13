import { InjectionToken } from '@angular/core';
import { ENV } from './env.generated';

export interface FeatureFlags {
  /** Gardes : activé seulement quand des couvertures autorisées sont publiées. */
  duty: boolean;
  route: boolean;
  navigation: boolean;
  reportForm: boolean;
}

export interface AppConfig {
  appId: string;
  version: string;
  dataBaseUrl: string;
  contactEmail: string;
  publisherName: string;
  tileStyleUrl: string;
  /** Services d'itinéraire (API compatible OSRM). Service de démonstration : voir docs/DECISIONS.md D-007. */
  routingEndpoints: Record<'foot' | 'car', string>;
  flags: FeatureFlags;
  release: boolean;
}

export const APP_VERSION = '1.0.0';

export const APP_CONFIG = new InjectionToken<AppConfig>('APP_CONFIG', {
  providedIn: 'root',
  factory: () => ({
    appId: 'cm.locapharm.app',
    version: APP_VERSION,
    dataBaseUrl: ENV.dataBaseUrl,
    contactEmail: ENV.contactEmail,
    publisherName: ENV.publisherName,
    tileStyleUrl: 'https://tiles.openfreemap.org/styles/positron',
    // Itinéraire et navigation : activés pour la version de test (D-007) ; recette terrain humaine requise avant la boutique (PLAN § 10.4).
    routingEndpoints: {
      foot: 'https://routing.openstreetmap.de/routed-foot/route/v1/driving/',
      car: 'https://routing.openstreetmap.de/routed-car/route/v1/driving/',
    },
    flags: { duty: true, route: true, navigation: true, reportForm: false },
    release: ENV.release,
  }),
});
