/** Voix féminines françaises et anglaises de Google (liste Readium Speech) : Android ne dit pas si une voix est une femme. */
const FEMALE: Record<'fr' | 'en', readonly string[]> = {
  fr: ['fr-fr-x-frc', 'fr-fr-x-fra', 'fr-fr-x-vlf', 'fr-ca-x-caa', 'fr-ca-x-cac'],
  en: ['en-gb-x-gba', 'en-gb-x-gbc', 'en-gb-x-gbg'],
};

export interface AndroidVoice {
  voiceURI: string;
  lang: string;
  localService: boolean;
}

/**
 * Rang de la voix à demander à Android, -1 pour la voix par défaut du téléphone. Jamais une voix « réseau » : elle enverrait
 * les noms de rues du trajet à un serveur, et se tairait sans connexion.
 */
export function pickAndroidVoice(voices: readonly AndroidVoice[], lang: 'fr' | 'en'): number {
  for (const id of FEMALE[lang]) {
    const i = voices.findIndex((v) => v.localService && v.voiceURI.toLowerCase().startsWith(id));
    if (i >= 0) return i;
  }
  return voices.findIndex(
    (v) => v.localService && v.lang.toLowerCase().startsWith(lang) && /female|femme/i.test(v.voiceURI),
  );
}
