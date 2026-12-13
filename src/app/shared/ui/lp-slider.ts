import { ChangeDetectionStrategy, Component, computed, input, model } from '@angular/core';

/** Curseur natif (clavier et lecteur d'écran gérés par le navigateur), habillé aux couleurs de la marque. */
@Component({
  selector: 'lp-slider',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    input[type='range'] {
      -webkit-appearance: none;
      appearance: none;
      width: 100%;
      height: 44px;
      background: transparent;
      margin: 0;
    }
    input[type='range']::-webkit-slider-runnable-track {
      height: 12px;
      border-radius: 9999px;
      background: var(--track);
    }
    input[type='range']::-moz-range-track {
      height: 12px;
      border-radius: 9999px;
      background: var(--track);
    }
    input[type='range']::-webkit-slider-thumb {
      -webkit-appearance: none;
      width: 32px;
      height: 32px;
      margin-top: -10px;
      border-radius: 9999px;
      background: rgb(var(--lp-ink));
      border: 6px solid rgb(var(--lp-ink));
      box-shadow: inset 0 0 0 4px rgb(var(--lp-accent));
    }
    input[type='range']::-moz-range-thumb {
      width: 20px;
      height: 20px;
      border-radius: 9999px;
      background: rgb(var(--lp-accent));
      border: 6px solid rgb(var(--lp-ink));
    }
  `,
  template: `
    <input
      type="range"
      [min]="min()"
      [max]="max()"
      [step]="step()"
      [value]="value()"
      [attr.aria-label]="label()"
      [style.--track]="track()"
      (input)="onInput($event)"
    />
  `,
})
export class LpSlider {
  readonly min = input(1);
  readonly max = input(20);
  readonly step = input(1);
  readonly label = input.required<string>();
  readonly value = model.required<number>();

  protected readonly track = computed(() => {
    const pct = ((this.value() - this.min()) / (this.max() - this.min())) * 100;
    return `linear-gradient(to right, rgb(var(--lp-accent)) ${pct}%, rgb(var(--lp-chip)) ${pct}%)`;
  });

  protected onInput(e: Event): void {
    this.value.set(Number((e.target as HTMLInputElement).value));
  }
}
