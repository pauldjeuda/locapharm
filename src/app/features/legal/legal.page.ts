import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { Router } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { APP_CONFIG } from '../../core/config/app-config';
import { RoutingConsent } from '../../core/nav/routing-consent';
import { LpEmptyState } from '../../shared/ui/lp-empty-state';
import { LpTopBar } from '../../shared/ui/lp-top-bar';

const SECTIONS: Record<string, number> = { privacy: 10, terms: 8, disclaimerDoc: 1, licenses: 6 };

/** Textes juridiques : tout vient de l'i18n ; l'éditeur et le contact viennent de la configuration (jamais inventés). */
@Component({
  selector: 'lp-legal-page',
  imports: [LpTopBar, LpEmptyState, TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'ion-page' },
  template: `
    <div class="lp-scroll lp-scroll-pad">
      <lp-top-bar
        [back]="true"
        [emergency]="false"
        [title]="known() ? ('legal.' + doc() + '.title' | transloco) : ('legalNav.title' | transloco)"
        (backPressed)="back()"
      />
      <article class="mx-auto flex max-w-[560px] flex-col gap-4 px-5 text-[16px] leading-6">
        @if (known()) {
          @if (doc() === 'privacy' && intro()) {
            <p class="lp-wrap">{{ intro() }}</p>
          }
          @for (k of keys(); track k) {
            <p class="lp-wrap">{{ k | transloco: { contact: cfg.contactEmail, service: consent.service } }}</p>
          }
        } @else {
          <lp-empty-state icon="document-text-outline" [title]="'legalNav.notFound' | transloco" />
        }
      </article>
    </div>
  `,
})
export class LegalPage {
  readonly doc = input.required<string>();
  protected readonly cfg = inject(APP_CONFIG);
  protected readonly consent = inject(RoutingConsent);
  private readonly t = inject(TranslocoService);
  private readonly router = inject(Router);
  protected readonly known = computed(() => this.doc() in SECTIONS);
  /** Les sections qui citent le contact (droits des personnes) ne s'affichent que si un contact est configuré. */
  protected readonly keys = computed(() =>
    Array.from({ length: SECTIONS[this.doc()] ?? 0 }, (_, i) => `legal.${this.doc()}.s${i + 1}`).filter(
      (k) => this.cfg.contactEmail || k !== 'legal.privacy.s8',
    ),
  );
  /** Éditeur et contact : seulement ceux qui sont configurés (jamais de texte de remplacement). */
  protected readonly intro = computed(() =>
    [
      this.cfg.publisherName
        ? this.t.translate('legal.privacy.introPublisher', { publisher: this.cfg.publisherName })
        : '',
      this.cfg.contactEmail ? this.t.translate('legal.privacy.introContact', { contact: this.cfg.contactEmail }) : '',
    ]
      .filter((x) => !!x)
      .join(' '),
  );

  protected back(): void {
    if (history.length > 1) history.back();
    else void this.router.navigateByUrl('/tabs/settings');
  }
}
