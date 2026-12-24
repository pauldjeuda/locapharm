// Politique de confidentialité pour le web, en français et en anglais : `npm run site:privacy`.
// Même texte que dans l'application (src/i18n) : une seule source, donc jamais deux versions qui se contredisent.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

/** À changer à chaque modification du texte. */
const UPDATED = '2026-12-24';
const PAGES = {
  fr: { file: 'confidentialite.html', other: 'privacy.html', otherLabel: 'English version', updated: 'Mise à jour le' },
  en: { file: 'privacy.html', other: 'confidentialite.html', otherLabel: 'Version française', updated: 'Updated on' },
};
const DRAFT = {
  fr: 'Brouillon, à ne pas publier : le nom de l’éditeur et l’adresse de contact ne sont pas renseignés.',
  en: 'Draft, do not publish: the publisher name and the contact address are missing.',
};

const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const fill = (s, v) => s.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, k) => v[k] ?? '');

export function privacyPage(lang, texts, { publisher, contact, service }) {
  const p = texts.legal.privacy;
  const page = PAGES[lang];
  const complete = !!publisher && !!contact;
  const vars = { publisher, contact, service };
  const sections = Object.keys(p)
    .filter((k) => /^s\d+$/.test(k) && (contact || !p[k].includes('{{contact}}')))
    .sort((a, b) => Number(a.slice(1)) - Number(b.slice(1)))
    .map((k) => {
      // « Titre. Texte » : la première phrase sert de titre.
      const text = fill(p[k], vars);
      const cut = text.indexOf('. ');
      return cut > 0 && cut < 60
        ? `<h2>${esc(text.slice(0, cut))}</h2>\n<p>${esc(text.slice(cut + 2))}</p>`
        : `<p>${esc(text)}</p>`;
    });
  const date = new Intl.DateTimeFormat(lang === 'fr' ? 'fr-FR' : 'en-GB', { dateStyle: 'long', timeZone: 'UTC' });
  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(p.title)} - Locapharm</title>
${complete ? '' : '<meta name="robots" content="noindex">\n'}<style>
:root { color-scheme: light dark; }
body { max-width: 42rem; margin: 0 auto; padding: 2rem 1.25rem 4rem; font: 17px/1.6 system-ui, sans-serif; }
h1 { line-height: 1.2; } h2 { margin: 2rem 0 .25rem; font-size: 1.15rem; } p { margin: .25rem 0; overflow-wrap: anywhere; }
.draft { padding: .75rem 1rem; border: 2px solid #b3261e; border-radius: .75rem; font-weight: 600; }
</style>
</head>
<body>
<p><a href="${page.other}" hreflang="${lang === 'fr' ? 'en' : 'fr'}">${page.otherLabel}</a></p>
<h1>${esc(p.title)}</h1>
<p>Locapharm. ${page.updated} ${date.format(new Date(UPDATED))}.</p>
${
  complete
    ? `<p>${esc(fill(`${p.introPublisher} ${p.introContact}`, vars))}</p>`
    : `<p class="draft">${esc(DRAFT[lang])}</p>`
}
${sections.join('\n')}
</body>
</html>
`;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const cfg = readFileSync('src/app/core/config/app-config.ts', 'utf8');
  const service = new URL(/car: '(https:[^']+)'/.exec(cfg)[1]).host;
  const publisher = (process.env.PUBLISHER_NAME ?? '').trim();
  const contact = (process.env.CONTACT_EMAIL ?? '').trim();
  if (process.env.RELEASE === '1' && !(publisher && contact)) {
    console.error('Politique de confidentialité refusée : PUBLISHER_NAME et CONTACT_EMAIL obligatoires');
    process.exit(1);
  }
  mkdirSync('site', { recursive: true });
  for (const [lang, { file }] of Object.entries(PAGES)) {
    const texts = JSON.parse(readFileSync(`src/i18n/${lang}.json`, 'utf8'));
    writeFileSync(`site/${file}`, privacyPage(lang, texts, { publisher, contact, service }));
  }
  console.log(`site/ : politique ${publisher && contact ? 'complète' : 'en brouillon (éditeur ou contact manquant)'}`);
}
