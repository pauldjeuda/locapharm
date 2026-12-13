import { describe, expect, it } from 'vitest';
import type { Coverage, Duty, Pharmacy } from '../models/types';
import { OsmHoursEvaluator } from './hours';
import { dutyKnown, nextBoundary, resolveStatus } from './status';

const ph = (over: Partial<Pharmacy> = {}): Pharmacy => ({
  lpId: 'LP1',
  refs: {},
  name: 'Test',
  aliases: [],
  lat: 4.05,
  lon: 9.7,
  phones: [],
  city: 'douala',
  openingHours: 'Mo-Su 08:00-20:00',
  sources: [],
  ...over,
});
const cov = (over: Partial<Coverage> = {}): Coverage => ({
  id: 'C1',
  city: 'douala',
  start: '2026-12-14T08:00:00+01:00',
  end: '2026-12-21T08:00:00+01:00',
  source: { name: 'Test', authorization: 'ref-test', retrievedAt: '2026-12-13' },
  ...over,
});
const duty: Duty[] = [{ coverageId: 'C1', lpId: 'LP1' }];
const hours = new OsmHoursEvaluator();
const no = (): boolean => false;
const T = (s: string): number => Date.parse(s);

describe('resolveStatus', () => {
  it('garde active prime sur les horaires', () => {
    const s = resolveStatus(ph(), T('2026-12-15T23:00:00+01:00'), [cov()], duty, hours, no);
    expect(s).toMatchObject({ kind: 'garde', until: T('2026-12-21T08:00:00+01:00'), source: 'Test' });
  });
  it('1 s avant la fin de la garde : encore de garde', () => {
    const s = resolveStatus(ph(), T('2026-12-21T07:59:59+01:00'), [cov()], duty, hours, no);
    expect(s?.kind).toBe('garde');
  });
  it('à la seconde de fin : plus de garde (intervalle semi-ouvert)', () => {
    const s = resolveStatus(ph(), T('2026-12-21T08:00:00+01:00'), [cov()], duty, hours, no);
    expect(s?.kind).toBe('ouverte');
  });
  it('avant le début : pas de garde', () => {
    const s = resolveStatus(ph(), T('2026-12-14T07:59:59+01:00'), [cov()], duty, hours, no);
    expect(s?.kind).not.toBe('garde');
  });
  it('autre ville : pas de garde', () => {
    expect(resolveStatus(ph({ city: 'yaounde' }), T('2026-12-15T10:00:00+01:00'), [cov()], duty, hours, no)?.kind).toBe(
      'ouverte',
    );
  });
  it('autre pharmacie : pas de garde', () => {
    expect(resolveStatus(ph({ lpId: 'LP2' }), T('2026-12-15T10:00:00+01:00'), [cov()], duty, hours, no)?.kind).toBe(
      'ouverte',
    );
  });
  it('plusieurs couvertures : la plus longue', () => {
    const c2 = cov({ id: 'C2', end: '2026-12-30T08:00:00+01:00' });
    const d2 = [...duty, { coverageId: 'C2', lpId: 'LP1' }];
    const s = resolveStatus(ph(), T('2026-12-15T10:00:00+01:00'), [cov(), c2], d2, hours, no);
    expect(s).toMatchObject({ kind: 'garde', until: T('2026-12-30T08:00:00+01:00') });
  });
  it('fermée définitivement : null', () => {
    expect(resolveStatus(ph({ closedPermanently: true }), 0, [], [], hours, no)).toBeNull();
  });
  it('sans horaires : à confirmer', () => {
    expect(resolveStatus(ph({ openingHours: undefined }), 0, [], [], hours, no)).toEqual({
      kind: 'a_confirmer',
      reason: 'no_hours',
    });
  });
  it('horaires invalides : à confirmer', () => {
    expect(resolveStatus(ph({ openingHours: 'bientôt' }), 0, [], [], hours, no)).toEqual({
      kind: 'a_confirmer',
      reason: 'invalid_hours',
    });
  });
  it('jour férié sans PH : à confirmer', () => {
    expect(resolveStatus(ph(), 0, [], [], hours, () => true)).toEqual({ kind: 'a_confirmer', reason: 'holiday' });
  });
  it('jour férié avec 24/7 : évalué', () => {
    expect(resolveStatus(ph({ openingHours: '24/7' }), 0, [], [], hours, () => true)?.kind).toBe('ouverte');
  });
  it('même résultat pour un même instant, quel que soit le fuseau du téléphone', () => {
    const t = Date.parse('2026-12-15T23:30:00Z'); // 00:30 le 16 à Douala
    expect(resolveStatus(ph(), t, [cov()], duty, hours, no)?.kind).toBe('garde');
  });
});

describe('dutyKnown', () => {
  it('faux sans couverture', () => expect(dutyKnown('douala', 0, [])).toBe(false));
  it('faux pour une autre ville', () =>
    expect(dutyKnown('yaounde', T('2026-12-15T10:00:00+01:00'), [cov()])).toBe(false));
  it('faux si la couverture est expirée', () =>
    expect(dutyKnown('douala', T('2026-12-22T10:00:00+01:00'), [cov()])).toBe(false));
  it('vrai si active', () => expect(dutyKnown('douala', T('2026-12-15T10:00:00+01:00'), [cov()])).toBe(true));
});

describe('nextBoundary', () => {
  it('prend la plus proche échéance future', () => {
    const now = T('2026-12-15T10:00:00+01:00');
    expect(nextBoundary(now, [cov()], [{ kind: 'ouverte', basis: 'horaires', until: now + 5000 }])).toBe(now + 5000);
  });
  it('null si rien', () => expect(nextBoundary(0, [], [])).toBeNull());
});
