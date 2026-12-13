/**
 * Numéros d'urgence nationaux du Cameroun (numéros courts publics, identiques sur tous les réseaux).
 * Liste fixe embarquée : elle doit marcher hors ligne et sans données publiées.
 * À recouper avec une source officielle (voir docs/A_FAIRE_HUMAIN.md, D-018).
 */
export interface NationalNumber {
  id: string;
  number: string;
  icon: 'call' | 'shield' | 'flame' | 'medkit';
  label: { fr: string; en: string };
}

export const NATIONAL_NUMBERS: readonly NationalNumber[] = [
  { id: 'general', number: '112', icon: 'call', label: { fr: 'Urgence générale', en: 'General emergency' } },
  {
    id: 'samu',
    number: '119',
    icon: 'medkit',
    label: { fr: 'SAMU (urgences médicales)', en: 'SAMU (medical emergencies)' },
  },
  { id: 'police', number: '117', icon: 'shield', label: { fr: 'Police secours', en: 'Police' } },
  { id: 'gendarmerie', number: '113', icon: 'shield', label: { fr: 'Gendarmerie', en: 'Gendarmerie' } },
  { id: 'pompiers', number: '118', icon: 'flame', label: { fr: 'Sapeurs-pompiers', en: 'Fire brigade' } },
];
