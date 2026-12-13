import { Injectable, inject, signal } from '@angular/core';
import { SettingsService } from '../system/settings.service';

/** Consignes vocales (synthèse du système), en français ou en anglais, coupables. Silencieux si non disponible. */
@Injectable({ providedIn: 'root' })
export class VoiceService {
  private readonly settings = inject(SettingsService);
  readonly enabled = signal(true);
  readonly available = typeof speechSynthesis !== 'undefined';

  speak(text: string): void {
    if (!this.enabled() || !this.available || !text) return;
    try {
      speechSynthesis.cancel(); // une nouvelle consigne annule l'ancienne
      const u = new SpeechSynthesisUtterance(text);
      u.lang = this.settings.all().lang === 'en' ? 'en-GB' : 'fr-FR';
      speechSynthesis.speak(u);
    } catch {
      /* la voix est un confort : jamais bloquante */
    }
  }

  stop(): void {
    if (this.available) speechSynthesis.cancel();
  }
}
