import { expect, test } from '@playwright/test';

const FORBIDDEN = /\b(undefined|null|NaN|N\/A)\b|non configurée|\{\{|À confirmer/i;

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    if (localStorage.getItem('lp.settings')) return;
    localStorage.setItem(
      'lp.settings',
      JSON.stringify({ lang: 'fr', onboardingDone: true, termsAcceptedAt: '2026-01-01T00:00:00Z' }),
    );
  });
  await page.route(/tiles\.openfreemap\.org|github\.io/, (r) => r.abort());
});

const openSettings = async (page: import('@playwright/test').Page): Promise<void> => {
  await page.goto('/tabs/map');
  await page.locator('ion-tab-button', { hasText: 'Réglages' }).click();
  await expect(page.getByRole('heading', { name: 'Affichage' })).toBeVisible();
};

test('réglages : rien d’annoncé qui ne marche pas (contact, mise à jour hors Android)', async ({ page }) => {
  await openSettings(page);
  expect(await page.locator('body').innerText()).not.toMatch(FORBIDDEN);
  await expect(page.getByText("Contacter l'éditeur")).toHaveCount(0);
  await expect(page.getByText('Signaler un bug')).toHaveCount(0);
  await expect(page.getByText('Vérifier la mise à jour')).toHaveCount(0);
});

test('réglages : le rayon par défaut s’applique tout de suite aux filtres de la carte', async ({ page }) => {
  await openSettings(page);
  await page
    .locator('lp-settings-page')
    .getByRole('slider', { name: /rayon/i })
    .evaluate((el: HTMLInputElement) => {
      el.value = '12';
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
  await expect
    .poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('lp.filters') ?? '{}').radiusKm))
    .toBe(12);
});

test('réglages : la ville par défaut change la ville de la carte', async ({ page }) => {
  await openSettings(page);
  await page.getByRole('radiogroup', { name: 'Ville par défaut' }).getByRole('radio', { name: 'Yaoundé' }).click();
  await expect
    .poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('lp.settings') ?? '{}').defaultCity))
    .toBe('yaounde');
  await page.locator('ion-tab-button', { hasText: 'Carte' }).click();
  await expect(page.getByText('Yaoundé').first()).toBeVisible();
});

test('politique de confidentialité : pas de texte de remplacement sans éditeur ni contact', async ({ page }) => {
  await page.goto('/legal/privacy');
  await expect(page.getByText('Sans compte.')).toBeVisible();
  const text = await page.locator('body').innerText();
  expect(text).not.toMatch(FORBIDDEN);
  expect(text).not.toContain('Responsable');
  expect(text).not.toContain('Vos droits');
});
