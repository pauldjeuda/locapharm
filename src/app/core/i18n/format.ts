import type { Status } from '../models/types';

export type Lang = 'fr' | 'en';
const TZ = 'Africa/Douala';

const locale = (l: Lang): string => (l === 'fr' ? 'fr-FR' : 'en-GB');

/** Date courte (« 23 nov. »), toujours à l'heure du Cameroun, indépendamment du fuseau du téléphone. */
export function fmtDate(ms: number, lang: Lang): string {
  return new Intl.DateTimeFormat(locale(lang), { timeZone: TZ, day: 'numeric', month: 'short' }).format(ms);
}

/** Avec l'année : l'âge d'une donnée doit rester clair des mois plus tard. */
export function fmtDateYear(ms: number, lang: Lang): string {
  return new Intl.DateTimeFormat(locale(lang), {
    timeZone: TZ,
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(ms);
}

export function fmtDateLong(ms: number, lang: Lang): string {
  return new Intl.DateTimeFormat(locale(lang), { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'long' }).format(
    ms,
  );
}

export function fmtTime(ms: number, lang: Lang): string {
  return new Intl.DateTimeFormat(locale(lang), {
    timeZone: TZ,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(ms);
}

export function fmtDateTime(ms: number, lang: Lang): string {
  return `${fmtDate(ms, lang)} ${fmtTime(ms, lang)}`;
}

/** « aujourd'hui 08:00 », « demain 08:00 » ou « lun. 08:00 » pour une prochaine ouverture. */
export function fmtWhen(ms: number, now: number, lang: Lang, today: string, tomorrow: string): string {
  const day = (t: number): number => Math.floor((t + 3_600_000) / 86_400_000);
  const d = day(ms) - day(now);
  const time = fmtTime(ms, lang);
  if (d === 0) return `${today} ${time}`;
  if (d === 1) return `${tomorrow} ${time}`;
  const wd = new Intl.DateTimeFormat(locale(lang), { timeZone: TZ, weekday: 'short' }).format(ms);
  return `${wd} ${time}`;
}

export interface StatusText {
  key: string;
  params: Record<string, string>;
}

/** Libellé détaillé d'un statut avec sa base (« selon horaires déclarés », « de garde jusqu'au… »). */
export function statusDetail(s: Status, now: number, lang: Lang, today: string, tomorrow: string): StatusText {
  switch (s.kind) {
    case 'garde':
      return { key: 'status.gardeUntil', params: { date: fmtDateTime(s.until, lang) } };
    case 'ouverte':
      return s.until === undefined
        ? { key: 'status.openNoEnd', params: {} }
        : { key: 'status.openUntil', params: { time: fmtTime(s.until, lang) } };
    case 'fermee':
      return s.opensAt === undefined
        ? { key: 'status.closedNoNext', params: {} }
        : { key: 'status.closedOpensAt', params: { when: fmtWhen(s.opensAt, now, lang, today, tomorrow) } };
    case 'a_confirmer':
      return { key: `status.${s.reason}`, params: {} };
  }
}

/** Version courte pour une ligne de liste. */
export function statusShort(s: Status, now: number, lang: Lang, today: string, tomorrow: string): StatusText | null {
  if (s.kind === 'garde') return { key: 'status.shortUntil', params: { time: fmtDateTime(s.until, lang) } };
  if (s.kind === 'ouverte' && s.until !== undefined)
    return { key: 'status.shortUntil', params: { time: fmtTime(s.until, lang) } };
  if (s.kind === 'fermee' && s.opensAt !== undefined) {
    return { key: 'status.shortOpensAt', params: { when: fmtWhen(s.opensAt, now, lang, today, tomorrow) } };
  }
  return null;
}

export const statusLabelKey = (s: Status): string =>
  s.kind === 'a_confirmer' ? 'status.aConfirmer' : `status.${s.kind}`;
