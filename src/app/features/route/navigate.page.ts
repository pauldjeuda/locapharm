import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { Router } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { DataService } from '../../core/data/data.service';
import { formatDistance } from '../../core/geo/geo';
import { LocationService } from '../../core/location/location.service';
import { etaClock, splitDuration } from '../../core/nav/format';
import { maneuverInstruction } from '../../core/nav/instructions';
import { NavigationService } from '../../core/nav/navigation.service';
import { NotificationsService } from '../../core/notify/notifications.service';
import { VoiceService } from '../../core/nav/voice.service';
import { ActionsService } from '../../core/system/actions.service';
import { NowService } from '../../core/system/now.service';
import { EcoService } from '../../core/system/eco.service';
import { SettingsService } from '../../core/system/settings.service';
import { PlatformService } from '../../core/system/platform.service';
import { ThemeService } from '../../core/system/theme.service';
import { ToastService } from '../../core/system/toast.service';
import { LpSheetHandle } from '../../shared/directives/sheet-handle';
import { LpBanner } from '../../shared/ui/lp-banner';
import { LpIcon } from '../../shared/ui/lp-icon';
import { LpManeuver } from '../../shared/ui/lp-maneuver';
import { LpRouteMap } from '../../shared/ui/lp-route-map';
import type { RouteUser } from '../../shared/ui/route-camera';

/** Guidage en direct : la carte suit la position réelle, le moteur accroche la position au tracé et recalcule si besoin. */
@Component({
  selector: 'lp-navigate-page',
  imports: [LpRouteMap, LpIcon, LpBanner, LpManeuver, LpSheetHandle, TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'ion-page' },
  templateUrl: './navigate.page.html',
})
export class NavigatePage {
  readonly lpId = input.required<string>();
  protected readonly nav = inject(NavigationService);
  protected readonly theme = inject(ThemeService);
  protected readonly voice = inject(VoiceService);
  private readonly loc = inject(LocationService);
  private readonly settings = inject(SettingsService);
  private readonly notify = inject(NotificationsService);
  /** Écran verrouillé : dit la vérité selon le réglage. */
  protected readonly lockHint = computed(() =>
    this.settings.all().notifyArrival ? 'nav.lockedOk' : 'nav.noBackground',
  );
  private readonly data = inject(DataService);
  private readonly actions = inject(ActionsService);
  private readonly now = inject(NowService);
  private readonly router = inject(Router);
  private readonly platform = inject(PlatformService);
  private readonly toast = inject(ToastService);
  private readonly t = inject(TranslocoService);
  private readonly map = viewChild.required<LpRouteMap>('map');

  protected readonly overview = signal(false);
  protected readonly following = signal(true);
  protected readonly mapFailed = signal(false);
  protected readonly northUp = signal(false);
  protected readonly expanded = signal(false);
  /** Hauteurs réelles du bandeau et de la barre (repliée) : la position reste au milieu de la carte visible. */
  protected readonly topH = signal(130);
  protected readonly barH = signal(110);
  private readonly topEl = viewChild<ElementRef<HTMLElement>>('top');
  private readonly barEl = viewChild<ElementRef<HTMLElement>>('bar');

  protected readonly along = computed(() => this.nav.state()?.alongM ?? 0);
  /** Prochain virage à dessiner ; rien pour l'arrivée, déjà marquée par la destination. */
  protected readonly turnAt = computed(() => {
    const st = this.step();
    return st && st.kind !== 'arrive' && st.kind !== 'depart' && !this.nav.headingOnly() ? st.startAlongM : null;
  });
  /** Manœuvre enchaînée juste après la prochaine : « PUIS ». */
  protected readonly then = computed(() => {
    const s = this.nav.state();
    const r = this.nav.route();
    if (!s || !r || this.nav.headingOnly()) return null;
    const a = r.steps[s.nextStep];
    const b = r.steps[s.nextStep + 1];
    if (!a || !b || a.kind === 'arrive') return null;
    return b.startAlongM - a.startAlongM <= (r.mode === 'foot' ? 60 : 200) ? b : null;
  });
  /** Étapes à venir, avec la distance depuis la position. */
  protected readonly steps = computed(() => {
    const s = this.nav.state();
    const r = this.nav.route();
    if (!s || !r || !this.expanded()) return [];
    return r.steps
      .map((step, index) => ({ step, index }))
      .slice(s.nextStep)
      .map((x) => {
        const i = maneuverInstruction(x.step);
        return {
          ...x,
          text: x.step.kind === 'arrive' ? this.t.translate('nav.destination') : this.t.translate(i.key, i.params),
          dist: this.dist(Math.max(0, x.step.startAlongM - s.alongM)),
        };
      });
  });
  protected readonly compassTurn = computed(
    () => `rotate(${this.northUp() || this.overview() ? 0 : -(this.nav.state()?.headingDeg ?? 0)}deg)`,
  );

