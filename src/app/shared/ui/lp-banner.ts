import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { LpIcon } from './lp-icon';

export type BannerTone = 'info' | 'warning' | 'error';

@Component({
  selector: 'lp-banner',
  imports: [LpIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div [class]="classes()" [attr.role]="tone() === 'error' ? 'alert' : 'status'">
      <lp-icon [name]="icon()" [size]="20" />
      <div class="min-w-0 flex-1 text-[14px] leading-5 lp-wrap"><ng-content /></div>
    </div>
  `,
})
export class LpBanner {
  readonly tone = input<BannerTone>('info');
  protected readonly icon = computed(() =>
    this.tone() === 'error'
      ? 'alert-circle-outline'
      : this.tone() === 'warning'
        ? 'warning'
        : 'information-circle-outline',
  );
  protected readonly classes = computed(() => {
    const base = 'flex items-start gap-3 rounded-2xl px-4 py-3';
    const t: Record<BannerTone, string> = {
      info: 'bg-lp-chip text-lp-fg',
      warning: 'bg-[#E8F5DC] text-[#1F3318] dark:bg-[#2B3A26] dark:text-lp-fg',
      error: 'bg-[#FFDAD6] text-[#93000A] dark:bg-[#5A1E1B] dark:text-[#FFDAD6]',
    };
    return `${base} ${t[this.tone()]}`;
  });
}
