import { describe, expect, it } from 'vitest';
import { OsmHoursEvaluator, parseHours } from './hours';

// Semaine de référence : lundi 2026-12-14 … dimanche 2026-12-20 (heure du Cameroun)
const DAY: Record<string, string> = { Mo: '14', Tu: '15', We: '16', Th: '17', Fr: '18', Sa: '19', Su: '20' };
const at = (d: string, hm: string): number => Date.parse(`2026-12-${DAY[d]}T${hm}:00+01:00`);
/** Prochaine occurrence (après `now`) du jour/heure indiqués : « Mo 08:00 » peut désigner lundi prochain. */
const edgeTs = (edge: string, now: number): number => {
  const t = at(edge.slice(0, 2), edge.slice(3));
  return t > now ? t : t + 7 * 86_400_000;
};
const holiday = (t: number): boolean => new Date(t + 3_600_000).toISOString().startsWith('2026-12-25');
const ev = new OsmHoursEvaluator(holiday);

type Case = [string, string, string, 'ouverte' | 'fermee' | 'x', string?];
const cases: Case[] = [
  ['Mo-Fr 08:00-20:00', 'Mo', '12:00', 'ouverte', 'Mo 20:00'],
  ['Mo-Fr 08:00-20:00', 'Mo', '07:59', 'fermee', 'Mo 08:00'],
  ['Mo-Fr 08:00-20:00', 'Mo', '08:00', 'ouverte', 'Mo 20:00'],
  ['Mo-Fr 08:00-20:00', 'Mo', '20:00', 'fermee', 'Tu 08:00'],
  ['Mo-Fr 08:00-20:00', 'Fr', '20:01', 'fermee', 'Mo 08:00'],
  ['Mo-Fr 08:00-20:00', 'Sa', '12:00', 'fermee', 'Mo 08:00'],
  ['Mo-Fr 08:00-20:00', 'Su', '09:00', 'fermee', 'Mo 08:00'],
  ['Mo-Sa 08:00-20:00', 'Sa', '19:59', 'ouverte', 'Sa 20:00'],
  ['Mo-Sa 08:00-20:00', 'Su', '12:00', 'fermee', 'Mo 08:00'],
  ['Mo-Su 08:00-20:00', 'Su', '12:00', 'ouverte', 'Su 20:00'],
  ['08:00-20:00', 'We', '12:00', 'ouverte', 'We 20:00'],
  ['Mo,We,Fr 09:00-17:00', 'Tu', '10:00', 'fermee', 'We 09:00'],
  ['Mo,We,Fr 09:00-17:00', 'We', '10:00', 'ouverte', 'We 17:00'],
  ['Mo-Fr 08:00-12:00,14:00-18:00', 'Mo', '13:00', 'fermee', 'Mo 14:00'],
  ['Mo-Fr 08:00-12:00,14:00-18:00', 'Mo', '11:59', 'ouverte', 'Mo 12:00'],
  ['Mo-Fr 08:00-12:00,14:00-18:00', 'Mo', '14:00', 'ouverte', 'Mo 18:00'],
  ['Mo-Fr 08:00-12:00, 14:00-18:00', 'Mo', '15:00', 'ouverte', 'Mo 18:00'],
  ['Mo-Fr 08:00-18:00; Sa 08:00-13:00', 'Sa', '12:00', 'ouverte', 'Sa 13:00'],
  ['Mo-Fr 08:00-18:00; Sa 08:00-13:00', 'Sa', '13:00', 'fermee', 'Mo 08:00'],
  ['Mo-Fr 08:00-18:00; Sa 08:00-13:00; Su off', 'Su', '10:00', 'fermee', 'Mo 08:00'],
  ['Mo-Sa 08:00-20:00; Su,PH off', 'Su', '10:00', 'fermee', 'Mo 08:00'],
  ['Mo-Su 08:00-20:00; We off', 'We', '10:00', 'fermee', 'Th 08:00'],
  ['Mo-Su 08:00-20:00; We closed', 'We', '10:00', 'fermee', 'Th 08:00'],
  ['24/7', 'Mo', '03:00', 'ouverte'],
  ['24/7', 'Su', '23:59', 'ouverte'],
  ['Mo-Su 00:00-24:00', 'Th', '03:00', 'ouverte'],
  ['Mo-Fr 00:00-24:00; Sa,Su 08:00-12:00', 'Sa', '13:00', 'fermee', 'Su 08:00'],
  ['Mo-Su 22:00-06:00', 'Mo', '23:00', 'ouverte', 'Tu 06:00'],
  ['Mo-Su 22:00-06:00', 'Tu', '03:00', 'ouverte', 'Tu 06:00'],
  ['Mo-Su 22:00-06:00', 'Tu', '12:00', 'fermee', 'Tu 22:00'],
  ['Mo-Fr 20:00-02:00', 'Sa', '01:00', 'ouverte', 'Sa 02:00'],
  ['Mo-Fr 20:00-02:00', 'Sa', '21:00', 'fermee', 'Mo 20:00'],
  ['Fr,Sa 18:00-24:00', 'Fr', '23:30', 'ouverte', 'Sa 00:00'],
  ['Sa-Mo 09:00-17:00', 'Su', '10:00', 'ouverte', 'Su 17:00'],
  ['Sa-Mo 09:00-17:00', 'Tu', '10:00', 'fermee', 'Sa 09:00'],
  ['mo-fr 08:00-18:00', 'Mo', '10:00', 'ouverte', 'Mo 18:00'],
  ['Mo 8:00-18:00', 'Mo', '10:00', 'ouverte', 'Mo 18:00'],
  ['Mo-Fr 08:30-17:45', 'Mo', '17:44', 'ouverte', 'Mo 17:45'],
  ['Mo-Fr 08:30-17:45', 'Mo', '08:29', 'fermee', 'Mo 08:30'],
  ['Mo off', 'Mo', '10:00', 'fermee'],
];

