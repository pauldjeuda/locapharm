import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { DataService } from '../../core/data/data.service';
import { EmergencyService } from '../../core/system/emergency.service';
import { LpDateYearPipe } from '../pipes/format.pipes';
import { LpIcon } from './lp-icon';

type Kind = 'first' | 'offline' | 'server' | null;

/**
 * États système de la maquette « États système / réseau » : premier lancement sans données, hors ligne avec données
 * en cache, service indisponible. Aucune donnée n'est inventée : seules les données déjà enregistrées sont affichées.
 */
@Component({
  selector: 'lp-data-status',
  imports: [LpIcon, LpDateYearPipe, TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (kind() === 'offline') {
      <div class="flex items-center gap-3 rounded-full bg-lp-chip py-2 pl-4 pr-2" role="status">
        <lp-icon name="cloud-offline-outline" [size]="20" />
        <p class="min-w-0 flex-1 text-[13px] font-semibold leading-4 lp-wrap">
          {{ 'system.offlineCompact' | transloco }}
          @if (data.dataDate()) {
            · {{ data.dataDate() | lpDateYear }}
          }
        </p>
        <button
          type="button"
          class="flex h-10 w-10 flex-none items-center justify-center rounded-full bg-lp-ink text-lp-onink disabled:opacity-50"
          [attr.aria-label]="'common.retry' | transloco"
          [disabled]="data.syncing()"
          (click)="retry()"
        >
          <lp-icon name="refresh" [size]="18" />
        </button>
      </div>
    } @else if (kind(); as k) {
      <section class="rounded-[28px] bg-lp-card p-5 shadow-sm" [attr.role]="k === 'server' ? 'alert' : 'status'">
        <div class="flex items-start gap-3">
          <span class="flex h-12 w-12 flex-none items-center justify-center rounded-full bg-lp-chip">
            <lp-icon [name]="k === 'server' ? 'alert-circle-outline' : 'download-outline'" [size]="24" />
          </span>
          <div class="min-w-0 flex-1">
            <h2 class="font-syne text-[18px] font-bold leading-6 lp-wrap">
              {{ 'system.' + k + 'Title' | transloco }}
            </h2>
            <p class="mt-1 text-[14px] leading-5 text-lp-muted lp-wrap">
              {{ 'system.' + k + 'Text' | transloco }}
            </p>
          </div>
        </div>
        <div class="mt-4 flex flex-col gap-2">
          <button
            type="button"
            class="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full bg-lp-ink px-6 text-[14px] font-semibold text-lp-onink disabled:opacity-50"
            [disabled]="data.syncing()"
            (click)="retry()"
          >
            <lp-icon name="refresh" [size]="18" />
            {{ (k === 'first' ? 'system.firstRetry' : 'common.retry') | transloco }}
          </button>
          @if (k) {
            <button
              type="button"
              class="min-h-[48px] w-full rounded-full border-2 border-lp-ink text-[14px] font-semibold"
              (click)="emergency.open.set(true)"
            >
              {{ 'system.emergencyDirectory' | transloco }}
            </button>
          }
        </div>
      </section>
    }
  `,
})
export class LpDataStatus {
  protected readonly data = inject(DataService);
  protected readonly emergency = inject(EmergencyService);

  protected readonly kind = computed<Kind>(() => {
    if (!this.data.ready()) return null;
    const err = this.data.lastError();
    if (this.data.pharmacies().length === 0) return err ? (err.code === 'NETWORK' ? 'first' : 'server') : null;
    if (!err) return null;
    // Données déjà présentes : un échec de mise à jour en arrière-plan n'est pas montré (aucune conséquence pour l'utilisateur),
    // sauf si le système confirme que l'appareil est réellement hors ligne.
    return err.code === 'NETWORK' && this.data.deviceOffline() ? 'offline' : null;
  });

  protected retry(): void {
    void this.data.refresh(true);
  }
}
