import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Share } from '@capacitor/share';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { DataService } from '../../core/data/data.service';
import { LocationService } from '../../core/location/location.service';
import { EmergencyService } from '../../core/system/emergency.service';
import { PlatformService } from '../../core/system/platform.service';
import { SettingsService } from '../../core/system/settings.service';
import { ToastService } from '../../core/system/toast.service';
import { LpBanner } from '../../shared/ui/lp-banner';
import { LpButton } from '../../shared/ui/lp-button';
import { LpSheet } from '../../shared/ui/lp-sheet';

/** Urgences : uniquement des numéros vérifiés (source et date dans emergency.json). Aucun numéro non vérifié n'est affiché. */
@Component({
  selector: 'lp-emergency-sheet',
  imports: [LpSheet, LpButton, LpBanner, TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <lp-sheet [open]="svc.open()" [label]="'emergency.title' | transloco" (openChange)="svc.open.set($event)">
      <div class="flex flex-col gap-4 pb-2">
        <p class="text-[14px] leading-5 text-lp-muted">{{ 'emergency.lead' | transloco }}</p>
        @for (n of numbers(); track n.id) {
          <div class="rounded-[28px] bg-lp-chip p-4">
            <p class="font-syne text-[16px] font-bold lp-wrap">{{ lang() === 'en' ? n.label.en : n.label.fr }}</p>
            <p class="mb-3 mt-1 text-[12px] text-lp-muted lp-wrap">
              {{ 'emergency.source' | transloco: { source: n.source, date: n.verifiedAt } }}
            </p>
            <lp-button variant="danger" (pressed)="platform.call(n.number)"
              ><span class="tabular">{{ 'emergency.callNumber' | transloco: { number: n.number } }}</span></lp-button
            >
          </div>
        } @empty {
          <lp-banner tone="warning">
            <strong class="block">{{ 'emergency.unavailableTitle' | transloco }}</strong>
            {{ 'emergency.unavailableText' | transloco }}
          </lp-banner>
        }
        <lp-button variant="outline" (pressed)="shareLocation()">{{ 'emergency.shareLocation' | transloco }}</lp-button>
      </div>
    </lp-sheet>
  `,
})
export class EmergencySheet {
  protected readonly svc = inject(EmergencyService);
  protected readonly platform = inject(PlatformService);
  private readonly data = inject(DataService);
  private readonly loc = inject(LocationService);
  private readonly toast = inject(ToastService);
  private readonly t = inject(TranslocoService);
  protected readonly lang = computed(() => inject(SettingsService).all().lang);
  protected readonly numbers = computed(() => this.data.data().emergency);

  protected async shareLocation(): Promise<void> {
    const p = this.loc.position();
    if (!p) {
      this.toast.show(this.t.translate('emergency.shareNoPosition'));
      return;
    }
    const url = `https://www.openstreetmap.org/?mlat=${p.lat}&mlon=${p.lon}#map=18/${p.lat}/${p.lon}`;
    await Share.share({ text: this.t.translate('emergency.shareText', { url }) }).catch(() => undefined);
  }
}
