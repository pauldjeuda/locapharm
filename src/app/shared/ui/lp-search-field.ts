import { ChangeDetectionStrategy, Component, ElementRef, input, model, output, viewChild } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { LpIcon } from './lp-icon';

@Component({
  selector: 'lp-search-field',
  imports: [LpIcon, TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="flex h-14 items-center gap-2 rounded-full bg-lp-card px-4 shadow-[0_4px_20px_rgba(18,22,26,0.04),0_1px_4px_rgba(18,22,26,0.02)]"
    >
      <lp-icon name="search" [size]="20" class="text-lp-fg" />
      <input
        #field
        type="search"
        enterkeyhint="search"
        autocomplete="off"
        autocapitalize="none"
        spellcheck="false"
        class="min-w-0 flex-1 bg-transparent text-[16px] text-lp-fg placeholder:text-lp-muted focus:outline-none"
        [attr.aria-label]="label()"
        [placeholder]="placeholder()"
        [value]="value()"
        (input)="value.set($any($event.target).value)"
        (keydown.enter)="submitted.emit(value())"
      />
      @if (value()) {
        <button
          type="button"
          class="flex h-11 w-11 items-center justify-center rounded-full"
          [attr.aria-label]="'search.clearField' | transloco"
          (click)="clear()"
        >
          <lp-icon name="close" [size]="18" />
        </button>
      }
      <ng-content />
    </div>
  `,
})
export class LpSearchField {
  readonly value = model('');
  readonly placeholder = input('');
  readonly label = input.required<string>();
  readonly submitted = output<string>();
  private readonly field = viewChild<ElementRef<HTMLInputElement>>('field');

  focus(): void {
    this.field()?.nativeElement.focus();
  }

  protected clear(): void {
    this.value.set('');
    this.focus();
  }
}
