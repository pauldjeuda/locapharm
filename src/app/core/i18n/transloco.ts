import { Injectable, isDevMode } from '@angular/core';
import { provideTransloco, type Translation, type TranslocoLoader } from '@jsverse/transloco';
import { Observable, of } from 'rxjs';
import en from '../../../i18n/en.json';
import fr from '../../../i18n/fr.json';

/** Traductions incluses dans le paquet : aucun appel réseau, aucun flash de texte manquant. */
@Injectable({ providedIn: 'root' })
export class InlineLoader implements TranslocoLoader {
  getTranslation(lang: string): Observable<Translation> {
    return of((lang === 'en' ? en : fr) as Translation);
  }
}

export const provideI18n = (initial: 'fr' | 'en') =>
  provideTransloco({
    config: {
      availableLangs: ['fr', 'en'],
      defaultLang: initial,
      fallbackLang: 'fr',
      reRenderOnLangChange: true,
      prodMode: !isDevMode(),
    },
    loader: InlineLoader,
  });
