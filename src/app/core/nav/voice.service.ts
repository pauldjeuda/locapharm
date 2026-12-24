import { Injectable, computed, inject, signal } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { TextToSpeech } from '@capacitor-community/text-to-speech';
import { LogService } from '../system/log.service';
import { SettingsService } from '../system/settings.service';

/**
 * Consignes vocales, en français ou en anglais. Dans l'application : voix du téléphone (le WebView d'Android n'a pas de
 * synthèse vocale, les consignes étaient donc muettes). Dans un navigateur : synthèse du navigateur.
 */
@Injectable({ providedIn: 'root' })
export class VoiceService {
  private readonly settings = inject(SettingsService);
  private readonly log = inject(LogService);
  private readonly native = Capacitor.isNativePlatform();
  readonly enabled = computed(() => this.settings.all().voice);
  /** La voix a été demandée mais le téléphone n'a pas pu la produire (aucune voix installée, par exemple). */
  readonly failed = signal(false);

  toggle(): boolean {
    const on = !this.enabled();
    this.settings.set('voice', on);
    if (!on) this.stop();
    return on;
  }

  speak(text: string): void {
    if (!this.enabled() || !text) return;
    void this.say(text);
  }

  private async say(text: string): Promise<void> {
    const lang = this.settings.all().lang === 'en' ? 'en-GB' : 'fr-FR';
    try {
      if (this.native) {
        // Une nouvelle consigne remplace l'ancienne (file vidée par défaut).
        await TextToSpeech.speak({ text, lang, rate: 1, category: 'playback' });
      } else {
        if (typeof speechSynthesis === 'undefined') throw new Error('synthèse vocale absente');
        speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(text);
        u.lang = lang;
        speechSynthesis.speak(u);
      }
      this.failed.set(false);
    } catch (e) {
      // La voix est un confort : jamais bloquante, mais l'utilisateur est prévenu.
      this.log.warn(`voix : ${e instanceof Error ? e.message : 'indisponible'}`);
      this.failed.set(true);
    }
  }

  stop(): void {
    if (this.native) void TextToSpeech.stop().catch(() => undefined);
    else if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel();
  }

  /** Android : écran système d'installation des voix. */
  install(): void {
    void TextToSpeech.openInstall().catch(() => undefined);
  }
}
