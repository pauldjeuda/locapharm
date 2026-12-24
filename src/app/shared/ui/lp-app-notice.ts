import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { DataService } from '../../core/data/data.service';
import { SettingsService } from '../../core/system/settings.service';
import { LpBanner } from './lp-banner';

/** Consignes de l'éditeur reçues avec les données : version trop ancienne, message. Rien d'affiché sans consigne. */
@Component({
  selector: 'lp-app-notice',
  imports: [LpBanner, TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (data.updateRequired()) {
      <lp-banner tone="warning" class="mb-3 block"
        ><strong class="block">{{ 'system.updateTitle' | transloco }}</strong
        >{{ 'system.updateText' | transloco }}</lp-banner
      >
    }
    @if (text(); as msg) {
      <lp-banner tone="info" class="mb-3 block"
        ><strong class="block">{{ 'system.notice' | transloco }}</strong
        >{{ msg }}</lp-banner
      >
    }
  `,
})
export class LpAppNotice {
  protected readonly data = inject(DataService);
  private readonly settings = inject(SettingsService);
  protected readonly text = computed(() => this.data.notice()?.[this.settings.all().lang] ?? null);
}
