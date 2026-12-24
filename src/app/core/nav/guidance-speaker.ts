import { Injectable, inject } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import { FeaturesService } from '../system/features.service';
import { SettingsService } from '../system/settings.service';
import type { NavigationEngine, NavState } from './engine';
import { spokenInstruction, startInstruction } from './speech';
import type { Route } from './route';
import { VoiceService } from './voice.service';

/** Ce que dit le guidage, et quand : une consigne dite n'est ni répétée ni coupée par la suivante sans raison. */
@Injectable({ providedIn: 'root' })
export class GuidanceSpeaker {
  readonly voice = inject(VoiceService);
  private readonly features = inject(FeaturesService);
  private readonly settings = inject(SettingsService);
  private readonly t = inject(TranslocoService);
  private readonly tr = (k: string, p?: Record<string, string | number>): string => this.t.translate(k, p);

  /** Première phrase, dès « Démarrer ». */
  start(e: NavigationEngine, s: NavState, greet = true): void {
    e.said(s.distToNextM);
    const gap = s.joined ? 0 : s.offsetM;
    const text = startInstruction(e.route, s.nextStep, s.distToNextM, gap, this.settings.all(), this.tr);
    this.out(greet ? `${this.tr('nav.voiceStart')} ${text}` : text);
  }

  step(e: NavigationEngine | undefined, route: Route, s: NavState): void {
    // Répétition demandée : aucune annonce en cours, la distance suffit à choisir la formulation.
    const tier = s.announce?.tier ?? (s.distToNextM <= 30 ? 'now' : 'mid');
    e?.said(s.distToNextM);
    this.out(spokenInstruction(route, s.nextStep, s.distToNextM, tier, this.settings.all(), this.tr));
  }

  say(key: string): void {
    this.out(this.tr(key));
  }

  private out(text: string): void {
    if (this.features.on('voice')) this.voice.speak(text);
  }
}
