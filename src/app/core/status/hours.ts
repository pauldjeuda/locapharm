import type { HoursEvaluator, Status } from '../models/types';
import { DAY_MS, localParts } from '../time/clock';

/**
 * Analyseur limité de `opening_hours` (sous-ensemble courant d'OSM). La bibliothèque
 * `opening_hours` est sous LGPL : on ne l'embarque pas (voir DECISIONS D-003).
 * Tout ce qui n'est pas reconnu renvoie `null` → statut « à confirmer ».
 */
type Interval = readonly [number, number]; // minutes depuis minuit ; fin > 1440 = nuit à cheval

interface Parsed {
  week: Interval[][];
  ph: Interval[] | null;
}

const DAYS = ['mo', 'tu', 'we', 'th', 'fr', 'sa', 'su'];
const RULE = /^(?:(.+?)\s+)?(off|closed|\d{1,2}:\d{2}-\d{1,2}:\d{2}(?:\s*,\s*\d{1,2}:\d{2}-\d{1,2}:\d{2})*)$/i;
const FULL: Interval[] = [[0, 1440]];

function parseTime(s: string, allow24: boolean): number {
  const [h, m] = s.split(':').map(Number) as [number, number];
  if (!Number.isInteger(h) || !Number.isInteger(m) || m < 0 || m > 59 || h < 0 || h > 24) throw new Error('time');
  if (h === 24 && (m !== 0 || !allow24)) throw new Error('time');
  return h * 60 + m;
}

function parseIntervals(s: string): Interval[] {
  if (/^(off|closed)$/i.test(s)) return [];
  return s.split(',').map((part) => {
    const [a, b] = part.trim().split('-') as [string, string];
    const start = parseTime(a, false);
    let end = parseTime(b, true);
    if (end <= start) end += 1440; // 22:00-02:00
    return [start, end] as const;
  });
}

function parseDays(sel: string | undefined): { days: Set<number>; ph: boolean } {
  const days = new Set<number>();
  let ph = false;
  if (!sel) return { days: new Set([0, 1, 2, 3, 4, 5, 6]), ph };
  for (const raw of sel.split(',')) {
    const tok = raw.trim().toLowerCase();
    if (tok === 'ph') {
      ph = true;
      continue;
    }
    const range = /^([a-z]{2})(?:-([a-z]{2}))?$/.exec(tok);
    const a = range ? DAYS.indexOf(range[1] as string) : -1;
    const b = range?.[2] === undefined ? a : DAYS.indexOf(range[2]);
    if (!range || a < 0 || b < 0) throw new Error('days');
    for (let d = a; ; d = (d + 1) % 7) {
      days.add(d);
      if (d === b) break;
    }
  }
  return { days, ph };
}

export function parseHours(input: string): Parsed | null {
  const text = input.trim();
  if (!text || /["[\]+]|sunrise|sunset|week|easter|SH\b|open\b|unknown/i.test(text)) return null;
  if (text === '24/7') return { week: Array.from({ length: 7 }, () => FULL), ph: null };
  const week: Interval[][] = Array.from({ length: 7 }, () => []);
  let ph: Interval[] | null = null;
  try {
    for (const rule of text.split(';')) {
      const r = rule.trim();
      if (!r) continue;
      const m = RULE.exec(r);
      if (!m) return null;
      const { days, ph: hasPh } = parseDays(m[1]);
      const intervals = parseIntervals(m[2] as string);
      for (const d of days) week[d] = intervals;
      if (hasPh) ph = intervals;
    }
  } catch {
    return null;
  }
  return { week, ph };
}

const LOOKBEHIND = 1;
const LOOKAHEAD = 9;

export class OsmHoursEvaluator implements HoursEvaluator {
  private cache = new Map<string, Parsed | null>();
  private holidays = new Map<number, boolean>();

  constructor(private readonly isHoliday: (t: number) => boolean = () => false) {}

  private holidayOn(noon: number): boolean {
    let v = this.holidays.get(noon);
    if (v === undefined) {
      if (this.holidays.size > 64) this.holidays.clear();
      v = this.isHoliday(noon);
      this.holidays.set(noon, v);
    }
    return v;
  }

  evaluate(hours: string, now: number): Status | null {
    let parsed = this.cache.get(hours);
    if (parsed === undefined) {
      parsed = parseHours(hours);
      this.cache.set(hours, parsed);
    }
    if (!parsed) return null;
    const { dayStart: today, weekday: todayWd } = localParts(now);
    const spans: [number, number][] = [];
    for (let i = -LOOKBEHIND; i < LOOKAHEAD; i++) {
      const dayStart = today + i * DAY_MS;
      const wd = (((todayWd + i) % 7) + 7) % 7;
      const list = parsed.ph && this.holidayOn(dayStart + 12 * 3_600_000) ? parsed.ph : parsed.week[wd];
      for (const [a, b] of list ?? []) spans.push([dayStart + a * 60_000, dayStart + b * 60_000]);
    }
    spans.sort((x, y) => x[0] - y[0]);
    const merged: [number, number][] = [];
    for (const s of spans) {
      const last = merged[merged.length - 1];
      if (last && s[0] <= last[1]) last[1] = Math.max(last[1], s[1]);
      else merged.push([s[0], s[1]]);
    }
    const horizon = today + LOOKAHEAD * DAY_MS;
    const cur = merged.find(([a, b]) => a <= now && now < b);
    if (cur) return { kind: 'ouverte', basis: 'horaires', ...(cur[1] < horizon ? { until: cur[1] } : {}) };
    const next = merged.find(([a]) => a > now);
    return { kind: 'fermee', basis: 'horaires', ...(next ? { opensAt: next[0] } : {}) };
  }
}
