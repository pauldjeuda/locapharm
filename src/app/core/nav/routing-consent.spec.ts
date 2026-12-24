import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FeaturesService } from '../system/features.service';
import { RoutingConsent } from './routing-consent';
import { RoutingService } from './routing.service';

describe('accord d’itinéraire', () => {
  const net = vi.fn(async () => new Response('{}', { status: 500 }));
  beforeEach(() => {
    localStorage.clear();
    net.mockClear();
    vi.stubGlobal('fetch', net);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('sans accord, aucune requête ne part ; retiré, plus rien ne part', async () => {
    const r = TestBed.inject(RoutingService);
    const c = TestBed.inject(RoutingConsent);
    await expect(r.plan([9.7, 4], [9.71, 4])).rejects.toMatchObject({ code: 'PERMISSION' });
    await expect(r.reroute([9.7, 4], [9.71, 4], 'car')).rejects.toMatchObject({ code: 'PERMISSION' });
    expect(net).not.toHaveBeenCalled();
    c.set(true);
    await expect(r.plan([9.7, 4], [9.71, 4])).rejects.toMatchObject({ code: 'SERVER' });
    expect(net).toHaveBeenCalledTimes(2);
    c.set(false);
    await expect(r.plan([9.7, 4], [9.72, 4])).rejects.toMatchObject({ code: 'PERMISSION' });
    expect(net).toHaveBeenCalledTimes(2);
  });
  it('un accord donné pour un autre service, ou avant qu’il soit nommé, ne vaut plus', () => {
    localStorage.setItem('lp.routeConsent', '1');
    expect(TestBed.inject(RoutingConsent).given()).toBe(false);
  });
});

describe('arrêt à distance', () => {
  it('coupe la fonction nommée, et elle seule', () => {
    const f = TestBed.inject(FeaturesService);
    expect(f.on('navigation')).toBe(true);
    f.disabled.set(['navigation']);
    expect(f.on('navigation')).toBe(false);
    expect(f.on('route')).toBe(true);
  });
});
