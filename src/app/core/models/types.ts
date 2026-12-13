export type CityId = 'douala' | 'yaounde';
export const CITY_IDS: readonly CityId[] = ['douala', 'yaounde'];

export interface Pharmacy {
  lpId: string;
  refs: { osm?: string; overture?: string };
  name: string;
  aliases: string[];
  lat: number;
  lon: number;
  phones: string[];
  city: CityId;
  quartier?: string;
  street?: string;
  landmark?: string;
  wheelchair?: 'yes' | 'no' | 'limited';
  website?: string;
  services?: string[];
  openingHours?: string;
  bank?: 'left' | 'right';
  verifiedAt?: string;
  closedPermanently?: boolean;
  sources: { name: string; retrievedAt: string }[];
}

export interface Coverage {
  id: string;
  city: CityId;
  /** ISO avec décalage +01:00, intervalle [start, end[ */
  start: string;
  end: string;
  source: { name: string; url?: string; authorization: string; retrievedAt: string };
}

export interface Duty {
  coverageId: string;
  lpId: string;
}

export interface Manifest {
  schema: 1;
  version: string;
  generatedAt: string;
  files: { path: string; sha256: string; bytes: number }[];
  app: {
    minSupported: string;
    latest: string;
    disabled: string[];
    notice?: { fr: string; en: string };
  };
}

export type StatusKind = 'garde' | 'ouverte' | 'fermee' | 'a_confirmer';

export type Status =
  | { kind: 'garde'; until: number; source: string; retrievedAt: string }
  | { kind: 'ouverte'; until?: number; basis: 'horaires' }
  | { kind: 'fermee'; opensAt?: number; basis: 'horaires' }
  | { kind: 'a_confirmer'; reason: 'no_hours' | 'holiday' | 'invalid_hours' };

export interface HoursEvaluator {
  evaluate(hours: string, now: number): Status | null;
}

export type Units = 'km' | 'mi';
export type SortMode = 'distance' | 'name';
