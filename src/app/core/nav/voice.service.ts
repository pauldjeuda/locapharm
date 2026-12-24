import { Injectable, computed, inject, signal } from '@angular/core';
import { registerPlugin } from '@capacitor/core';
import { TextToSpeech } from '@capacitor-community/text-to-speech';
import { LogService } from '../system/log.service';
import { PlatformService } from '../system/platform.service';
import { SettingsService } from '../system/settings.service';
import { pickAndroidVoice } from './voice-choice';

/** `default` : voix d'origine, un peu mécanique ; les deux autres se téléchargent dans les réglages de l'iPhone. */
export interface VoiceInfo {
  name: string;
  quality: 'default' | 'enhanced' | 'premium';
}

/** iPhone (`GuidanceVoice.swift`) : parle aussi en mode silencieux et écran verrouillé, et baisse la musique le temps de parler. */
interface GuidanceVoicePlugin {
  /** Choisit la voix et renvoie laquelle */
  prepare(o: { lang: string }): Promise<VoiceInfo>;
  speak(o: { text: string; lang: string }): Promise<void>;
  stop(): Promise<void>;
}
const GuidanceVoice = registerPlugin<GuidanceVoicePlugin>('GuidanceVoice');

/** Android : le moteur vocal met jusqu'à quelques secondes à démarrer après l'ouverture de l'application. */
const RETRY_MS = [300, 600, 1000, 1500, 2000];

/**
 * Consignes vocales, en français ou en anglais. Dans l'application : voix du téléphone (le WebView d'Android n'a pas de
 * synthèse vocale). Dans un navigateur : synthèse du navigateur.
 */
@Injectable({ providedIn: 'root' })
export class VoiceService {
  private readonly settings = inject(SettingsService);
  private readonly log = inject(LogService);
  private readonly platform = inject(PlatformService).platform;
  readonly enabled = computed(() => this.settings.all().voice);
  /** La voix a été demandée mais le téléphone n'a pas pu la produire (aucune voix installée, par exemple). */
  readonly failed = signal(false);
  /** Moteurs natifs, remplaçables dans les tests */
  api: { ios: GuidanceVoicePlugin; android: Pick<typeof TextToSpeech, 'speak' | 'stop' | 'getSupportedVoices'> } = {
    ios: GuidanceVoice,
    android: TextToSpeech,
  };
  /** Voix choisie, connue sur iPhone seulement */
  readonly info = signal<VoiceInfo | null>(null);
  /** Android : voix de femme trouvée, par langue */
  private readonly chosen = new Map<string, number>();
  /** Numéro de la dernière consigne : une consigne remplacée n'est ni retentée ni signalée en échec. */
  private turn = 0;

  toggle(): boolean {
    const on = !this.enabled();
    this.settings.set('voice', on);
    if (!on) this.stop();
    return on;
  }

  /** Réveille le moteur vocal avant le départ, pour que la première consigne parte sans attendre. */
  prepare(): void {
    if (!this.enabled()) return;
    if (this.platform === 'ios')
      void this.api.ios.prepare({ lang: this.lang() }).then(
        (v) => this.info.set(v?.name ? v : null),
        () => undefined,
      );
    else if (this.platform === 'android') {
      this.chosen.clear();
      void this.androidVoice();
    }
  }

  private async androidVoice(): Promise<number> {
    const lang = this.settings.all().lang;
    const known = this.chosen.get(lang);
    if (known !== undefined) return known;
    try {
      const { voices } = await this.api.android.getSupportedVoices();
      // Liste vide : le moteur vocal démarre encore, ne rien retenir.
      if (voices.length === 0) return -1;
      const i = pickAndroidVoice(voices, lang);
      this.chosen.set(lang, i);
      return i;
    } catch {
      return -1;
    }
  }

  speak(text: string): void {
    if (!this.enabled() || !text) return;
    void this.say(text, ++this.turn);
  }

  private lang(): string {
    return this.settings.all().lang === 'en' ? 'en-GB' : 'fr-FR';
  }

  private async say(text: string, turn: number): Promise<void> {
    try {
      if (this.platform === 'ios') await this.api.ios.speak({ text, lang: this.lang() });
      else if (this.platform === 'android') await this.sayAndroid(text, turn);
      else {
        if (typeof speechSynthesis === 'undefined') throw new Error('synthèse vocale absente');
        speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(text);
        u.lang = this.lang();
        speechSynthesis.speak(u);
      }
      if (turn === this.turn) this.failed.set(false);
    } catch (e) {
      if (turn !== this.turn) return;
      // La voix est un confort : jamais bloquante, mais l'utilisateur est prévenu.
      this.log.warn(`voix : ${e instanceof Error ? e.message : 'indisponible'}`);
      this.failed.set(true);
    }
  }

  private async sayAndroid(text: string, turn: number): Promise<void> {
    for (let i = 0; ; i++) {
      try {
        // Après trois échecs, la voix choisie est peut-être annoncée par Android sans être installée : voix par défaut.
        const voice = i < 3 ? await this.androidVoice() : -1;
        if (turn !== this.turn || !this.enabled()) return;
        // Une nouvelle consigne remplace l'ancienne (file vidée par défaut). Débit posé, comme un passager qui guide.
        return await this.api.android.speak({
          text,
          lang: this.lang(),
          rate: 0.95,
          category: 'playback',
          ...(voice >= 0 ? { voice } : {}),
        });
      } catch (e) {
        const wait = RETRY_MS[i];
        if (wait === undefined) throw e;
        await new Promise((r) => setTimeout(r, wait));
        if (turn !== this.turn || !this.enabled()) return;
      }
    }
  }

  stop(): void {
    this.turn++;
    if (this.platform === 'ios') void this.api.ios.stop().catch(() => undefined);
    else if (this.platform === 'android') void this.api.android.stop().catch(() => undefined);
    else if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel();
  }

  /** Android : écran système d'installation des voix. */
  install(): void {
    void TextToSpeech.openInstall().catch(() => undefined);
  }
}
