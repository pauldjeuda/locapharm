import { expect, test } from '@playwright/test';

/** Aucune valeur brute, factice ou « à confirmer » à l'écran (la fiche, elle, affiche « Non renseigné »). */
const FORBIDDEN = /\b(undefined|null|NaN|N\/A)\b|À confirmer|^\s*--\s*$/im;

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      'lp.settings',
      JSON.stringify({
        lang: 'fr',
        onboardingDone: true,
        termsAcceptedAt: '2026-01-01T00:00:00Z',
        defaultCity: 'douala',
      }),
    );
  });
  await page.route(/tiles\.openfreemap\.org|github\.io/, (r) => r.abort());
});

test('carte, fiche, gardes et favoris : aucun texte vide ou factice', async ({ page }) => {
  await page.goto('/');
  await page.waitForURL(/tabs\/map/);
  const first = page.getByRole('button', { name: /^Ouvrir la fiche de/ }).first();
  await expect(first).toBeVisible({ timeout: 15_000 });
  expect(await page.locator('body').innerText()).not.toMatch(FORBIDDEN);
  await first.click();
  await page.waitForURL(/pharmacy\//);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  for (const label of ['Adresse', 'Téléphone', 'Horaires'])
    await expect(page.getByText(label, { exact: true })).toBeVisible();
  // Jamais plus de trois lignes vides, et l'origine de la fiche toujours datée.
  expect(await page.getByText('Non renseigné', { exact: true }).count()).toBeLessThanOrEqual(3);
  await expect(page.getByText(/Source : .+, relevé du \d+ \S+ 2026/)).toBeVisible();
  expect(await page.locator('body').innerText()).not.toMatch(FORBIDDEN);
  await page.goto('/');
  await page.waitForURL(/tabs\/map/);
  // L'onglet est masqué sans garde publiée ; l'écran reste correct si l'on y arrive par un ancien lien.
  await expect(page.locator('ion-tab-button', { hasText: 'Gardes' })).toHaveCount(0);
  await page.goto('/tabs/duty');
  await expect(page.getByText('Les gardes ne sont pas disponibles pour cette ville.')).toBeVisible();
  expect(await page.locator('body').innerText()).not.toMatch(FORBIDDEN);
});
