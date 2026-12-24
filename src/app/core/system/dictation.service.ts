import { Injectable, inject, signal } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { SettingsService } from './settings.service';

interface Recognition {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
  start(): void;
  stop(): void;
}
type RecognitionCtor = new () => Recognition;

/**
 * Dictée vocale du navigateur. Absente du WebView Android ; sur iOS elle exige des autorisations micro que l'application ne
 * demande pas (iOS fermerait l'application). Dans l'application installée, le micro n'est donc pas proposé : celui du
 * clavier du téléphone remplit le même rôle.
 */
@Injectable({ providedIn: 'root' })
export class DictationService {
  private readonly settings = inject(SettingsService);
  readonly listening = signal(false);
  private rec: Recognition | undefined;

  private ctor(): RecognitionCtor | undefined {
    const w = globalThis as unknown as {
      SpeechRecognition?: RecognitionCtor;
      webkitSpeechRecognition?: RecognitionCtor;
    };
    return w.SpeechRecognition ?? w.webkitSpeechRecognition;
  }

  supported(): boolean {
    return !Capacitor.isNativePlatform() && !!this.ctor();
  }

  /** Écoute une fois ; renvoie le texte reconnu ou null (refus, silence, erreur). */
  listen(): Promise<string | null> {
    const C = this.ctor();
    if (!C || !this.supported()) return Promise.resolve(null);
    this.rec?.stop();
    return new Promise((resolve) => {
      const r = new C();
      this.rec = r;
      let text: string | null = null;
      r.lang = this.settings.all().lang === 'en' ? 'en-US' : 'fr-FR';
      r.interimResults = false;
      r.maxAlternatives = 1;
      r.onresult = (e) => {
        text = e.results[0]?.[0]?.transcript?.trim() || null;
      };
      r.onerror = () => undefined;
      r.onend = () => {
        this.listening.set(false);
        resolve(text);
      };
      this.listening.set(true);
      try {
        r.start();
      } catch {
        this.listening.set(false);
        resolve(null);
      }
    });
  }

  stop(): void {
    this.rec?.stop();
  }
}
