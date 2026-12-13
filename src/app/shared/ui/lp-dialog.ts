import { ChangeDetectionStrategy, Component, effect, inject } from '@angular/core';
import { DialogService } from '../../core/system/dialog.service';
import { LayerService } from '../../core/system/layer.service';
import { LpButton } from './lp-button';

@Component({
  selector: 'lp-dialog',
  imports: [LpButton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (dialog.request(); as r) {
      <div class="fixed inset-0 z-[80] flex items-center justify-center bg-[rgba(18,22,26,0.35)] p-5">
        <button
          type="button"
          class="absolute inset-0 cursor-default"
          tabindex="-1"
          aria-hidden="true"
          (click)="dialog.answer(false)"
        ></button>
        <div
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="lp-dlg-title"
          class="relative w-full max-w-sm rounded-[28px] bg-lp-card p-6 shadow-[0_8px_24px_rgba(18,22,26,0.08)]"
          (keydown.escape)="dialog.answer(false)"
        >
          <h2 id="lp-dlg-title" class="font-syne text-[20px] font-bold leading-[26px] lp-wrap">{{ r.title }}</h2>
          @if (r.text) {
            <p class="mt-2 text-[14px] leading-5 text-lp-muted lp-wrap">{{ r.text }}</p>
          }
          <div class="mt-6 flex flex-col gap-2">
            <lp-button [variant]="r.danger ? 'danger' : 'primary'" (pressed)="dialog.answer(true)">{{
              r.confirmLabel
            }}</lp-button>
            <lp-button variant="outline" (pressed)="dialog.answer(false)">{{ r.cancelLabel }}</lp-button>
          </div>
        </div>
      </div>
    }
  `,
})
export class LpDialog {
  protected readonly dialog = inject(DialogService);
  private readonly layers = inject(LayerService);
  private off: (() => void) | undefined;

  constructor() {
    effect(() => {
      if (this.dialog.request()) this.off = this.layers.register(() => this.dialog.answer(false));
      else {
        this.off?.();
        this.off = undefined;
      }
    });
  }
}
