import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { statusLabelKey } from '../../core/i18n/format';
import type { Status } from '../../core/models/types';
import { LpIcon } from './lp-icon';

/** Statut : jamais la couleur seule, toujours un texte et une icône. */
@Component({
  selector: 'lp-status-badge',
  imports: [LpIcon, TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (status().kind !== 'a_confirmer') {
      <span [class]="classes()" [attr.aria-label]="'a11y.status' | transloco: { status: label() | transloco }">
        <lp-icon [name]="icon()" [size]="12" />
        <span>{{ label() | transloco }}</span>
      </span>
    }
  `,
})
export class LpStatusBadge {
  readonly status = input.required<Status>();
  protected readonly label = computed(() => statusLabelKey(this.status()));
  protected readonly icon = computed(() => {
    const k = this.status().kind;
    return k === 'garde'
      ? 'medkit'
      : k === 'ouverte'
        ? 'checkmark-circle'
        : k === 'fermee'
          ? 'time-outline'
          : 'help-circle-outline';
  });
  protected readonly classes = computed(() => {
    const base =
      'inline-flex items-center gap-1 whitespace-nowrap rounded-full px-3 py-1 text-[10px] font-bold uppercase leading-3 tracking-[0.06em]';
    switch (this.status().kind) {
      case 'garde':
        return `${base} bg-brand-deep text-white`;
      case 'ouverte':
        return `${base} bg-brand-ink text-brand-lime`;
      case 'fermee':
        return `${base} bg-[#E2E4E6] text-[#4A5157] dark:bg-lp-chip dark:text-lp-muted`;
      default:
        return `${base} border border-dashed border-lp-muted bg-transparent text-lp-muted`;
    }
  });
}
