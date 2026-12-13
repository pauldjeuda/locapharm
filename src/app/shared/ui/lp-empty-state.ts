import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { LpIcon } from './lp-icon';

@Component({
  selector: 'lp-empty-state',
  imports: [LpIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flex flex-col items-center gap-3 px-6 py-10 text-center" role="status">
      <span class="flex h-16 w-16 items-center justify-center rounded-full bg-lp-chip text-lp-fg"
        ><lp-icon [name]="icon()" [size]="28"
      /></span>
      <h2 class="font-syne text-[20px] font-bold leading-[26px] lp-wrap">{{ title() }}</h2>
      @if (text()) {
        <p class="max-w-sm text-[14px] leading-5 text-lp-muted lp-wrap">{{ text() }}</p>
      }
      <div class="mt-2 flex w-full max-w-xs flex-col gap-2"><ng-content /></div>
    </div>
  `,
})
export class LpEmptyState {
  readonly icon = input('information-circle-outline');
  readonly title = input.required<string>();
  readonly text = input('');
}
