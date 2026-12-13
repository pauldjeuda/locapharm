import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { APP_CONFIG } from '../../core/config/app-config';
import { DataService } from '../../core/data/data.service';
import { LocationService } from '../../core/location/location.service';
import { LogService } from '../../core/system/log.service';
import { PlatformService } from '../../core/system/platform.service';
import { ToastService } from '../../core/system/toast.service';
import { LpButton } from '../../shared/ui/lp-button';
import { LpTopBar } from '../../shared/ui/lp-top-bar';

/** Journal local (500 lignes, sans position), copiable. Aucune télémétrie. */
@Component({
  selector: 'lp-diagnostics-page',
  imports: [LpTopBar, LpButton, TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'ion-page' },
  template: `
    <div class="lp-scroll lp-scroll-pad">
      <lp-top-bar [back]="true" [emergency]="false" [title]="'diagnostics.title' | transloco" (backPressed)="back()" />
      <div class="mx-auto flex max-w-[560px] flex-col gap-4 px-5">
        <p class="text-[14px] text-lp-muted">{{ 'diagnostics.intro' | transloco }}</p>
        <section class="rounded-[28px] bg-lp-card p-5 text-[14px]">
          <h2 class="mb-2 font-syne text-[16px] font-bold">{{ 'diagnostics.info' | transloco }}</h2>
          @for (r of info(); track r[0]) {
            <p class="flex justify-between gap-3">
              <span class="text-lp-muted">{{ r[0] }}</span><span class="tabular lp-wrap">{{ r[1] }}</span>
            </p>
          }
        </section>
        <pre class="max-h-96 overflow-auto rounded-2xl bg-lp-chip p-4 text-[11px] leading-4 tabular">{{
          text() || ('diagnostics.empty' | transloco)
        }}</pre>
        <lp-button variant="primary" (pressed)="copy()">{{ 'diagnostics.copy' | transloco }}</lp-button>
        <lp-button variant="outline" (pressed)="clear()">{{ 'diagnostics.clear' | transloco }}</lp-button>
      </div>
    </div>
  `,
})
export class DiagnosticsPage {
  private readonly log = inject(LogService);
  private readonly data = inject(DataService);
  private readonly loc = inject(LocationService);
  private readonly cfg = inject(APP_CONFIG);
  private readonly platform = inject(PlatformService);
  private readonly toast = inject(ToastService);
  private readonly t = inject(TranslocoService);
  private readonly router = inject(Router);
  private readonly rev = signal(0);
  protected readonly text = computed(() => (this.rev(), this.log.text()));
  protected readonly info = computed<[string, string][]>(() => [
    [this.t.translate('settings.version', { version: this.cfg.version }), ''],
    [this.t.translate('diagnostics.platform'), this.platform.platform],
    [this.t.translate('diagnostics.permission'), this.loc.permission()],
    [this.t.translate('diagnostics.pharmacies'), String(this.data.pharmacies().length)],
    [this.t.translate('diagnostics.coverages'), String(this.data.data().coverages.length)],
    [this.t.translate('settings.dataVersion'), this.data.version() ?? '-'],
  ]);

  protected async copy(): Promise<void> {
    await this.platform.copy(this.log.text());
    this.toast.show(this.t.translate('common.copied'));
  }
  protected clear(): void {
    this.log.clear();
    this.rev.update((n) => n + 1);
  }
  protected back(): void {
    if (history.length > 1) history.back();
    else void this.router.navigateByUrl('/tabs/settings');
  }
}
