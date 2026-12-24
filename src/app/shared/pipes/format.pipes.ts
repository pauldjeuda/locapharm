import { Pipe, type PipeTransform, inject } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import { formatDistance } from '../../core/geo/geo';
import { fmtDate, fmtDateTime, fmtDateYear, statusDetail, statusShort } from '../../core/i18n/format';
import type { Status } from '../../core/models/types';
import { NowService } from '../../core/system/now.service';
import { SettingsService } from '../../core/system/settings.service';

/** Les pipes lisent des signaux (langue, unités, heure) : le gabarit se met à jour tout seul. */
@Pipe({ name: 'lpDistance', pure: false })
export class LpDistancePipe implements PipeTransform {
  private readonly s = inject(SettingsService);
  transform(m: number): string {
    return formatDistance(m, this.s.all().units, this.s.all().lang);
  }
}

@Pipe({ name: 'lpStatusDetail', pure: false })
export class LpStatusDetailPipe implements PipeTransform {
  private readonly s = inject(SettingsService);
  private readonly now = inject(NowService);
  private readonly t = inject(TranslocoService);
  transform(status: Status): string {
    const lang = this.s.all().lang;
    const d = statusDetail(
      status,
      this.now.now$(),
      lang,
      this.t.translate('common.today').toLowerCase(),
      this.t.translate('common.tomorrow').toLowerCase(),
    );
    return this.t.translate(d.key, d.params);
  }
}

@Pipe({ name: 'lpStatusShort', pure: false })
export class LpStatusShortPipe implements PipeTransform {
  private readonly s = inject(SettingsService);
  private readonly now = inject(NowService);
  private readonly t = inject(TranslocoService);
  transform(status: Status): string {
    const d = statusShort(
      status,
      this.now.now$(),
      this.s.all().lang,
      this.t.translate('common.today').toLowerCase(),
      this.t.translate('common.tomorrow').toLowerCase(),
    );
    return d ? this.t.translate(d.key, d.params) : '';
  }
}

@Pipe({ name: 'lpDate', pure: false })
export class LpDatePipe implements PipeTransform {
  private readonly s = inject(SettingsService);
  transform(ms: number | string | null | undefined, withTime = false): string {
    if (ms === null || ms === undefined) return '';
    const t = typeof ms === 'string' ? Date.parse(ms) : ms;
    if (!Number.isFinite(t)) return '';
    return withTime ? fmtDateTime(t, this.s.all().lang) : fmtDate(t, this.s.all().lang);
  }
}

@Pipe({ name: 'lpDateYear', pure: false })
export class LpDateYearPipe implements PipeTransform {
  private readonly s = inject(SettingsService);
  transform(ms: number | null | undefined): string {
    return ms ? fmtDateYear(ms, this.s.all().lang) : '';
  }
}
