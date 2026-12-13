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
    // R2 et R3 restent désactivées tant que leurs critères ne sont pas remplis (PLAN § 1.3, § 10.4).
    flags: { duty: true, route: false, navigation: false, reportForm: false },
    release: ENV.release,
  }),
});
