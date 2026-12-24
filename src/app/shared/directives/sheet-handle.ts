import { Directive, output } from '@angular/core';

/** Poignée de feuille : glisser vers le haut ou le bas. Un simple appui reste un clic. */
@Directive({
  selector: '[lpSheetHandle]',
  host: {
    style: 'touch-action:none',
    '(pointerdown)': 'down($event)',
    '(pointerup)': 'up($event)',
    '(pointercancel)': 'y = null',
    '(click)': 'swallow($event)',
  },
})
export class LpSheetHandle {
  readonly lpSheetHandle = output<'up' | 'down'>();
  protected y: number | null = null;
  private swiped = false;

  protected down(e: PointerEvent): void {
    this.y = e.clientY;
    this.swiped = false;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  }
  protected up(e: PointerEvent): void {
    if (this.y === null) return;
    const dy = e.clientY - this.y;
    this.y = null;
    if (Math.abs(dy) < 24) return;
    this.swiped = true;
    this.lpSheetHandle.emit(dy < 0 ? 'up' : 'down');
  }
  /** Le glissement ne doit pas compter aussi comme un appui. */
  protected swallow(e: Event): void {
    if (!this.swiped) return;
    this.swiped = false;
    e.stopImmediatePropagation();
    e.preventDefault();
  }
}
