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
  for (const label of [
    'Adresse',
    'Téléphone',
    'Horaires',
    'Accès fauteuil roulant',
    'Site web',
    'Services',
    'Dernière vérification',
  ]) {
    await expect(page.getByText(label, { exact: true })).toBeVisible();
  }
  expect(await page.locator('body').innerText()).not.toMatch(FORBIDDEN);
  await page.goto('/');
  await page.waitForURL(/tabs\/map/);
  await page.getByText('Gardes', { exact: true }).last().click();
  await expect(page.getByText('Les gardes ne sont pas disponibles pour cette ville.')).toBeVisible();
  expect(await page.locator('body').innerText()).not.toMatch(FORBIDDEN);
});
