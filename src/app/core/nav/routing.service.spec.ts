import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RoutingConsent } from './routing-consent';
import { RoutingService } from './routing.service';
import type { LngLat } from './route';

const A: LngLat = [9.7, 4.05];
const B: LngLat = [9.71, 4.05];
const step = (type: string, location: LngLat) => ({
  distance: 1100,
  duration: 800,
  name: 'Rue',
  maneuver: { type, location },
});
const osrm = JSON.stringify({
  code: 'Ok',
  routes: [
    {
      distance: 1100,
      duration: 800,
      geometry: { coordinates: [A, B] },
      legs: [{ steps: [step('depart', A), step('arrive', B)] }],
    },
  ],
});

describe('RoutingService', () => {
  const any = AbortSignal.any;
  beforeEach(() => {
    localStorage.clear();
    TestBed.inject(RoutingConsent).set(true);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
    AbortSignal.any = any;
  });

  it('iPhone avant iOS 17.4 (sans AbortSignal.any) : l’itinéraire est calculé', async () => {
    (AbortSignal as { any?: unknown }).any = undefined;
    vi.stubGlobal('fetch', async () => new Response(osrm));
    const plan = await TestBed.inject(RoutingService).plan(A, B);
    expect(plan.foot).toHaveLength(1);
    expect(plan.car).toHaveLength(1);
  });
  it('annulé pendant la lecture de la réponse : une annulation, pas une panne', async () => {
    vi.stubGlobal('fetch', async (_: string, o: RequestInit) => ({
      ok: true,
      status: 200,
      json: () =>
        new Promise((_ok, ko) =>
          o.signal?.addEventListener('abort', () => ko(new DOMException('coupé', 'AbortError'))),
        ),
    }));
    const r = TestBed.inject(RoutingService);
    const p = r.reroute(A, B, 'car');
    await new Promise((x) => setTimeout(x, 0));
    r.cancel();
    await expect(p).rejects.toMatchObject({ code: 'CANCELLED' });
  });
  it('service muet : délai dépassé après 10 s, y compris pendant la lecture', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', async (_: string, o: RequestInit) => ({
      ok: true,
      status: 200,
      json: () =>
        new Promise((_ok, ko) => o.signal?.addEventListener('abort', () => ko(new DOMException('', 'AbortError')))),
    }));
    const p = expect(TestBed.inject(RoutingService).reroute(A, B, 'car')).rejects.toMatchObject({ code: 'TIMEOUT' });
    await vi.advanceTimersByTimeAsync(10_001);
    await p;
  });
});
