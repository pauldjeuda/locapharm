import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Share } from '@capacitor/share';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { NATIONAL_NUMBERS } from '../../core/emergency/numbers';
import { DataService } from '../../core/data/data.service';
import { LocationService } from '../../core/location/location.service';
import { EmergencyService } from '../../core/system/emergency.service';
import { PlatformService } from '../../core/system/platform.service';
import { SettingsService } from '../../core/system/settings.service';
import { ToastService } from '../../core/system/toast.service';
import { LpIcon } from '../../shared/ui/lp-icon';
import { LpButton } from '../../shared/ui/lp-button';
import { LpSheet } from '../../shared/ui/lp-sheet';

/** Urgences : numéros nationaux embarqués (D-018) + numéros publiés dans emergency.json s'ils diffèrent. */
@Component({
  selector: 'lp-emergency-sheet',
  imports: [LpSheet, LpButton, LpIcon, TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <lp-sheet [open]="svc.open()" [label]="'emergency.title' | transloco" (openChange)="svc.open.set($event)">
      <div class="flex flex-col gap-4 pb-2">
        <p class="text-[14px] leading-5 text-lp-muted">{{ 'emergency.lead' | transloco }}</p>
        <ul class="flex flex-col gap-2">
          @for (n of numbers(); track n.id) {
            <li>
              <button
                type="button"
                class="flex min-h-16 w-full items-center gap-3 rounded-[28px] bg-lp-chip p-3 pr-4 text-left active:opacity-80"
                [attr.aria-label]="'emergency.callNumber' | transloco: { number: n.number }"
                (click)="platform.call(n.number)"
              >
                <span
                  class="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-lp-card text-lp-danger"
                >
                  <lp-icon [name]="n.icon" [size]="22" />
                </span>
                <span class="min-w-0 flex-1">
                  <span class="block font-syne text-[16px] font-bold leading-5 lp-wrap">{{
                    lang() === 'en' ? n.label.en : n.label.fr
                  }}</span>
                  <span class="tabular block text-[20px] font-bold leading-6">{{ n.number }}</span>
                </span>
                <span
                  class="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-lp-danger text-white dark:text-[#3A0A06]"
                  aria-hidden="true"
                >
                  <lp-icon name="call" [size]="22" />
                </span>
              </button>
            </li>
          }
        </ul>
        <p class="text-[12px] leading-4 text-lp-muted">{{ 'emergency.footnote' | transloco }}</p>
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
  private readonly settings = inject(SettingsService);
  protected readonly lang = computed(() => this.settings.all().lang);
  protected readonly numbers = computed(() => {
    const known = new Set(NATIONAL_NUMBERS.map((n) => n.number));
    const extra = this.data
      .data()
      .emergency.filter((n) => !known.has(n.number))
      .map((n) => ({ id: n.id, number: n.number, icon: 'call' as const, label: n.label }));
    return [...NATIONAL_NUMBERS, ...extra];
  });

  protected async shareLocation(): Promise<void> {
    // Position pas encore connue : la chercher maintenant plutôt que de renoncer.
    if (!this.loc.position()) await this.loc.locate();
    const p = this.loc.position();
    if (!p) {
      this.toast.show(this.t.translate('emergency.shareNoPosition'));
      return;
    }
    const url = `https://www.openstreetmap.org/?mlat=${p.lat}&mlon=${p.lon}#map=18/${p.lat}/${p.lon}`;
    await Share.share({ text: this.t.translate('emergency.shareText', { url }) }).catch(() => undefined);
  }
}
