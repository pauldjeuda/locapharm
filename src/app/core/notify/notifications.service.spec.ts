import { TestBed } from '@angular/core/testing';
import { TranslocoService } from '@jsverse/transloco';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DialogService } from '../system/dialog.service';
import { PlatformService } from '../system/platform.service';
import { SettingsService } from '../system/settings.service';
import { NotificationsService } from './notifications.service';

const hidden = (v: boolean): void => {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (v ? 'hidden' : 'visible') });
};

function make(o: { granted?: boolean; answer?: boolean } = {}) {
  localStorage.clear();
  const confirm = vi.fn(async () => o.answer ?? true);
  TestBed.configureTestingModule({
    providers: [
      { provide: PlatformService, useValue: { isNative: true, platform: 'android' } },
      { provide: DialogService, useValue: { confirm } },
      { provide: TranslocoService, useValue: { translate: (k: string, p?: { name?: string }) => k + (p?.name ?? '') } },
    ],
  });
  const settings = TestBed.inject(SettingsService);
  const s = TestBed.inject(NotificationsService);
  const local = {
    createChannel: vi.fn(async () => undefined),
    schedule: vi.fn(async () => ({ notifications: [] })),
    requestPermissions: vi.fn(async () => ({ display: (o.granted ?? true) ? 'granted' : 'denied' })),
  };
  s.api = local as never;
  return { s, settings, confirm, local };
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
});
