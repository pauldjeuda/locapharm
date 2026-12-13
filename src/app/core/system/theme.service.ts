import { Injectable, signal } from '@angular/core';

/** État sombre effectif (réglage ou préférence système), tenu à jour par la racine de l'application. */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  readonly dark = signal(document.documentElement.classList.contains('dark'));
}
