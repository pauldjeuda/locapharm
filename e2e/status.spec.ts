import { expect, test } from '@playwright/test';

test('synchronisation impossible : les données en cache restent affichées avec un état hors ligne', async ({
  page,
}) => {
  await page.addInitScript(() =>
    localStorage.setItem(
      'lp.settings',
      JSON.stringify({
        lang: 'fr',
        onboardingDone: true,
        termsAcceptedAt: '2026-01-01T00:00:00Z',
        defaultCity: 'douala',
      }),
    ),
  );
  await page.route(/tiles\.openfreemap\.org|github\.io/, (r) => r.abort());
  await page.goto('/');
  await expect(page).toHaveURL(/tabs\/map/, { timeout: 15_000 });
  await expect(page.getByRole('button', { name: /^Ouvrir la fiche de/ }).first()).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText('Vous êtes hors ligne')).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole('button', { name: /^Ouvrir la fiche de/ }).first()).toBeVisible();
});

test('une feuille ouverte range la barre d’onglets, qui revient à la fermeture', async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem(
      'lp.settings',
      JSON.stringify({
        lang: 'fr',
        onboardingDone: true,
        termsAcceptedAt: '2026-01-01T00:00:00Z',
        defaultCity: 'douala',
      }),
    ),
  );
  await page.route(/tiles\.openfreemap\.org|github\.io/, (r) => r.abort());
  await page.goto('/');
  await expect(page).toHaveURL(/tabs\/map/, { timeout: 15_000 });
  const bar = page.locator('ion-tab-bar.lp-tabbar');
  await expect(bar).not.toHaveClass(/lp-tabbar-hidden/);
  await page.getByRole('button', { name: 'Filtres', exact: true }).click();
  await expect(bar).toHaveClass(/lp-tabbar-hidden/);
  const dialog = page.getByRole('dialog', { name: 'Filtres' });
  await expect
    .poll(async () => {
      const box = await dialog.boundingBox();
      return box ? Math.round(box.y + box.height) : 9999;
    })
    .toBeLessThanOrEqual(844);
  await page.keyboard.press('Escape');
  await expect(bar).not.toHaveClass(/lp-tabbar-hidden/);
});
