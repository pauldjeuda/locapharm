/** Horloge injectée partout : aucun Date.now() dans la logique métier. */
export interface Clock {
  now(): number;
}

export const systemClock: Clock = { now: () => Date.now() };

export class FixedClock implements Clock {
  constructor(private t: number) {}
  now(): number {
    return this.t;
  }
  set(t: number): void {
    this.t = t;
  }
  advance(ms: number): void {
    this.t += ms;
  }
}

/** Le Cameroun n'a pas d'heure d'été : UTC+1 en permanence (Africa/Douala). */
export const BUSINESS_OFFSET_MS = 3_600_000;
export const DAY_MS = 86_400_000;

export interface LocalParts {
  /** 0 = lundi … 6 = dimanche */
  weekday: number;
  /** minutes depuis minuit, heure locale du Cameroun */
  minutes: number;
  /** AAAA-MM-JJ, heure locale du Cameroun */
  dateKey: string;
  /** début du jour local, en ms UTC */
  dayStart: number;
}

/** Décomposition indépendante du fuseau de l'appareil. */
export function localParts(ms: number): LocalParts {
  const shifted = ms + BUSINESS_OFFSET_MS;
  const dayIndex = Math.floor(shifted / DAY_MS);
  const minutes = Math.floor((shifted - dayIndex * DAY_MS) / 60_000);
  const d = new Date(dayIndex * DAY_MS);
  // 1er janvier 1970 = jeudi → lundi = 0
  const weekday = (((dayIndex + 3) % 7) + 7) % 7;
  return {
    weekday,
    minutes,
    dateKey: d.toISOString().slice(0, 10),
    dayStart: dayIndex * DAY_MS - BUSINESS_OFFSET_MS,
  };
}
