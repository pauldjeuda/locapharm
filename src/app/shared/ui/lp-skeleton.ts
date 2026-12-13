import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** Lignes fantômes ; n'apparaissent qu'au-delà de 150 ms (le parent décide avec `delayed`). */
@Component({
  selector: 'lp-skeleton',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flex flex-col gap-4 px-5 py-2" role="status" aria-busy="true" [attr.aria-label]="label()">
      @for (r of rows(); track r) {
        <div class="flex items-center gap-3 rounded-[28px] bg-lp-card p-5">
          <div class="flex flex-1 flex-col gap-2">
            <div class="h-4 w-3/4 animate-pulse rounded-full bg-lp-chip"></div>
            <div class="h-3 w-1/2 animate-pulse rounded-full bg-lp-chip"></div>
          </div>
          <div class="h-12 w-12 animate-pulse rounded-full bg-lp-chip"></div>
          <div class="h-12 w-12 animate-pulse rounded-full bg-lp-chip"></div>
        </div>
      }
    </div>
  `,
})
export class LpSkeleton {
  readonly count = input(4);
  readonly label = input('');
  protected rows(): number[] {
    return Array.from({ length: this.count() }, (_, i) => i);
  }
}
