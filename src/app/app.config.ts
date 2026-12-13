import { type ApplicationConfig, provideAppInitializer, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { provideIonicAngular } from '@ionic/angular';
import { provideI18n } from './core/i18n/transloco';
import { MapStyleProvider, OpenFreeMapStyle } from './core/map/map-style';
import { readInitialLang } from './core/system/settings.service';
import { routes } from './app.routes';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes, withComponentInputBinding()),
    provideIonicAngular({
      mode: 'md',
      animated: !matchMedia('(prefers-reduced-motion: reduce)').matches,
      swipeBackEnabled: true,
    }),
    provideI18n(readInitialLang()),
    { provide: MapStyleProvider, useExisting: OpenFreeMapStyle },
    provideAppInitializer(() => undefined),
  ],
};
