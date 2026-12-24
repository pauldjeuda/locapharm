const ABBR: readonly [RegExp, string][] = [
  [/^(av|ave)\.?\s+/i, 'Avenue '],
  [/^(bd|bld|blvd|boul)\.?\s+/i, 'Boulevard '],
  [/^r\.\s*/i, 'Rue '],
  [/^rte\.?\s+/i, 'Route '],
  [/\bdr\.?\s+/gi, 'Docteur '],
  [/\bste[\s.-]+/gi, 'Sainte '],
  [/\bst[\s.-]+/gi, 'Saint '],
];

/** Mot de tête → comment on le dit : « la rue », « l'avenue »… et la préposition naturelle. */
const KINDS: Record<string, readonly [string, string]> = {
  rue: ['la rue', 'dans'],
  ruelle: ['la ruelle', 'dans'],
  impasse: ["l'impasse", 'dans'],
  allée: ["l'allée", 'dans'],
  avenue: ["l'avenue", 'sur'],
  boulevard: ['le boulevard', 'sur'],
  route: ['la route', 'sur'],
  autoroute: ["l'autoroute", 'sur'],
  chemin: ['le chemin', 'sur'],
  piste: ['la piste', 'sur'],
  place: ['la place', 'sur'],
  pont: ['le pont', 'sur'],
  voie: ['la voie', 'sur'],
};

/** Nom de voie tel qu'une personne le dirait : « dans la rue Joss », pas « sur Rue Joss ». Le nom lui-même n'est pas changé. */
export function sayStreet(raw: string, lang: 'fr' | 'en'): { name: string; into: string } {
  if (lang === 'en') return { name: raw, into: `onto ${raw}` };
  const full = ABBR.reduce((s, [re, to]) => s.replace(re, to), raw.trim());
  const cut = full.indexOf(' ');
  const kind = cut > 0 ? KINDS[full.slice(0, cut).toLowerCase()] : undefined;
  if (!kind) return { name: full, into: `sur ${full}` };
  const name = `${kind[0]} ${full.slice(cut + 1)}`;
  return { name, into: `${kind[1]} ${name}` };
}
