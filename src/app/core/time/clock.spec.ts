import { describe, expect, it } from 'vitest';
import { FixedClock, localParts } from './clock';

describe('localParts (Africa/Douala, UTC+1)', () => {
  it('lundi 2026-12-14 08:30 locale', () => {
    const p = localParts(Date.parse('2026-12-14T08:30:00+01:00'));
    expect(p.weekday).toBe(0);
    expect(p.minutes).toBe(510);
    expect(p.dateKey).toBe('2026-12-14');
  });
  it('minuit local est le jour suivant même si UTC est la veille', () => {
    const p = localParts(Date.parse('2026-12-13T23:30:00Z')); // 00:30 le 14 à Douala
    expect(p.dateKey).toBe('2026-12-14');
    expect(p.weekday).toBe(0);
    expect(p.minutes).toBe(30);
  });
  it('dimanche = 6', () => {
    expect(localParts(Date.parse('2026-12-13T12:00:00+01:00')).weekday).toBe(6);
  });
  it('dayStart correspond à 00:00 local', () => {
    const p = localParts(Date.parse('2026-12-14T08:30:00+01:00'));
    expect(p.dayStart).toBe(Date.parse('2026-12-14T00:00:00+01:00'));
  });
  it('FixedClock avance', () => {
    const c = new FixedClock(1000);
    c.advance(500);
    expect(c.now()).toBe(1500);
  });
});
