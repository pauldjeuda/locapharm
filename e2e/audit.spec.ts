import { expect, test, type Page } from '@playwright/test';

/** Parcours de tous les écrans : aucune clé de traduction brute, aucune valeur factice, aucune erreur de page. */
const RAW_KEY =
  /\b(?:a11y|app|common|disclaimer|duty|emergency|favorites|filters|help|legal|legalNav|map|nav|onboarding|permission|pharmacy|report|search|settings|status|update|diagnostics)\.[a-zA-Z][a-zA-Z0-9_]*(?:\.[a-zA-Z0-9_]+)*\b/;
const FORBIDDEN = /\b(undefined|null|NaN|N\/A)\b|\{\{|À confirmer|\[object/;

const setup = async (page: Page, lang: 'fr' | 'en', theme: 'light' | 'dark'): Promise<string[]> => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(
    ([l, t]) =>
      localStorage.setItem(
        'lp.settings',
        JSON.stringify({ lang: l, theme: t, onboardingDone: true, termsAcceptedAt: '2026-01-01T00:00:00Z' }),
      ),
    [lang, theme],
  );
  await page.route(/tiles\.openfreemap\.org|github\.io|routing\.openstreetmap\.de/, (r) => r.abort());
  return errors;
};

const check = async (page: Page, where: string): Promise<void> => {
  await page.waitForTimeout(500);
  const text = await page.locator('body').innerText();
  expect(text, `${where} : clé brute`).not.toMatch(RAW_KEY);
  expect(text, `${where} : valeur factice`).not.toMatch(FORBIDDEN);
};

for (const [lang, theme] of [
  ['fr', 'light'],
  ['en', 'light'],
  ['fr', 'dark'],
] as const) {
  test(`parcours de tous les écrans (${lang}, ${theme})`, async ({ page }) => {
    const errors = await setup(page, lang, theme);
    await page.goto('/');
    await page.waitForURL(/tabs\/map/);
    const fiche = page.getByRole('button', { name: /^(Ouvrir la fiche de|Open details for)/i }).first();
    await expect(fiche).toBeVisible({ timeout: 15_000 });
    await check(page, 'carte');
    await fiche.click();
    await page.waitForURL(/pharmacy\/([^/?]+)/);
    const id = /pharmacy\/([^/?]+)/.exec(page.url())?.[1] ?? '';
    await check(page, 'fiche');
    for (const path of [
      '/tabs/duty',
      '/tabs/favorites',
      '/tabs/settings',
      '/search',
      `/report/${id}`,
      '/report/missing',
      '/legal/privacy',
      '/legal/terms',
      '/legal/disclaimerDoc',
      '/legal/licenses',
      '/help/status',
      '/diagnostics',
      `/route/${id}`,
      '/permission',
      '/onboarding',
    ]) {
      await page.goto(path);
      await check(page, path);
    }
    expect(errors, 'erreurs de page').toEqual([]);
  });
}
