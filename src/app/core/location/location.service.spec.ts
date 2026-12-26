import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppError } from '../errors/app-error';
import { DataService } from '../data/data.service';
import { SettingsService } from '../system/settings.service';
import { CapacitorLocation } from './capacitor-location';
import type { GeoPosition } from './location.port';
import { LocationService } from './location.service';

const show = (v: 'visible' | 'hidden'): void => {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => v });
  document.dispatchEvent(new Event('visibilitychange'));
};
const settle = (): Promise<void> => new Promise((r) => setTimeout(r, 0));

async function make(notifyArrival: boolean, level = 'precise') {
  localStorage.clear();
  let send: (p: GeoPosition) => void = () => undefined;
  let fail: (e: AppError) => void = () => undefined;
  const stop = vi.fn();
  const start = async (cb: typeof send, err: typeof fail): Promise<() => void> => ((send = cb), (fail = err), stop);
  const port = {
    check: async () => level,
    request: vi.fn(async (precise: boolean) => (precise ? 'precise' : 'approximate')),
    current: vi.fn(async (precise: boolean) => ({ lat: 4.05, lon: 9.7, accuracyM: precise ? 5 : 2000, at: 1 })),
    watch: vi.fn(start),
    watchLocked: vi.fn(start),
  };
  TestBed.configureTestingModule({
    providers: [
      { provide: CapacitorLocation, useValue: port },
      { provide: DataService, useValue: { pharmacies: () => [] } },
    ],
  });
  TestBed.inject(SettingsService).set('notifyArrival', notifyArrival);
  const loc = TestBed.inject(LocationService);
  await loc.startTracking();
  return { loc, port, stop, send: (p: GeoPosition) => send(p), fail: (e: AppError) => fail(e) };
}

describe('LocationService : écran verrouillé', () => {
  afterEach(() => show('visible'));

  it('hors guidage : suivi toujours coupé, même si la notification d’arrivée est activée', async () => {
    const { loc, port, stop } = await make(true);
    show('hidden');
    expect(stop).toHaveBeenCalled();
    expect(loc.tracking()).toBe(false);
    expect(port.watchLocked).not.toHaveBeenCalled();
  });
  it('guidage sans la notification : suivi coupé comme avant', async () => {
    const { loc, port, stop } = await make(false);
    await loc.setGuidance(true);
    stop.mockClear();
    show('hidden');
    expect(port.watchLocked).not.toHaveBeenCalled();
    expect(stop).toHaveBeenCalled();
  });
  it('guidage avec la notification : les positions continuent, puis tout s’arrête avec le trajet', async () => {
    const { loc, port, stop, send } = await make(true);
    await loc.setGuidance(true);
    expect(port.watchLocked).toHaveBeenCalledTimes(1);
    stop.mockClear();
    show('hidden');
    expect(stop).not.toHaveBeenCalled();
    send({ lat: 4.05, lon: 9.7, accuracyM: 5, at: 1000 });
    expect(loc.position()?.lat).toBe(4.05);
    await loc.setGuidance(false);
    expect(stop).toHaveBeenCalled();
    expect(loc.tracking()).toBe(false);
  });
  it('service de suivi indisponible : repli sur le suivi normal', async () => {
    const { loc, port, fail } = await make(true);
    port.watch.mockClear();
    await loc.setGuidance(true);
    fail(new AppError('TIMEOUT'));
    await settle();
    expect(port.watch).toHaveBeenCalledTimes(1);
    expect(loc.tracking()).toBe(true);
  });
});

describe('LocationService : position précise seulement au moment utile', () => {
  it('accueil et carte : position approximative, sans demander plus', async () => {
    const { loc, port } = await make(false, 'unknown');
    await loc.locate();
    expect(port.request.mock.calls).toEqual([[false]]);
    expect(port.current).toHaveBeenLastCalledWith(false);
    expect(loc.permission()).toBe('approximate');
    expect(port.watch.mock.calls.every((c) => (c as unknown[])[2] === false)).toBe(true);
  });
  it('« Y aller » : position précise demandée, une seule fois par session', async () => {
    const { loc, port } = await make(false, 'approximate');
    await loc.askPrecise();
    expect(port.request.mock.calls).toEqual([[true]]);
    expect(loc.permission()).toBe('precise');
    expect(port.watch).toHaveBeenLastCalledWith(expect.anything(), expect.anything(), true, 5000);
    expect(loc.position()?.accuracyM).toBe(5);
  });
  it('refus de la position précise : on continue avec l’approximative, sans redemander', async () => {
    const { loc, port } = await make(false, 'approximate');
    port.request.mockResolvedValue('approximate');
    await loc.askPrecise();
    await loc.askPrecise();
    expect(port.request).toHaveBeenCalledTimes(1);
    expect(loc.permission()).toBe('approximate');
    await loc.askPrecise(true);
    expect(port.request).toHaveBeenCalledTimes(2);
  });
});

describe('LocationService : choix de l’utilisateur respectés', () => {
  it('une autre ville est consultée : une localisation automatique ne la remplace pas', async () => {
    const { loc } = await make(false);
    loc.chooseCity('yaounde');
    await loc.locate();
    expect(loc.position()?.lat).toBe(4.05);
    expect(loc.city()).toBe('yaounde');
  });
  it('« Ma position » et l’autorisation donnée ramènent bien à la position réelle', async () => {
    const { loc } = await make(false);
    loc.chooseCity('yaounde');
    loc.useMyPosition();
    await settle();
    expect(loc.city()).toBe('douala');
    loc.manual.set({ city: 'yaounde', lat: 3.86, lon: 11.5 });
    await loc.ask();
    expect(loc.manual()).toBeNull();
  });
  it('GPS rallumé avec une autorisation approximative : elle reste approximative', async () => {
    const { loc, send, fail } = await make(false, 'approximate');
    fail(new AppError('GPS_OFF'));
    expect(loc.permission()).toBe('gps_off');
    send({ lat: 4.05, lon: 9.7, accuracyM: 2000, at: 1000 });
    await settle();
    expect(loc.permission()).toBe('approximate');
  });
});
