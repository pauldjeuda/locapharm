import { Directive, ElementRef, inject, output } from '@angular/core';

/** Appui long (600 ms) : sert à copier un numéro. Annulé si le doigt bouge ou se relève. */
@Directive({
  selector: '[lpLongPress]',
  host: {
    '(pointerdown)': 'start($event)',
    '(pointerup)': 'cancel()',
    '(pointerleave)': 'cancel()',
    '(pointercancel)': 'cancel()',
    '(pointermove)': 'move($event)',
    '(contextmenu)': '$event.preventDefault()',
    '(click)': 'swallow($event)',
  },
})
export class LpLongPress {
  readonly lpLongPress = output<void>();
  private timer: ReturnType<typeof setTimeout> | undefined;
  private fired = false;
  private x = 0;
  private y = 0;
  protected readonly el = inject(ElementRef<HTMLElement>);

  protected start(e: PointerEvent): void {
    this.fired = false;
    this.x = e.clientX;
    this.y = e.clientY;
    this.timer = setTimeout(() => {
      this.fired = true;
      this.lpLongPress.emit();
    }, 600);
  }
  protected move(e: PointerEvent): void {
    if (Math.hypot(e.clientX - this.x, e.clientY - this.y) > 10) this.cancel();
  }
  protected cancel(): void {
    clearTimeout(this.timer);
  }
  /** Un appui long ne doit pas déclencher le clic qui suit. */
  protected swallow(e: Event): void {
    if (this.fired) {
      e.stopImmediatePropagation();
      e.preventDefault();
      this.fired = false;
    }
  }
}
