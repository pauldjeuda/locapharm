import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, input } from '@angular/core';
import { Router } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { APP_CONFIG } from '../../core/config/app-config';
import { DataService } from '../../core/data/data.service';
import { toPharmacyView } from '../../core/data/to-pharmacy-view';
import { NavigationService } from '../../core/nav/navigation.service';
import { ActionsService } from '../../core/system/actions.service';
import { PlatformService } from '../../core/system/platform.service';
import { LpIcon } from '../../shared/ui/lp-icon';

/** Arrivée : vérification de sécurité, appel, signalement d'un problème d'accès (par e-mail, rien n'est envoyé en silence). */
@Component({
  selector: 'lp-arrived-page',
  imports: [LpIcon, TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'ion-page' },
  template: `
    <div
      class="flex h-full w-full flex-col overflow-y-auto bg-lp-bg px-5 pb-[max(var(--lp-safe-bottom),20px)] pt-[max(var(--lp-safe-top),32px)] text-lp-fg"
    >
      <div class="flex flex-1 flex-col items-center justify-center text-center">
        <div class="flex h-24 w-24 items-center justify-center rounded-full bg-lp-accent text-lp-ink">
          <lp-icon name="checkmark" [size]="52" />
        </div>
        <h1 class="mt-6 text-[28px] font-bold">{{ 'nav.arrivedTitle' | transloco }}</h1>
        <p class="mt-2 text-[18px] font-semibold">{{ p()?.name }}</p>
        @if (address()) {
          <p class="text-[14px] text-lp-muted">{{ address() }}</p>
        }
      </div>
      <div class="mt-6 flex items-start gap-3 rounded-2xl bg-lp-chip p-4">
        <lp-icon name="shield-checkmark-outline" [size]="24" />
        <div>
          <div class="text-[14px] font-semibold">{{ 'nav.safetyTitle' | transloco }}</div>
          <div class="text-[14px] text-lp-muted">{{ 'nav.safetyText' | transloco }}</div>
        </div>
      </div>
      @if (canCall()) {
        <button
          type="button"
          class="mt-4 flex min-h-[56px] w-full items-center justify-center gap-2 rounded-full bg-lp-ink text-[14px] font-semibold text-lp-onink"
          (click)="call()"
        >
          <lp-icon name="call" [size]="20" /> {{ 'nav.callPharmacy' | transloco }}
        </button>
      }
      <button
        type="button"
        class="mt-3 min-h-[56px] w-full rounded-full border-2 border-lp-ink text-[14px] font-semibold"
        (click)="done()"
      >
        {{ 'nav.finishRide' | transloco }}
      </button>
      @if (cfg.contactEmail) {
        <button
          type="button"
          class="mt-3 py-2 text-center text-[14px] font-semibold text-lp-muted underline"
          (click)="report()"
        >
          {{ 'nav.reportAccess' | transloco }}
        </button>
      }
    </div>
  `,
})
export class ArrivedPage {
  readonly lpId = input.required<string>();
  protected readonly cfg = inject(APP_CONFIG);
  private readonly nav = inject(NavigationService);
  private readonly data = inject(DataService);
  private readonly actions = inject(ActionsService);
  private readonly platform = inject(PlatformService);
  private readonly router = inject(Router);
  private readonly t = inject(TranslocoService);

  protected readonly p = computed(() => this.data.byId(this.lpId()) ?? this.nav.dest() ?? undefined);
  private readonly vm = computed(() => {
    const p = this.p();
    return p ? toPharmacyView(p, { status: null, distanceM: null }) : null;
  });
  protected readonly address = computed(() => this.vm()?.addressLine ?? '');
  protected readonly canCall = computed(() => !!this.vm()?.canCall);

  constructor() {
    // Sortie par le bouton retour du téléphone : même nettoyage que « Terminer ».
    inject(DestroyRef).onDestroy(() => {
      if (this.nav.phase() === 'arrived') this.nav.finish();
    });
  }

  protected call(): void {
    const p = this.p();
    if (p) this.actions.call(p);
  }

  protected done(): void {
    this.nav.finish();
    void this.router.navigate(['/tabs/map'], { replaceUrl: true });
  }

  protected report(): void {
    const p = this.p();
    this.platform.mailto(
      this.cfg.contactEmail,
      `Locapharm — ${this.t.translate('nav.reportAccess')}`,
      `${p?.name ?? ''} (${this.lpId()})\n`,
    );
  }
}
