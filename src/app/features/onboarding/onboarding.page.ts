import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { SettingsService } from '../../core/system/settings.service';
import { LpButton } from '../../shared/ui/lp-button';
import { LpIcon } from '../../shared/ui/lp-icon';
import { LpToggle } from '../../shared/ui/lp-toggle';

const PAGES = [
  { n: 1, icon: 'map' },
  { n: 2, icon: 'call' },
  { n: 3, icon: 'navigate' },
] as const;

/** 3 pages ; l'acceptation de l'avertissement (case à cocher) est requise avant « Commencer ». */
@Component({
  selector: 'lp-onboarding-page',
  imports: [LpButton, LpIcon, LpToggle, RouterLink, TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'ion-page' },
  template: `
    <div class="lp-scroll flex flex-col px-6 pb-8 pt-[calc(var(--lp-safe-top)+24px)]">
      <div class="flex justify-end">
        @if (!last()) {
          <button type="button" class="min-h-12 px-3 text-[14px] font-semibold text-lp-muted" (click)="finish()">
            {{ 'common.skip' | transloco }}
          </button>
        }
      </div>
      <div class="flex flex-1 flex-col items-center justify-center text-center" aria-live="polite">
        <div class="mb-8 flex h-40 w-40 items-center justify-center rounded-full bg-lp-chip text-lp-fg">
          <lp-icon [name]="current().icon" [size]="72" />
        </div>
        <p class="mb-2 text-[12px] font-semibold uppercase tracking-[0.12em] text-lp-muted">
          {{ tagKey() | transloco }}
        </p>
        <h1 class="font-syne text-[28px] font-extrabold leading-9 lp-wrap">{{ titleKey() | transloco }}</h1>
        <p class="mt-3 max-w-sm text-[16px] leading-6 text-lp-muted lp-wrap">{{ textKey() | transloco }}</p>
      </div>
      <div
        class="mb-6 flex justify-center gap-2"
        role="img"
        [attr.aria-label]="'onboarding.page' | transloco: { n: index() + 1, total: 3 }"
      >
        @for (p of pages; track p.n; let i = $index) {
          <span
            class="h-2 rounded-full transition-all duration-[120ms]"
            [class]="i === index() ? 'w-6 bg-lp-ink' : 'w-2 bg-lp-line'"
          ></span>
        }
      </div>
      @if (last()) {
        <div class="mb-4 flex flex-col gap-2">
          <lp-toggle [label]="'onboarding.terms' | transloco" [(checked)]="accepted" />
          <div class="flex flex-wrap gap-4 text-[12px] underline">
            <a routerLink="/legal/privacy">{{ 'onboarding.privacyLink' | transloco }}</a>
            <a routerLink="/legal/terms">{{ 'onboarding.termsLink' | transloco }}</a>
          </div>
        </div>
        <lp-button variant="primary" [disabled]="!accepted()" (pressed)="finish()">{{
          'common.start' | transloco
        }}</lp-button>
      } @else {
        <lp-button variant="primary" [arrow]="true" (pressed)="next()">{{ 'common.next' | transloco }}</lp-button>
      }
    </div>
  `,
})
export class OnboardingPage {
  private readonly settings = inject(SettingsService);
  private readonly router = inject(Router);
  protected readonly pages = PAGES;
  protected readonly index = signal(0);
  protected readonly accepted = signal(false);
  protected readonly current = computed(() => PAGES[this.index()]);
  protected readonly last = computed(() => this.index() === PAGES.length - 1);
  protected readonly tagKey = computed(() => `onboarding.p${this.current().n}.tag`);
  protected readonly titleKey = computed(() => `onboarding.p${this.current().n}.title`);
  protected readonly textKey = computed(() => `onboarding.p${this.current().n}.text`);

  protected next(): void {
    this.index.update((i) => Math.min(PAGES.length - 1, i + 1));
  }
  /** « Passer » saute à la dernière page : l'acceptation reste obligatoire. */
  protected finish(): void {
    if (!this.last()) {
      this.index.set(PAGES.length - 1);
      return;
    }
    if (!this.accepted()) return;
    this.settings.set('termsAcceptedAt', new Date().toISOString());
    this.settings.set('onboardingDone', true);
    void this.router.navigateByUrl('/permission', { replaceUrl: true });
  }
}
