import { Injectable, inject } from '@angular/core';
import { APP_CONFIG } from '../config/app-config';
import { AppError } from '../errors/app-error';
import { RoutingConsent } from './routing-consent';
import { parseOsrmRoutes, type LngLat, type Route, type TravelMode } from './route';

type Profile = 'foot' | 'car';
const CACHE_MS = 30 * 60_000;
const TIMEOUT_MS = 10_000;

export type Plan = Record<TravelMode, Route[] | null>;

/**
 * Calcul d'itinéraire sur demande uniquement : annule la requête précédente, cache local 30 min, délai 10 s,
 * position de départ arrondie à 4 décimales (environ 11 m) avant l'envoi. Aucune clé, aucun identifiant n'est envoyé.
 */
@Injectable({ providedIn: 'root' })
export class RoutingService {
  private readonly cfg = inject(APP_CONFIG);
  private readonly agreement = inject(RoutingConsent);
  private readonly cache = new Map<string, { at: number; json: unknown }>();
  private ctl: AbortController | undefined;

  /** Départ arrondi (vie privée) ; destination exacte : adresse publique, et 8 m d'écart suffisent à changer de rue. */
  private path(a: LngLat, b: LngLat): string {
    return `${a[0].toFixed(4)},${a[1].toFixed(4)};${b[0].toFixed(6)},${b[1].toFixed(6)}`;
  }

  private async raw(profile: Profile, from: LngLat, to: LngLat, signal: AbortSignal): Promise<unknown> {
    // Dernier verrou : sans accord en cours, aucune position ne part, quel que soit l'écran qui demande.
    if (!this.agreement.given()) throw new AppError('PERMISSION', 'itinéraire en ligne non autorisé');
    const path = this.path(from, to);
    const k = `${profile}|${path}`;
    const hit = this.cache.get(k);
    if (hit && Date.now() - hit.at < CACHE_MS) return hit.json;
    const url = `${this.cfg.routingEndpoints[profile]}${path}?overview=full&geometries=geojson&steps=true&alternatives=true`;
    const json = await this.fetchJson(url, signal);
    this.cache.set(k, { at: Date.now(), json });
    return json;
  }

  /** Annulation et délai réunis à la main : `AbortSignal.any` manque avant iOS 17.4, et tout calcul y échouait. */
  private async fetchJson(url: string, signal: AbortSignal): Promise<unknown> {
    const ctl = new AbortController();
    const stop = (): void => ctl.abort();
    if (signal.aborted) throw new AppError('CANCELLED');
    signal.addEventListener('abort', stop, { once: true });
    let late = false;
    const timer = setTimeout(() => {
      late = true;
      ctl.abort();
    }, TIMEOUT_MS);
    try {
      const res = await fetch(url, { credentials: 'omit', signal: ctl.signal });
      if (res.status === 429) throw new AppError('SERVER', 'rate limit');
      if (!res.ok) throw new AppError('SERVER', `HTTP ${res.status}`);
      return (await res.json()) as unknown;
    } catch (e) {
      if (signal.aborted) throw new AppError('CANCELLED');
      if (e instanceof AppError) throw e;
      throw new AppError(late ? 'TIMEOUT' : 'NETWORK');
    } finally {
      clearTimeout(timer);
      signal.removeEventListener('abort', stop);
    }
  }

  /** À pied et voiture sont demandés ; la moto est dérivée de la voiture (durée estimée, marquée « ~ »). */
  async plan(from: LngLat, to: LngLat): Promise<Plan> {
    this.ctl?.abort();
    const ctl = new AbortController();
    this.ctl = ctl;
    const [foot, car] = await Promise.allSettled([
      this.raw('foot', from, to, ctl.signal),
      this.raw('car', from, to, ctl.signal),
    ]);
    if (ctl.signal.aborted) throw new AppError('CANCELLED');
    const parse = (r: PromiseSettledResult<unknown>, mode: TravelMode): Route[] | null => {
      if (r.status !== 'fulfilled') return null;
      try {
        return parseOsrmRoutes(r.value, mode, mode);
      } catch {
        return null;
      }
    };
    const plan: Plan = {
      foot: parse(foot, 'foot'),
      car: parse(car, 'car'),
      moto: car.status === 'fulfilled' ? parse(car, 'moto') : null,
    };
    if (!plan.foot && !plan.car) throw car.status === 'rejected' ? AppError.from(car.reason) : new AppError('NETWORK');
    return plan;
  }

  /** Recalcul en cours de route : un seul itinéraire, du point courant à la pharmacie. */
  async reroute(from: LngLat, to: LngLat, mode: TravelMode): Promise<Route> {
    this.ctl?.abort();
    const ctl = new AbortController();
    this.ctl = ctl;
    const profile: Profile = mode === 'foot' ? 'foot' : 'car';
    const json = await this.raw(profile, from, to, ctl.signal);
    return parseOsrmRoutes(json, mode, 'rr')[0] as Route;
  }

  cancel(): void {
    this.ctl?.abort();
  }
}
