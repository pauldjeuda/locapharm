import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Router } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { DataService } from '../../core/data/data.service';
import type { Status } from '../../core/models/types';
import { LpStatusBadge } from '../../shared/ui/lp-status-badge';
import { LpTopBar } from '../../shared/ui/lp-top-bar';

const ROWS: { key: string; status: Status }[] = [
  { key: 'garde', status: { kind: 'garde', until: 0, source: '', retrievedAt: '' } },
  { key: 'ouverte', status: { kind: 'ouverte', basis: 'horaires' } },
  { key: 'fermee', status: { kind: 'fermee', basis: 'horaires' } },
];

@Component({
  selector: 'lp-help-status-page',
  imports: [LpTopBar, LpStatusBadge, TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'ion-page' },
  template: `
    <div class="lp-scroll lp-scroll-pad">
      <lp-top-bar [back]="true" [emergency]="false" [title]="'help.title' | transloco" (backPressed)="back()" />
      <div class="mx-auto flex max-w-[560px] flex-col gap-5 px-5">
        <p class="text-[16px] leading-6">{{ 'help.intro' | transloco }}</p>
        @for (r of rows(); track r.key) {
          <section class="flex flex-col items-start gap-2 rounded-[28px] bg-lp-card p-5">
            <lp-status-badge [status]="r.status" />
            <p class="text-[14px] leading-5 lp-wrap">{{ 'help.' + r.key | transloco }}</p>
          </section>
        }
        @if (!data.dutyAvailable()) {
          <p class="text-[14px] leading-5 text-lp-muted">{{ 'help.unknownDuty' | transloco }}</p>
        }
      </div>
    </div>
  `,
})
export class HelpStatusPage {
  private readonly router = inject(Router);
  protected readonly data = inject(DataService);
  protected readonly rows = computed(() => ROWS.filter((r) => r.key !== 'garde' || this.data.dutyAvailable()));

  protected back(): void {
    if (history.length > 1) history.back();
    else void this.router.navigateByUrl('/tabs/settings');
  }
}
