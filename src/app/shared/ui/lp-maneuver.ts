import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { maneuverShape, type ManeuverShape } from '../../core/nav/maneuver-shape';
import type { RouteStep } from '../../core/nav/route';

/** Tracés d'origine Locapharm, dans une grille de 48 (trait, puis pointe). Sens de référence : à droite. */
const LINES: Record<ManeuverShape, string> = {
  straight: 'M24 42V10',
  depart: 'M24 42V10',
  slight: 'M18 42V28L32 14',
  turn: 'M14 42V26a8 8 0 0 1 8-8h16',
  sharp: 'M14 42V14L32 32',
  uturn: 'M34 42V20a10 10 0 0 0-20 0v14',
  roundabout: 'M24 44V34M24 34a9 9 0 1 1 9-9M33 25h8',
  fork: 'M24 44V30L36 16M24 30L14 18',
  merge: 'M32 44V34L24 24V10M16 44V34l8-10',
  arrive: '',
};
const TIPS: Partial<Record<ManeuverShape, string>> = {
  straight: 'M14 19L24 8l10 11',
  depart: 'M14 19L24 8l10 11',
  slight: 'M20 12h14v14',
  turn: 'M29 8l11 10-11 10',
  sharp: 'M34 19v15H19',
  uturn: 'M6 26l8 10 8-10',
  roundabout: 'M35 18l8 7-8 7',
  fork: 'M26 14h12v12',
  merge: 'M15 18l9-10 9 10',
};

/** Pictogramme de manœuvre. Décoratif : la consigne est écrite à côté. */
@Component({
  selector: 'lp-maneuver',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { style: 'display:inline-flex;flex:none' },
  template: `<svg
    viewBox="0 0 48 48"
    [attr.width]="size()"
    [attr.height]="size()"
    fill="none"
    stroke="currentColor"
    stroke-width="5.5"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
    focusable="false"
  >
    <g [attr.transform]="view().mirrored ? 'matrix(-1 0 0 1 48 0)' : null">
      @if (view().shape === 'arrive') {
        <path d="M24 44S10 30 10 19a14 14 0 0 1 28 0c0 11-14 25-14 25Z" />
        <circle cx="24" cy="19" r="3" />
      } @else {
        <path [attr.d]="lines[view().shape]" />
        <path [attr.d]="tips[view().shape] ?? ''" />
      }
    </g>
  </svg>`,
})
export class LpManeuver {
  readonly step = input.required<Pick<RouteStep, 'kind' | 'side'>>();
  readonly size = input(40);
  protected readonly lines = LINES;
  protected readonly tips = TIPS;
  protected readonly view = computed(() => maneuverShape(this.step()));
}
