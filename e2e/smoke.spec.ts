import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('lp.settings', JSON.stringify({ lang: 'fr' })));
  // Aucun appel réseau externe : tuiles et données distantes sont refusées, l'application doit rester utilisable.
  await page.route(/tiles\.openfreemap\.org|github\.io/, (r) => r.abort());
});

test('onboarding puis carte : l’acceptation est obligatoire', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveURL(/onboarding/);
  await page.getByRole('button', { name: 'Suivant' }).click();
  await page.getByRole('button', { name: 'Suivant' }).click();
  const start = page.getByRole('button', { name: 'Commencer' });
  await expect(start).toBeDisabled();
  await page.getByRole('switch').click();
  await start.click();
  await expect(page).toHaveURL(/permission/);
  await page.getByRole('button', { name: /Douala/ }).click();
  await expect(page).toHaveURL(/tabs\/map/);
});

test('les quatre onglets s’ouvrent et aucune erreur non réseau n’apparaît', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() =>
    localStorage.setItem(
      'lp.settings',
      JSON.stringify({ lang: 'fr', onboardingDone: true, termsAcceptedAt: '2026-01-01T00:00:00Z' }),
    ),
  );
  await page.goto('/tabs/map');
  for (const name of ['Gardes', 'Favoris', 'Réglages', 'Carte']) {
    await page.locator('ion-tab-button', { hasText: name }).click();
    await expect(page.locator('ion-tab-button.tab-selected', { hasText: name })).toBeVisible();
  }
  expect(errors).toEqual([]);
});

test('urgences : la feuille liste les numéros nationaux avec un bouton d’appel', async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem('lp.settings', JSON.stringify({ lang: 'fr', onboardingDone: true })),
  );
  await page.goto('/tabs/map');
  await page
    .getByRole('button', { name: /urgences/i })
    .first()
    .click();
  await expect(page.getByRole('button', { name: 'Appeler le 112' })).toBeVisible();
});
