import { ChangeDetectionStrategy, Component, input, output, signal } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { LpIcon } from './lp-icon';

const REVEAL = 96;

/** Ligne glissable vers la gauche pour révéler « Retirer ». Une alternative accessible existe dans la carte (menu). */
@Component({
  selector: 'lp-swipe-row',
  imports: [LpIcon, TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="relative overflow-hidden rounded-[28px] bg-[#FFDAD6] shadow-[0_4px_20px_rgba(18,22,26,0.04)] dark:bg-[#5A1E1B]"
    >
      <button
        type="button"
        class="absolute inset-y-0 right-0 flex w-24 flex-col items-center justify-center gap-1 text-[12px] font-bold tracking-wider text-[#93000A] active:scale-95 dark:text-[#FFDAD6]"
        [attr.tabindex]="x() < 0 ? 0 : -1"
        [attr.aria-hidden]="x() < 0 ? null : true"
        (click)="remove.emit()"
      >
        <span class="flex h-11 w-11 items-center justify-center rounded-full bg-[#BA1A1A] text-white shadow-sm">
          <lp-icon name="trash-outline" [size]="20" />
        </span>
        {{ 'favorites.remove' | transloco }}
      </button>
      <div
        class="relative touch-pan-y rounded-[28px] bg-lp-card"
        [style.transform]="'translate3d(' + x() + 'px,0,0)'"
        [style.transition]="dragging() ? 'none' : 'transform 220ms cubic-bezier(.2,.8,.2,1)'"
        (pointerdown)="down($event)"
        (pointermove)="move($event)"
        (pointerup)="up($event)"
        (pointercancel)="up($event)"
      >
        <ng-content />
      </div>
    </div>
  `,
})
export class LpSwipeRow {
  readonly remove = output<void>();
  readonly disabled = input(false);
  protected readonly x = signal(0);
  protected readonly dragging = signal(false);
  private start = 0;
  private startX = 0;
  private startY = 0;
  private locked: 'h' | 'v' | null = null;

  protected down(e: PointerEvent): void {
    if (this.disabled()) return;
    this.start = this.x();
    this.startX = e.clientX;
    this.startY = e.clientY;
    this.locked = null;
    this.dragging.set(true);
  }

  protected move(e: PointerEvent): void {
    if (!this.dragging()) return;
    const dx = e.clientX - this.startX;
    const dy = e.clientY - this.startY;
    if (!this.locked && (Math.abs(dx) > 8 || Math.abs(dy) > 8)) {
      this.locked = Math.abs(dx) > Math.abs(dy) ? 'h' : 'v';
      if (this.locked === 'h') (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    }
    if (this.locked === 'h') this.x.set(Math.max(-REVEAL, Math.min(0, this.start + dx)));
  }

  protected up(e: PointerEvent): void {
    if (!this.dragging()) return;
    this.dragging.set(false);
    (e.currentTarget as HTMLElement).releasePointerCapture?.(e.pointerId);
    this.x.set(this.x() < -REVEAL / 2 ? -REVEAL : 0);
  }
}
