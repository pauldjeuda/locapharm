import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  effect,
  inject,
  input,
  model,
  viewChild,
} from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { LayerService } from '../../core/system/layer.service';
import { LpIcon } from './lp-icon';

/** Feuille modale : une couche, pas une route. Fermée par ✕, voile, glissement, Échap ou bouton retour. */
@Component({
  selector: 'lp-sheet',
  imports: [LpIcon, TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="fixed inset-0 z-[60]" [class.pointer-events-none]="!open()" [attr.inert]="open() ? null : ''">
      <div
        class="absolute inset-0 bg-[rgba(18,22,26,0.35)] transition-opacity duration-[320ms]"
        [class.opacity-0]="!open()"
        (click)="close()"
        aria-hidden="true"
      ></div>
      <div class="absolute inset-x-0 bottom-0 mx-auto flex max-h-[92dvh] w-full max-w-[560px] flex-col">
        <div
          #panel
          role="dialog"
          aria-modal="true"
          tabindex="-1"
          [attr.aria-label]="label()"
          class="flex min-h-0 flex-col rounded-t-[32px] bg-lp-card pb-[var(--lp-safe-bottom)] shadow-[0_-8px_32px_rgba(18,22,26,0.08)] outline-none"
          [style.transform]="'translate3d(0,' + (open() ? dy : 100) + (open() ? 'px' : '%') + ',0)'"
          [style.transition]="dragging ? 'none' : 'transform 320ms cubic-bezier(.2,.8,.2,1)'"
          (keydown)="onKey($event)"
        >
          <div
            class="flex touch-none flex-col items-center pt-3"
            (pointerdown)="down($event)"
            (pointermove)="move($event)"
            (pointerup)="up()"
            (pointercancel)="up()"
          >
            <span class="h-1.5 w-12 rounded-full bg-lp-line" aria-hidden="true"></span>
            <div class="flex w-full items-start justify-between gap-3 px-5 pb-2 pt-3">
              <div class="min-w-0">
                @if (kicker()) {
                  <p class="text-[12px] font-semibold uppercase tracking-[0.06em] text-brand-deep dark:text-lp-sage">
                    {{ kicker() }}
                  </p>
                }
                <h2 class="font-syne text-[24px] font-bold leading-[30px] lp-wrap">{{ label() }}</h2>
              </div>
              <button
                type="button"
                class="flex h-12 w-12 flex-none items-center justify-center rounded-full bg-lp-chip"
                [attr.aria-label]="'common.close' | transloco"
                (click)="close()"
              >
                <lp-icon name="close" [size]="22" />
              </button>
            </div>
          </div>
          <div class="min-h-0 flex-1 overflow-y-auto px-5 pb-5"><ng-content /></div>
        </div>
      </div>
    </div>
  `,
})
export class LpSheet {
  readonly open = model(false);
  readonly label = input.required<string>();
  readonly kicker = input('');
  private readonly layers = inject(LayerService);
  private readonly panel = viewChild<ElementRef<HTMLElement>>('panel');
  private unregister: (() => void) | undefined;
  private opener: HTMLElement | null = null;
  protected dy = 0;
  protected dragging = false;
  private startY = 0;

  constructor() {
    effect(() => {
      if (this.open()) {
        this.opener = document.activeElement as HTMLElement | null;
        this.unregister = this.layers.register(() => this.close());
        queueMicrotask(() => this.panel()?.nativeElement.focus());
      } else {
        this.unregister?.();
        this.unregister = undefined;
        this.opener?.focus?.();
      }
    });
    inject(DestroyRef).onDestroy(() => this.unregister?.());
  }

  close(): void {
    this.dy = 0;
    this.open.set(false);
  }

  protected onKey(e: KeyboardEvent): void {
    if (e.key === 'Escape') {
      e.stopPropagation();
      this.close();
    } else if (e.key === 'Tab') {
      const nodes = [
        ...(this.panel()?.nativeElement.querySelectorAll<HTMLElement>(
          'button,[href],input,select,textarea,[tabindex]:not([tabindex="-1"])',
        ) ?? []),
      ].filter((n) => !n.hasAttribute('disabled'));
      const first = nodes[0];
      const last = nodes[nodes.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last?.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first?.focus();
      }
    }
  }

  protected down(e: PointerEvent): void {
    this.dragging = true;
    this.startY = e.clientY;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  }
  protected move(e: PointerEvent): void {
    if (!this.dragging) return;
    this.dy = Math.max(0, e.clientY - this.startY);
    const p = this.panel()?.nativeElement;
    if (p) p.style.transform = `translate3d(0,${this.dy}px,0)`;
  }
  protected up(): void {
    if (!this.dragging) return;
    this.dragging = false;
    if (this.dy > 100) this.close();
    else {
      this.dy = 0;
      const p = this.panel()?.nativeElement;
      if (p) p.style.transform = 'translate3d(0,0,0)';
    }
  }
}
