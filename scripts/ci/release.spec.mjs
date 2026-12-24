import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { privacyPage } from '../site/build-privacy.mjs';

const read = (p) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
const texts = (l) => JSON.parse(read(`src/i18n/${l}.json`));
const who = { publisher: 'Éditeur <Test>', contact: 'contact@example.test', service: 'routing.example.test' };

describe('version de boutique', () => {
  it.each([
    ['rien', {}],
    ['éditeur seul', { PUBLISHER_NAME: 'X' }],
    ['adresse invalide', { PUBLISHER_NAME: 'X', CONTACT_EMAIL: 'pas-une-adresse' }],
  ])('refusée : %s', (_, env) => {
    const r = spawnSync(process.execPath, ['scripts/ci/gen-env.mjs'], {
      env: { PATH: process.env.PATH, RELEASE: '1', ...env },
    });
    expect(r.status).toBe(1);
  });
  it('le numéro de version Play est toujours fourni', () =>
    expect(read('.github/workflows/release.yml')).toMatch(/bundlePlayRelease .*-PlpVersionCode=\$VERSION_CODE/));
  it("aucune trace d'installation d'APK dans le code commun ni dans la version Play", () => {
    const files = execFileSync(
      'git',
      ['ls-files', '-co', '--exclude-standard', 'android/app/src/main', 'android/app/src/play'],
      {
        encoding: 'utf8',
      },
    )
      .split('\n')
      .filter((f) => /\.(java|xml)$/.test(f));
    expect(files.length).toBeGreaterThan(3);
    for (const f of files) {
      let body;
      try {
        body = read(f);
      } catch {
        continue; // fichier déplacé, pas encore enregistré dans git
      }
      expect(body, f).not.toMatch(/REQUEST_INSTALL_PACKAGES|ApkInstaller|package-archive/);
    }
  });
});

describe('politique de confidentialité en ligne', () => {
  it.each(['fr', 'en'])('%s : complète, sans variable oubliée, texte échappé', (l) => {
    const html = privacyPage(l, texts(l), who);
    expect(html).not.toMatch(/\{\{|undefined|class="draft"/);
    expect(html).toContain('Éditeur &lt;Test&gt;');
    expect(html).toContain('routing.example.test');
    expect(html.match(/<h2>/g).length).toBeGreaterThanOrEqual(8);
  });
  it('sans éditeur : marquée brouillon et non référencée', () => {
    const html = privacyPage('fr', texts('fr'), { publisher: '', contact: '', service: 's' });
    expect(html).toContain('class="draft"');
    expect(html).toContain('noindex');
  });
});