describe('OsmHoursEvaluator', () => {
  it.each(cases)('%s @ %s %s → %s', (hours, d, hm, kind, edge) => {
    const now = at(d, hm);
    const s = ev.evaluate(hours, now);
    expect(s).not.toBeNull();
    expect(s?.kind).toBe(kind);
    if (edge && s?.kind === 'ouverte') expect(s.until).toBe(edgeTs(edge, now));
    if (edge && s?.kind === 'fermee') expect(s.opensAt).toBe(edgeTs(edge, now));
  });

  it('24/7 : pas de fin', () => {
    const s = ev.evaluate('24/7', at('Mo', '10:00'));
    expect(s).toEqual({ kind: 'ouverte', basis: 'horaires' });
  });

  it('jour férié avec règle PH off : fermée', () => {
    const noel = Date.parse('2026-12-25T10:00:00+01:00');
    expect(ev.evaluate('Mo-Su 08:00-20:00; PH off', noel)?.kind).toBe('fermee');
  });

  it('jour férié avec règle PH horaires', () => {
    const noel = Date.parse('2026-12-25T10:00:00+01:00');
    expect(ev.evaluate('Mo-Su 08:00-20:00; PH 09:00-12:00', noel)?.kind).toBe('ouverte');
    expect(ev.evaluate('Mo-Su 08:00-20:00; PH 09:00-12:00', Date.parse('2026-12-25T13:00:00+01:00'))?.kind).toBe(
      'fermee',
    );
  });

  it('même résultat quel que soit le fuseau de l’appareil (instant absolu)', () => {
    const a = ev.evaluate('Mo-Fr 08:00-20:00', Date.parse('2026-12-14T07:30:00Z')); // 08:30 Douala
    expect(a?.kind).toBe('ouverte');
    const b = ev.evaluate('Mo-Fr 08:00-20:00', Date.parse('2026-12-14T06:30:00Z')); // 07:30 Douala
    expect(b?.kind).toBe('fermee');
  });
});

describe('formes non reconnues → null (à confirmer)', () => {
  it.each([
    '',
    'toujours',
    'Mo-Fr 08:00-20:00 "sur rendez-vous"',
    'Dec 25 off',
    'Mo-Fr sunrise-sunset',
    'Mo-Fr 08:00+',
    'Mo-Fr 25:00-26:00',
    'Mo-Fr 08:60-09:00',
    'Xx 08:00-09:00',
    'week 1-4 Mo 08:00-09:00',
    'Mo-Fr 08:00-20:00 open',
  ])('%j', (h) => {
    expect(parseHours(h)).toBeNull();
    expect(ev.evaluate(h, at('Mo', '10:00'))).toBeNull();
  });
});