  protected readonly user = computed<RouteUser | null>(() => {
    const s = this.nav.state();
    const p = this.loc.position();
    if (!p) return null;
    // La position affichée est accrochée au tracé tant qu'on est dessus ; sinon la position brute.
    const on = s && s.phase === 'navigating' && s.onStreet && !this.nav.headingOnly();
    return {
      lat: s && !this.nav.headingOnly() ? s.shown[1] : p.lat,
      lon: s && !this.nav.headingOnly() ? s.shown[0] : p.lon,
      accuracyM: p.accuracyM,
      headingDeg: s ? s.headingDeg : (p.headingDeg ?? null),
      alongM: on ? s.alongM : null,
      leadMps: s?.leadMps ?? 0,
      aligned: s?.aligned ?? false,
    };
  });
  protected readonly eco = inject(EcoService).active;
  protected readonly speed = computed(() => this.nav.state()?.speedMps ?? 0);
  /** « – » quand le récepteur se tait : l'ancienne vitesse serait fausse. */
  protected readonly speedKmh = computed(() => {
    const v = this.nav.state()?.speedMps ?? null;
    return v === null ? '–' : String(Math.round(v * 3.6));
  });
  protected readonly step = computed(() => {
    const s = this.nav.state();
    return s ? (this.nav.route()?.steps[s.nextStep] ?? null) : null;
  });
  /** Au cap (réseau perdu) : flèche vers la pharmacie, relative au sens de la marche. */
  protected readonly rotation = computed(
    () => (this.nav.direct()?.bearingDeg ?? 0) - (this.nav.state()?.headingDeg ?? 0),
  );
  protected readonly instruction = computed(() => {
    if (this.nav.headingOnly()) return this.nav.dest()?.name ?? '';
    const st = this.step();
    if (!st) return '';
    // « Vous êtes arrivé » serait faux tant qu'il reste du chemin.
    if (st.kind === 'arrive' && (this.nav.state()?.distToNextM ?? 0) > 30) return this.t.translate('nav.destination');
    const i = maneuverInstruction(st);
    return this.t.translate(i.key, i.params);
  });
  protected readonly distNext = computed(() => this.dist(this.directM() ?? this.nav.state()?.distToNextM ?? 0));
  protected readonly remainingDist = computed(() => this.dist(this.directM() ?? this.nav.state()?.remainingM ?? 0));
  /** Au cap : distance directe, car le tracé n'est plus suivi. */
  private readonly directM = computed(() => (this.nav.headingOnly() ? this.nav.direct()?.distanceM : undefined));
  protected readonly remainingTime = computed(() => {
    const { h, m } = splitDuration(this.nav.state()?.remainingS ?? 0);
    const txt = h > 0 ? this.t.translate('nav.hours', { h, m }) : this.t.translate('nav.minutes', { n: m });
    return (this.nav.route()?.estimated ? '~' : '') + txt;
  });
  protected readonly eta = computed(() =>
    etaClock((this.now.now$(), this.now.now()), this.nav.state()?.remainingS ?? 0),
  );
  /** Sortie volontaire : l'effet ci-dessous ne doit plus renvoyer vers l'aperçu. */
  private leaving = false;

  constructor() {
    effect(() => {
      const ph = this.nav.phase();
      if (this.leaving) return;
      if (ph === 'arrived') void this.router.navigate(['/arrived', this.lpId()], { replaceUrl: true });
      else if (ph !== 'navigating') void this.router.navigate(['/route', this.lpId()], { replaceUrl: true });
    });
    // Voix absente du téléphone : le dire une fois, avec le moyen d'y remédier sur Android.
    effect(() => {
      if (!this.voice.failed()) return;
      untracked(() =>
        this.toast.show(this.t.translate('nav.voiceUnavailable'), {
          ...(this.platform.platform === 'android'
            ? { actionLabel: this.t.translate('nav.voiceInstall'), action: () => this.voice.install() }
            : {}),
          ms: 8000,
        }),
      );
    });
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      void this.notify.offerArrival().then((on) => (on ? this.loc.restart() : undefined));
      const top = this.topEl()?.nativeElement;
      const bar = this.barEl()?.nativeElement;
      if (!top || !bar) return;
      const ro = new ResizeObserver(() => {
        this.topH.set(Math.round(top.getBoundingClientRect().height));
        // Dépliée, la barre recouvre la carte sans la faire bouger.
        if (!this.expanded()) this.barH.set(Math.round(bar.getBoundingClientRect().height));
      });
      ro.observe(top);
      ro.observe(bar);
      destroyRef.onDestroy(() => ro.disconnect());
    });
    // Retour du téléphone : sans cet écran, le guidage continuerait en silence et l'arrivée ne s'afficherait jamais.
    destroyRef.onDestroy(() => {
      this.leaving = true;
      if (this.nav.phase() === 'navigating') this.nav.finish();
    });
  }

  protected recenter(): void {
    this.overview.set(false);
    this.map().recenter();
  }

  protected toggleVoice(): void {
    const on = this.voice.toggle();
    this.toast.show(this.t.translate(on ? 'nav.soundIsOn' : 'nav.soundIsOff'), { ms: 2000 });
    // Entendre tout de suite la consigne en cours confirme que la voix fonctionne.
    if (on) this.nav.repeat();
  }

  protected call(): void {
    const p = this.nav.dest() ?? this.data.byId(this.lpId());
    if (p) this.actions.call(p);
  }

  protected finish(): void {
    this.leaving = true;
    this.nav.finish();
    void this.router.navigate(['/pharmacy', this.lpId()], { replaceUrl: true });
  }

  private dist(m: number): string {
    return formatDistance(m, this.settings.all().units, this.settings.all().lang);
  }
}
