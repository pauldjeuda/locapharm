import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ToastService } from '../../core/system/toast.service';

@Component({
  selector: 'lp-toast',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="pointer-events-none fixed inset-x-0 bottom-28 z-[70] flex justify-center px-5" aria-live="polite">
      @if (toast.current(); as t) {
        <div
          class="pointer-events-auto flex max-w-[560px] items-center gap-3 rounded-full bg-lp-ink py-2 pl-5 pr-2 text-[14px] font-medium text-lp-onink shadow-[0_12px_36px_rgba(0,0,0,0.25)]"
        >
          <span class="lp-wrap">{{ t.text }}</span>
          @if (t.actionLabel) {
            <button
              type="button"
              class="min-h-[44px] rounded-full px-4 text-[14px] font-bold text-brand-lime dark:text-brand-ink dark:underline"
              (click)="t.action?.(); toast.dismiss(t.id)"
            >
              {{ t.actionLabel }}
            </button>
          }
        </div>
      }
    </div>
  `,
})
export class LpToast {
  protected readonly toast = inject(ToastService);
}
