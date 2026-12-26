import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { TranslocoService } from '@jsverse/transloco';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DialogService } from '../system/dialog.service';
import { PlatformService } from '../system/platform.service';
import { SettingsService } from '../system/settings.service';
import { UpdateService } from '../update/update.service';
import { NotificationsService } from './notifications.service';
import { PushService } from './push.service';

function make(
  o: { github?: boolean; granted?: boolean; answer?: boolean; available?: boolean; platform?: string } = {},
) {
  const confirm = vi.fn(async () => o.answer ?? true);
  const check = vi.fn(async () => undefined);
  const nav = vi.fn(async () => true);
  TestBed.configureTestingModule({
    providers: [
      { provide: PlatformService, useValue: { platform: o.platform ?? 'android', isNative: true } },
      { provide: DialogService, useValue: { confirm, request: () => null } },
      { provide: Router, useValue: { navigateByUrl: nav } },
      { provide: UpdateService, useValue: { supported: o.github ?? true, check } },
      { provide: NotificationsService, useValue: { allow: async () => o.granted ?? true } },
      { provide: TranslocoService, useValue: { translate: (k: string) => k } },
    ],
  });
  const s = TestBed.inject(PushService);
  const settings = TestBed.inject(SettingsService);
  settings.set('lang', 'fr');
  TestBed.tick();
  let tap: (e: { kind: 'version' | 'info' }) => void = () => undefined;
  const api = {
    available: vi.fn(async () => ({ available: o.available ?? true })),
    setTopics: vi.fn<(o: { topics: string[]; remove: string[] }) => Promise<void>>(async () => undefined),
    addListener: vi.fn(async (_: string, cb: typeof tap) => {
      tap = cb;
      return { remove: async () => undefined };
    }),
  };
  s.api = api as never;
  const last = (): string[] | undefined => api.setTopics.mock.calls.at(-1)?.[0].topics;
  return { s, settings, api, confirm, check, nav, last, tap: (k: 'version' | 'info') => tap({ kind: k }) };
}

describe('PushService', () => {
  beforeEach(() => localStorage.clear());

  it('aucun abonnement sans accord', async () => {
    const { s, api } = make();
    await s.start();
    expect(api.setTopics).not.toHaveBeenCalled();
  });
  it('iPhone, ou application compilée sans Firebase : rien', async () => {
    const ios = make({ platform: 'ios' });
    await ios.s.start();
    expect(ios.api.available).not.toHaveBeenCalled();
    TestBed.resetTestingModule();
    const none = make({ available: false });
    await none.s.start();
    expect(none.s.supported()).toBe(false);
  });
  it('propose à la deuxième ouverture, une seule fois', async () => {
    const { s, confirm, last } = make();
    await s.start();
    await s.offer();
    expect(confirm).not.toHaveBeenCalled();
    await s.offer();
    expect(last()).toEqual(['infos-fr', 'version-android']);
    await s.offer();
    expect(confirm).toHaveBeenCalledTimes(1);
  });
  it('refus, ou notifications bloquées par le téléphone : rien n’est envoyé à Google, jamais redemandé', async () => {
    for (const o of [{ answer: false }, { granted: false }]) {
      TestBed.resetTestingModule();
      localStorage.clear();
      const { s, confirm, api } = make(o);
      await s.start();
      for (let i = 0; i < 4; i++) await s.offer();
      expect(api.setTopics).not.toHaveBeenCalled();
      expect(confirm).toHaveBeenCalledTimes(1);
    }
  });
  it('version du Play Store : jamais d’annonce de version', async () => {
    const { s, last } = make({ github: false });
    await s.start();
    await s.offer();
    await s.offer();
    expect(last()).toEqual(['infos-fr']);
  });
  it('changement de langue : informations dans la nouvelle langue', async () => {
    const { s, settings, api } = make();
    await s.start();
    await s.set('info', true);
    settings.set('lang', 'en');
    TestBed.tick();
    await vi.waitFor(() =>
      expect(api.setTopics.mock.calls.at(-1)?.[0]).toMatchObject({ topics: ['infos-en'], remove: ['infos-fr'] }),
    );
    await s.set('info', false);
    expect(api.setTopics.mock.calls.at(-1)?.[0]).toMatchObject({ topics: [], remove: ['infos-en'] });
  });
  it('« Nouvelle version » touchée : ouvre la mise à jour ; « Information » : seulement l’application', async () => {
    const { s, check, nav, tap } = make();
    await s.start();
    tap('info');
    await vi.waitFor(() => expect(nav).not.toHaveBeenCalled());
    tap('version');
    await vi.waitFor(() => expect(check).toHaveBeenCalledTimes(1));
    expect(nav).toHaveBeenCalledWith('/tabs/settings');
  });
});
