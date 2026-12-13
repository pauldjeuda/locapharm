import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { Router } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { APP_CONFIG } from '../../core/config/app-config';
import { DataService } from '../../core/data/data.service';
import { LocationService } from '../../core/location/location.service';
import { PlatformService } from '../../core/system/platform.service';
import { ToastService } from '../../core/system/toast.service';
import { LpButton } from '../../shared/ui/lp-button';
import { LpChip } from '../../shared/ui/lp-chip';
import { LpTopBar } from '../../shared/ui/lp-top-bar';

const REASONS = ['wrongPhone', 'wrongHours', 'closed', 'wrongLocation', 'other'] as const;

/**
 * Signalement R1 : prépare un e-mail (aucune donnée n'est envoyée par l'application). `lpId = 'missing'` : pharmacie manquante.
 * Le formulaire serveur (R2) reste derrière le drapeau `reportForm`.
 */
@Component({
  selector: 'lp-report-page',
  imports: [LpTopBar, LpChip, LpButton, TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'ion-page' },
  template: `
    <div class="lp-scroll lp-scroll-pad">
      <lp-top-bar [back]="true" [emergency]="false" [title]="'report.title' | transloco" (backPressed)="back()" />
      <div class="mx-auto flex max-w-[560px] flex-col gap-5 px-5">
        <p class="text-[14px] text-lp-muted">
          {{ (cfg.contactEmail ? 'report.intro' : 'report.introNote') | transloco }}
        </p>
        @if (!missing()) {
          <p class="font-syne text-[20px] font-bold lp-wrap">{{ name() }}</p>
          <div>
            <p class="mb-2 text-[12px] font-semibold uppercase tracking-[0.12em] text-lp-muted">
              {{ 'report.reason' | transloco }}
            </p>
            <div class="flex flex-wrap gap-2">
              @for (r of reasons; track r) {
                <lp-chip [selected]="reason() === r" (toggled)="reason.set(r)">{{ 'report.' + r | transloco }}</lp-chip>
              }
            </div>
          </div>
        }
        <label class="flex flex-col gap-2 text-[14px] font-semibold">
          {{ 'report.details' | transloco }}
          <textarea
            class="min-h-32 rounded-2xl bg-lp-chip p-4 text-[16px] font-normal"
            maxlength="500"
            [value]="details()"
            (input)="details.set($any($event.target).value)"
          ></textarea>
        </label>
        <lp-button variant="primary" (pressed)="send()">{{
          (cfg.contactEmail ? 'report.send' : 'report.sendNote') | transloco
        }}</lp-button>
      </div>
    </div>
  `,
})
export class ReportPage {
  readonly lpId = input.required<string>();
  readonly q = input('');
  protected readonly cfg = inject(APP_CONFIG);
  private readonly data = inject(DataService);
  private readonly loc = inject(LocationService);
  private readonly platform = inject(PlatformService);
  private readonly t = inject(TranslocoService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  protected readonly reasons = REASONS;
  protected readonly reason = signal<(typeof REASONS)[number]>('wrongPhone');
  protected readonly details = signal('');
  protected readonly missing = computed(() => this.lpId() === 'missing');
  protected readonly name = computed(() => this.data.byId(this.lpId())?.name ?? '');

  protected back(): void {
    if (history.length > 1) history.back();
    else void this.router.navigateByUrl('/tabs/map');
  }
  /** Texte du signalement (le même par e-mail et par note OpenStreetMap). */
  private text(): string {
    return this.missing()
      ? this.t.translate('report.missingBody', {
          details: [this.q(), this.details()].filter(Boolean).join(' - '),
          version: this.cfg.version,
        })
      : this.t.translate('report.body', {
          name: this.name(),
          id: this.lpId(),
          reason: this.t.translate(`report.${this.reason()}`),
          details: this.details(),
          version: this.cfg.version,
        });
  }

  protected async send(): Promise<void> {
    if (this.cfg.contactEmail) {
      this.platform.mailto(this.cfg.contactEmail, this.t.translate('report.subject'), this.text());
      return;
    }
    // Sans adresse de contact : note publique et anonyme sur OpenStreetMap, à l'endroit de la pharmacie
    // (ou de l'utilisateur pour une pharmacie manquante). Le texte est copié, à coller dans la note.
    const p = this.data.byId(this.lpId());
    const at = p ? { lat: p.lat, lon: p.lon } : (this.loc.distanceOrigin() ?? this.loc.origin());
    await this.platform.copy(this.text());
    this.toast.show(this.t.translate('report.noteCopied'));
    await this.platform.openUrl(
      `https://www.openstreetmap.org/note/new#map=19/${at.lat.toFixed(5)}/${at.lon.toFixed(5)}`,
    );
  }
}
