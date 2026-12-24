import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { TranslocoService } from '@jsverse/transloco';
import { Subject } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DialogService } from '../system/dialog.service';
import { PlatformService } from '../system/platform.service';
import { SettingsService } from '../system/settings.service';
import { UpdateService } from '../update/update.service';
import { NotificationsService } from './notifications.service';

const hidden = (v: boolean): void => {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (v ? 'hidden' : 'visible') });
};

function make(o: { granted?: boolean; answer?: boolean; available?: boolean; platform?: string } = {}) {
  localStorage.clear();
  const confirm = vi.fn(async () => o.answer ?? true);
  const check = vi.fn(async () => undefined);
  const navigateByUrl = vi.fn(async () => true);
  const platform = o.platform ?? 'android';
  TestBed.configureTestingModule({
    providers: [
      { provide: PlatformService, useValue: { isNative: platform !== 'web', platform } },
      { provide: DialogService, useValue: { confirm } },
      { provide: UpdateService, useValue: { check } },
      { provide: Router, useValue: { url: '/tabs/map', events: new Subject(), navigateByUrl } },
      { provide: TranslocoService, useValue: { translate: (k: string, p?: { name?: string }) => k + (p?.name ?? '') } },
    ],
  });
  const settings = TestBed.inject(SettingsService);
  const s = TestBed.inject(NotificationsService);
  let opened: () => void = () => undefined;
  const local = {
    createChannel: vi.fn(async () => undefined),
    schedule: vi.fn(async () => ({ notifications: [] })),
    requestPermissions: vi.fn(async () => ({ display: (o.granted ?? true) ? 'granted' : 'denied' })),
  };
  const push = {
    status: vi.fn(async () => ({ available: o.available ?? true })),
    subscribe: vi.fn(async () => undefined),
    unsubscribe: vi.fn(async () => undefined),
    addListener: vi.fn(async (_: string, cb: () => void) => ((opened = cb), { remove: async () => undefined })),
  };
  s.api = { local, push } as never;
  return { s, settings, confirm, check, navigateByUrl, local, push, tap: () => opened() };
}

describe('NotificationsService', () => {
  beforeEach(() => hidden(false));
  afterEach(() => hidden(false));

  it('arrivée écran verrouillé : une notification, avec le nom de la pharmacie', async () => {
    const { s, settings, local } = make();
    settings.set('notifyArrival', true);
    hidden(true);
    await s.arrived('Pharmacie X');
    expect(local.schedule).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(local.schedule.mock.calls[0])).toContain('Pharmacie X');
  });
  it('arrivée écran allumé, ou réglage coupé : aucune notification', async () => {
    const { s, settings, local } = make();
    settings.set('notifyArrival', true);
    await s.arrived('X');
    settings.set('notifyArrival', false);
    hidden(true);
    await s.arrived('X');
    expect(local.schedule).not.toHaveBeenCalled();
  });
  it('proposition d’arrivée : une seule fois, même après un refus', async () => {
    const { s, settings, confirm, local } = make({ answer: false });
    expect(await s.offerArrival()).toBe(false);
    expect(await s.offerArrival()).toBe(false);
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(settings.all().notifyArrival).toBe(false);
    expect(local.requestPermissions).not.toHaveBeenCalled();
  });
  it('téléphone qui refuse les notifications : le réglage ne ment pas', async () => {
    const { s, settings } = make({ granted: false });
    expect(await s.setArrival(true)).toBe(false);
    expect(settings.all().notifyArrival).toBe(false);
  });
  it('mises à jour : rien n’est demandé à Firebase avant l’accord, puis abonnement dans la langue choisie', async () => {
    const { s, settings, push } = make();
    settings.set('lang', 'fr');
    await s.init();
    TestBed.tick();
    expect(push.subscribe).not.toHaveBeenCalled();
    await s.setUpdates(true);
    TestBed.tick();
    expect(push.subscribe).toHaveBeenLastCalledWith({ lang: 'fr' });
    settings.set('lang', 'en');
    TestBed.tick();
    expect(push.subscribe).toHaveBeenLastCalledWith({ lang: 'en' });
    await s.setUpdates(false);
    expect(push.unsubscribe).toHaveBeenCalled();
  });
  it('version construite sans Firebase, ou iPhone : option absente', async () => {
    const a = make({ available: false });
    await a.s.init();
    expect(a.s.updatesSupported()).toBe(false);
    TestBed.resetTestingModule();
    const b = make({ platform: 'ios' });
    await b.s.init();
    expect(b.push.status).not.toHaveBeenCalled();
    expect(b.s.arrivalSupported).toBe(true);
  });
  it('notification touchée : ouvre la feuille de mise à jour', async () => {
    const { s, check, navigateByUrl, tap } = make();
    await s.init();
    tap();
    await vi.waitFor(() => expect(check).toHaveBeenCalled());
    expect(navigateByUrl).toHaveBeenCalledWith('/tabs/settings');
  });
});
