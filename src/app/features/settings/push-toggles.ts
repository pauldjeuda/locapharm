import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { PushService } from '../../core/notify/push.service';
import type { PushKind } from '../../core/notify/push-topics';
import { PlatformService } from '../../core/system/platform.service';
import { SettingsService } from '../../core/system/settings.service';
import { ToastService } from '../../core/system/toast.service';
import { UpdateService } from '../../core/update/update.service';
import { LpToggle } from '../../shared/ui/lp-toggle';

/** Notifications envoyées par l'éditeur (Android). Rien d'affiché quand Firebase n'est pas disponible. */
@Component({
  selector: 'lp-push-toggles',
  imports: [LpToggle, TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (push.supported()) {
      <div class="flex flex-col gap-4">
        <lp-toggle
          [label]="'notify.info' | transloco"
          [checked]="s.all().notifyInfo === true"
          (checkedChange)="set('info', $event)"
        />
        <p class="-mt-3 text-[12px] text-lp-muted">{{ 'notify.infoHint' | transloco }}</p>
        @if (update.supported) {
          <lp-toggle
            [label]="'notify.version' | transloco"
            [checked]="s.all().notifyVersion"
            (checkedChange)="set('version', $event)"
          />
          <p class="-mt-3 text-[12px] text-lp-muted">{{ 'notify.versionHint' | transloco }}</p>
        }
      </div>
    }
  `,
})
export class PushToggles {
  protected readonly push = inject(PushService);
  protected readonly s = inject(SettingsService);
  protected readonly update = inject(UpdateService);
  private readonly toast = inject(ToastService);
  private readonly platform = inject(PlatformService);
  private readonly t = inject(TranslocoService);

  protected async set(kind: PushKind, on: boolean): Promise<void> {
    if ((await this.push.set(kind, on)) || !on) return;
    this.toast.show(this.t.translate('notify.blocked'), {
      actionLabel: this.t.translate('permission.openSettings'),
      action: () => void this.platform.openAppSettings(),
      ms: 6000,
    });
  }
}
