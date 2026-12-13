import type { Pharmacy, Status } from '../models/types';

export interface ViewContext {
  /** Statut calculé à l'instant courant ; null si non calculable. */
  status: Status | null;
  /** Distance depuis la position de l'utilisateur ; null si elle n'est pas connue. */
  distanceM: number | null;
}

export interface PharmacyViewModel {
  name: string;
  /** Statut affiché en badge : seulement garde active, ouverte ou fermée (jamais « à confirmer »). */
  badge: Status | null;
  /** Parties d'adresse présentes, dans l'ordre quartier, rue, repère. */
  addressParts: string[];
  addressLine: string;
  phones: string[];
  canCall: boolean;
  openingHours: string | null;
  h24: boolean;
  services: string[];
  wheelchair: 'yes' | 'no' | 'limited' | null;
  website: string | null;
  verifiedAt: string | null;
  distanceM: number | null;
}

const JUNK = /^(n\/?a|null|undefined|nan|-+|\.+|non renseign[ée]e?s?)$/i;

/** Texte utilisable ou null : vide, blanc et valeurs factices n'existent pas. */
export function clean(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const s = v.replace(/\s+/g, ' ').trim();
  return s === '' || JUNK.test(s) ? null : s;
}

const PHONE = /^\+237[26]\d{8}$/;

/**
 * Décide, champ par champ, ce qui est visible. Une information absente, invalide ou non vérifiable n'existe pas :
 * les composants affichent seulement ce que cette fonction renvoie (`@if`), sans valeur par défaut.
 */
export function toPharmacyView(p: Pharmacy, ctx: ViewContext): PharmacyViewModel {
  const seen = new Set<string>();
  const addressParts = [p.quartier, p.street, p.landmark].map(clean).filter((s): s is string => {
    if (!s || seen.has(s.toLowerCase())) return false;
    seen.add(s.toLowerCase());
    return true;
  });
  const phones = [...new Set(p.phones.filter((n) => PHONE.test(n)))];
  const hours = clean(p.openingHours);
  const kind = ctx.status?.kind;
  const website = clean(p.website);
  const verified = clean(p.verifiedAt);
  return {
    name: clean(p.name) ?? '',
    badge: ctx.status && kind !== 'a_confirmer' ? ctx.status : null,
    addressParts,
    addressLine: addressParts.join(', '),
    phones,
    canCall: phones.length > 0,
    openingHours: hours,
    h24: hours?.replace(/\s/g, '') === '24/7',
    services: (p.services ?? []).map(clean).filter((s): s is string => !!s),
    wheelchair: p.wheelchair ?? null,
    website: website && /^https?:\/\/\S+$/i.test(website) ? website : null,
    verifiedAt: verified && Number.isFinite(Date.parse(verified)) ? verified : null,
    distanceM: ctx.distanceM !== null && Number.isFinite(ctx.distanceM) ? ctx.distanceM : null,
  };
}
