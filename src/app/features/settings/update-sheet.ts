import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { UpdateService } from '../../core/update/update.service';
import { LpBanner } from '../../shared/ui/lp-banner';
import { LpButton } from '../../shared/ui/lp-button';
import { LpSheet } from '../../shared/ui/lp-sheet';

/** Fenêtre de mise à jour : recherche, version disponible, téléchargement avec progression, installation. */
@Component({
  selector: 'lp-update-sheet',
  imports: [LpSheet, LpButton, LpBanner, TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <lp-sheet [open]="u.open()" [label]="'update.title' | transloco" (openChange)="!$event && u.close()">
      <div class="flex flex-col gap-4 pb-2" aria-live="polite">
        @switch (u.state()) {
          @case ('checking') {
            <p class="text-[16px]">{{ 'update.checking' | transloco }}</p>
          }
          @case ('uptodate') {
            <lp-banner tone="info">{{
              'update.upToDate' | transloco: { version: u.installed()?.versionName }
            }}</lp-banner>
            <lp-button variant="outline" (pressed)="u.close()">{{ 'common.close' | transloco }}</lp-button>
          }
          @case ('unsupported') {
            <lp-banner tone="info">{{ 'update.unsupported' | transloco }}</lp-banner>
            <lp-button variant="outline" (pressed)="u.close()">{{ 'common.close' | transloco }}</lp-button>
          }
          @case ('error') {
            <lp-banner tone="error">{{ u.errorKey() | transloco }}</lp-banner>
            <lp-button variant="primary" (pressed)="u.check()">{{ 'update.retry' | transloco }}</lp-button>
            <lp-button variant="outline" (pressed)="u.close()">{{ 'common.close' | transloco }}</lp-button>
          }
          @case ('permission') {
            <lp-banner tone="warning"
              ><strong class="block">{{ 'update.permTitle' | transloco }}</strong
              >{{ 'update.permText' | transloco }}</lp-banner
            >
            <lp-button variant="primary" (pressed)="u.openPermissionSettings()">{{
              'update.openSettings' | transloco
            }}</lp-button>
            <lp-button variant="outline" (pressed)="u.download()">{{ 'update.retry' | transloco }}</lp-button>
          }
          @default {
            @if (u.candidate(); as c) {
              <div>
                <p class="text-[12px] font-semibold uppercase tracking-[0.12em] text-lp-muted">
                  {{ (c.channel === 'test' ? 'update.channelTest' : 'update.channelStable') | transloco }} · {{ c.tag }}
                </p>
                <h3 class="mt-1 font-syne text-[20px] font-bold lp-wrap">{{ 'update.availableTitle' | transloco }}</h3>
                <p class="mt-1 text-[14px] text-lp-muted tabular">
                  {{ 'update.availableText' | transloco: { version: c.versionName, build: c.build, size: u.sizeMb() } }}
                </p>
              </div>
              @if (c.notes) {
                <section class="max-h-40 overflow-y-auto rounded-2xl bg-lp-chip p-4 text-[14px] leading-5">
                  <h4 class="mb-1 font-semibold">{{ 'update.notes' | transloco }}</h4>
                  <p class="whitespace-pre-line lp-wrap">{{ c.notes }}</p>
                </section>
              }
              @if (u.state() === 'downloading') {
                <div
                  role="progressbar"
                  aria-valuemin="0"
                  aria-valuemax="100"
                  [attr.aria-valuenow]="u.percent() < 0 ? null : u.percent()"
                  class="h-3 overflow-hidden rounded-full bg-lp-chip"
                >
                  <div
                    class="h-full origin-left rounded-full bg-lp-sage"
                    [style.transform]="'scaleX(' + (u.percent() < 0 ? 0.05 : u.percent() / 100) + ')'"
                  ></div>
                </div>
                <p class="text-center text-[14px] tabular">
                  {{
                    u.percent() < 0
                      ? ('update.downloadingUnknown' | transloco)
                      : ('update.downloading' | transloco: { percent: u.percent() })
                  }}
                </p>
                <lp-button variant="outline" (pressed)="u.cancelDownload()">{{
                  'update.cancel' | transloco
                }}</lp-button>
              } @else if (u.state() === 'ready') {
                <lp-banner tone="info"
                  >{{ 'update.ready' | transloco }} {{ 'update.installHint' | transloco }}</lp-banner
                >
                <lp-button variant="primary" (pressed)="u.install()">{{ 'update.install' | transloco }}</lp-button>
              } @else {
                <lp-button variant="primary" (pressed)="u.download()">{{ 'update.download' | transloco }}</lp-button>
                <lp-button variant="outline" (pressed)="u.close()">{{ 'update.later' | transloco }}</lp-button>
              }
            }
          }
        }
      </div>
    </lp-sheet>
  `,
})
export class UpdateSheet {
  protected readonly u = inject(UpdateService);
}
