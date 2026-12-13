import type { Pharmacy } from '../models/types';
import { normalize, withinOneEdit } from './normalize';

interface Entry {
  p: Pharmacy;
  name: string;
  words: string[];
  aliases: string[];
  quartier: string;
  landmark: string;
}

export interface SearchHit {
  p: Pharmacy;
  rank: number;
}

export interface SearchPage {
  hits: SearchHit[];
  total: number;
  hasMore: boolean;
}

export const PAGE_SIZE = 30;

/** Rangs : plus petit = meilleur. */
const R_NAME_PREFIX = 0;
const R_NAME_WORD = 1;
const R_ALIAS = 2;
const R_QUARTIER = 3;
const R_LANDMARK = 4;
const R_FUZZY = 5;

export class SearchIndex {
  private readonly entries: Entry[];

  constructor(pharmacies: readonly Pharmacy[]) {
    this.entries = pharmacies.map((p) => {
      const name = normalize(p.name);
      return {
        p,
        name,
        words: name.split(' '),
        aliases: p.aliases.map(normalize),
        quartier: normalize(p.quartier ?? ''),
        landmark: normalize(p.landmark ?? ''),
      };
    });
  }

  /** Tous les mots doivent correspondre ; le rang d'une fiche est celui de son mot le moins bien classé. */
  search(query: string, page = 0, distanceOf?: (p: Pharmacy) => number): SearchPage {
    const tokens = normalize(query).split(' ').filter(Boolean);
    if (tokens.length === 0) return { hits: [], total: 0, hasMore: false };
    const hits: SearchHit[] = [];
    for (const e of this.entries) {
      let worst = -1;
      for (const t of tokens) {
        const r = this.tokenRank(e, t, tokens.length === 1);
        if (r < 0) {
          worst = -1;
          break;
        }
        worst = Math.max(worst, r);
      }
      if (worst >= 0) hits.push({ p: e.p, rank: worst });
    }
    hits.sort(
      (a, b) => a.rank - b.rank || (distanceOf ? distanceOf(a.p) - distanceOf(b.p) : a.p.name.localeCompare(b.p.name)),
    );
    const start = page * PAGE_SIZE;
    return { hits: hits.slice(start, start + PAGE_SIZE), total: hits.length, hasMore: start + PAGE_SIZE < hits.length };
  }

  private tokenRank(e: Entry, t: string, single: boolean): number {
    if (single && e.name.startsWith(t)) return R_NAME_PREFIX;
    if (e.words.some((w) => w.startsWith(t))) return single ? R_NAME_WORD : R_NAME_PREFIX;
    if (e.aliases.some((a) => a.includes(t))) return R_ALIAS;
    if (e.quartier.includes(t)) return R_QUARTIER;
    if (e.landmark.includes(t)) return R_LANDMARK;
    if (t.length >= 4) {
      const pool = [...e.words, ...e.quartier.split(' ')];
      if (pool.some((w) => w.length >= 4 && (withinOneEdit(w, t) || withinOneEdit(w.slice(0, t.length), t))))
        return R_FUZZY;
    }
    return -1;
  }

  /** Quartiers connus d'une ville, pour l'état « aucun résultat ». */
  quartiers(city: Pharmacy['city']): string[] {
    const set = new Set<string>();
    for (const e of this.entries) if (e.p.city === city && e.p.quartier) set.add(e.p.quartier);
    return [...set].sort((a, b) => a.localeCompare(b));
  }
}
