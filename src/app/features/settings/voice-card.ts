import { ChangeDetectionStrategy, Component, DestroyRef, inject } from '@angular/core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { VoiceService } from '../../core/nav/voice.service';
import { LpButton } from '../../shared/ui/lp-button';

/** Voix du guidage : l'écouter sans partir, et savoir comment en obtenir une plus naturelle sur iPhone. */
@Component({
  selector: 'lp-voice-card',
  imports: [LpButton, TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (voice.enabled()) {
      <div class="flex flex-col gap-3">
        <lp-button variant="outline" (pressed)="listen()">{{ 'settings.voiceSample' | transloco }}</lp-button>
        @if (voice.info(); as v) {
          <p class="text-[12px] text-lp-muted">
            {{ 'settings.voiceUsed' | transloco: { name: v.name } }}
            @if (v.quality !== 'default') {
              ({{ 'settings.voiceNatural' | transloco }})
            }
          </p>
          @if (v.quality === 'default') {
            <p class="rounded-2xl bg-lp-chip px-4 py-3 text-[13px] leading-5 lp-wrap">
              {{ 'settings.voiceBetter' | transloco }}
            </p>
          }
        }
      </div>
    }
  `,
})
export class VoiceCard {
  protected readonly voice = inject(VoiceService);
  private readonly t = inject(TranslocoService);

  constructor() {
    this.voice.prepare();
    // Retour des réglages de l'iPhone : la voix qui vient d'être téléchargée est prise tout de suite.
    const back = (): void => {
      if (document.visibilityState === 'visible') this.voice.prepare();
    };
    document.addEventListener('visibilitychange', back);
    inject(DestroyRef).onDestroy(() => document.removeEventListener('visibilitychange', back));
  }

  protected listen(): void {
    this.voice.prepare();
    this.voice.speak(this.t.translate('settings.voiceSampleText'));
  }
}
