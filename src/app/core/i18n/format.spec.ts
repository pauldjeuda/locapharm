import { describe, expect, it } from 'vitest';
import { fmtDate, fmtTime, fmtWhen, statusDetail, statusLabelKey, statusShort } from './format';

const T = Date.parse('2026-11-23T08:00:00+01:00');

describe('format (heure du Cameroun)', () => {
  it('heure locale quel que soit le fuseau du téléphone', () => {
    expect(fmtTime(Date.parse('2026-11-23T07:00:00Z'), 'fr')).toBe('08:00');
    expect(fmtTime(Date.parse('2026-11-23T23:30:00Z'), 'en')).toBe('00:30');
  });
  it('date courte FR et EN', () => {
    expect(fmtDate(T, 'fr')).toMatch(/23\s+nov/);
    expect(fmtDate(T, 'en')).toMatch(/23\s+Nov/);
  });
  it('quand : aujourd’hui, demain, jour de semaine', () => {
    const now = Date.parse('2026-11-23T10:00:00+01:00');
    expect(fmtWhen(Date.parse('2026-11-23T20:00:00+01:00'), now, 'fr', "aujourd'hui", 'demain')).toBe(
      "aujourd'hui 20:00",
    );
    expect(fmtWhen(Date.parse('2026-11-24T08:00:00+01:00'), now, 'fr', "aujourd'hui", 'demain')).toBe('demain 08:00');
    expect(fmtWhen(Date.parse('2026-11-26T08:00:00+01:00'), now, 'en', 'today', 'tomorrow')).toMatch(/Thu 08:00/);
  });
});

describe('statusDetail', () => {
  const now = Date.parse('2026-11-23T10:00:00+01:00');
  it('garde : jusqu’à la date de fin', () => {
    const r = statusDetail({ kind: 'garde', until: T, source: 's', retrievedAt: 'x' }, now, 'fr', 'a', 'd');
    expect(r.key).toBe('status.gardeUntil');
    expect(r.params['date']).toMatch(/08:00/);
  });
  it('ouverte avec et sans fin', () => {
    expect(statusDetail({ kind: 'ouverte', basis: 'horaires', until: T }, now, 'fr', 'a', 'd').key).toBe(
      'status.openUntil',
    );
    expect(statusDetail({ kind: 'ouverte', basis: 'horaires' }, now, 'fr', 'a', 'd').key).toBe('status.openNoEnd');
  });
  it('fermée avec et sans prochaine ouverture', () => {
    expect(statusDetail({ kind: 'fermee', basis: 'horaires', opensAt: T }, now, 'fr', 'a', 'd').key).toBe(
      'status.closedOpensAt',
    );
    expect(statusDetail({ kind: 'fermee', basis: 'horaires' }, now, 'fr', 'a', 'd').key).toBe('status.closedNoNext');
  });
  it.each(['no_hours', 'holiday', 'invalid_hours'] as const)('à confirmer : %s', (reason) => {
    expect(statusDetail({ kind: 'a_confirmer', reason }, now, 'fr', 'a', 'd').key).toBe(`status.${reason}`);
  });
  it('libellés courts et clés de badge', () => {
    expect(statusShort({ kind: 'a_confirmer', reason: 'no_hours' }, now, 'fr', 'a', 'd')).toBeNull();
    expect(statusShort({ kind: 'fermee', basis: 'horaires', opensAt: T }, now, 'fr', 'a', 'd')?.key).toBe(
      'status.shortOpensAt',
    );
    expect(statusLabelKey({ kind: 'a_confirmer', reason: 'holiday' })).toBe('status.aConfirmer');
    expect(statusLabelKey({ kind: 'garde', until: 1, source: '', retrievedAt: '' })).toBe('status.garde');
  });
});
