import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  inject,
  model,
  output,
  signal,
} from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  detentAt,
  detentPositions,
  nearest,
  rubberBand,
  stepDetent,
  velocity,
  type Detent,
  type Sample,
} from '../../core/gesture/snap';
import { LpIcon } from './lp-icon';

/**
 * Panneau du bas à 3 crans (aperçu, moitié, plein écran). Seul `transform` est animé ; le geste est interrompable
 * sans saut (commitStyles) ; boutons agrandir/réduire pour l'accès sans geste.
 */
/** Distance de glissement avant de saisir le pointeur (px). */
const DRAG_THRESHOLD_PX = 6;
/** Hauteur visible du cran « aperçu », hors barre d'onglets (px). */
const PEEK_VISIBLE_PX = 300;

@Component({
  selector: 'lp-snap-panel',
  imports: [LpIcon, TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'absolute inset-x-0 bottom-0 z-20 mx-auto block h-full w-full max-w-[560px]',
    style: 'will-change: transform',
    '(pointermove)': 'move($event)',
    '(pointerup)': 'up()',
    '(pointercancel)': 'up()',
  },
  template: `
    <section
      class="flex h-full flex-col rounded-t-[32px] bg-lp-card shadow-[0_-8px_32px_rgba(18,22,26,0.08)]"
      role="region"
      [attr.aria-label]="'map.sheet' | transloco"
    >
      <div
        class="flex touch-none flex-col"
        [class.pt-[var(--lp-safe-top)]]="detent() === 'full'"
        (pointerdown)="down($event)"
      >
        <div class="flex items-center justify-between px-3 pt-2">
          <span class="w-12"></span>
          <span class="h-1.5 w-12 rounded-full bg-lp-line" aria-hidden="true"></span>
          <button
            type="button"
            class="flex h-12 w-12 items-center justify-center rounded-full"
            [attr.aria-label]="(detent() === 'full' ? 'map.sheetCollapse' : 'map.sheetExpand') | transloco"
            (click)="step()"
          >
            <lp-icon [name]="detent() === 'full' ? 'chevron-down' : 'chevron-up'" [size]="22" />
          </button>
        </div>
        <ng-content select="[header]" />
      </div>
      <div
        class="min-h-0 flex-1 pb-[calc(124px+var(--lp-safe-bottom))]"
        [class]="detent() === 'full' ? 'overflow-y-auto' : 'overflow-hidden touch-none'"
        (pointerdown)="bodyDown($event)"
      >
        <ng-content />
      </div>
    </section>
  `,
})
export class LpSnapPanel {
  readonly detent = model<Detent>('peek');
  readonly visibleHeight = output<number>();
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly pos = signal(detentPositions(800));
  private y = 0;
  private startY = 0;
  private samples: Sample[] = [];
  private raf = 0;
  private anim: Animation | undefined;
  private dragging = false;
  private pending: { id: number; y0: number } | undefined;
  private ro: ResizeObserver | undefined;

  constructor() {
    afterNextRender(() => {
      const parent = this.host.nativeElement.parentElement as HTMLElement;
      this.ro = new ResizeObserver(() => {
        this.pos.set(detentPositions(parent.clientHeight, PEEK_VISIBLE_PX + this.tabBarInset(parent)));
        if (!this.dragging) this.settle(this.detent(), false);
      });
      this.ro.observe(parent);
    });
    inject(DestroyRef).onDestroy(() => {
      this.ro?.disconnect();
      cancelAnimationFrame(this.raf);
      this.anim?.cancel();
    });
  }

  /** Hauteur masquée en bas par la barre d'onglets flottante : le cran « aperçu » reste entièrement visible au-dessus. */
  private tabBarInset(parent: HTMLElement): number {
    const bar = document.querySelector('ion-tab-bar.lp-tabbar');
    if (!bar) return 0;
    return Math.max(0, Math.round(parent.getBoundingClientRect().bottom - bar.getBoundingClientRect().top));
  }

  /** Aller à un cran (animation de 320 ms, ou immédiat si l'utilisateur préfère moins d'animations). */
  settle(d: Detent, animate = true): void {
    const target = this.pos()[d];
    const el = this.host.nativeElement;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.anim?.cancel();
    if (animate && !reduce && typeof el.animate === 'function') {
      this.anim = el.animate(
        [{ transform: `translate3d(0,${this.y}px,0)` }, { transform: `translate3d(0,${target}px,0)` }],
        { duration: 320, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'forwards' },
      );
    } else {
      el.style.transform = `translate3d(0,${target}px,0)`;
    }
    this.y = target;
    if (this.detent() !== d) this.detent.set(d);
    this.visibleHeight.emit(el.parentElement ? el.parentElement.clientHeight - target : 0);
  }

  protected step(): void {
    this.settle(stepDetent(this.detent(), this.detent() === 'full' ? 'down' : 'up'));
  }

  protected bodyDown(e: PointerEvent): void {
    if (this.detent() !== 'full') this.down(e);
  }

  protected down(e: PointerEvent): void {
    if (this.anim) {
      this.anim.commitStyles(); // interrompre sans saut
      this.anim.cancel();
      this.anim = undefined;
    }
    // Pas de capture à l'appui : elle redirigerait le clic des boutons enfants vers le panneau.
    // La capture ne démarre qu'au-delà du seuil de glissement (un simple appui reste un clic).
    this.pending = { id: e.pointerId, y0: e.clientY };
    this.dragging = false;
    this.startY = e.clientY - this.y;
    this.samples = [];
  }

  move(e: PointerEvent): void {
    if (this.pending && !this.dragging) {
      if (Math.abs(e.clientY - this.pending.y0) < DRAG_THRESHOLD_PX) return;
      this.dragging = true;
      this.host.nativeElement.setPointerCapture(this.pending.id);
    }
    if (!this.dragging) return;
    const p = this.pos();
    this.y = rubberBand(e.clientY - this.startY, p.full, p.peek);
    this.samples = [...this.samples.slice(-4), { y: this.y, t: e.timeStamp }];
    cancelAnimationFrame(this.raf);
    this.raf = requestAnimationFrame(() => (this.host.nativeElement.style.transform = `translate3d(0,${this.y}px,0)`));
  }

  up(): void {
    this.pending = undefined;
    if (!this.dragging) return;
    this.dragging = false;
    cancelAnimationFrame(this.raf);
    const p = this.pos();
    const target = nearest([p.full, p.half, p.peek], this.y + velocity(this.samples) * 180);
    this.settle(detentAt(p, target));
  }
}
