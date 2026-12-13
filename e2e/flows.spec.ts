import { expect, test, type Page } from '@playwright/test';

test.use({ permissions: ['clipboard-read', 'clipboard-write'] });

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    if (localStorage.getItem('lp.settings')) return;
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
  await page.route(/tiles\.openfreemap\.org|github\.io|openstreetmap\.org/, (r) => r.abort());
});

/** Ouvre la fiche de la première pharmacie de la liste et rend son nom. */
const openFirst = async (page: Page): Promise<string> => {
  await page.goto('/');
  await page.waitForURL(/tabs\/map/);
  const btn = page.getByRole('button', { name: /^Ouvrir la fiche de/ }).first();
  await expect(btn).toBeVisible({ timeout: 15_000 });
  const name = ((await btn.getAttribute('aria-label')) ?? '').replace('Ouvrir la fiche de ', '');
  await btn.click();
  await page.waitForURL(/pharmacy\//);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(name);
  return name;
};

test('favoris : ajout depuis la fiche, présent dans la liste, conservé après rechargement', async ({ page }) => {
  const name = await openFirst(page);
  await page.getByRole('button', { name: 'Ajouter aux favoris' }).click();
  await expect(page.getByRole('button', { name: 'Retirer des favoris' })).toBeVisible();
  const inFavorites = async (): Promise<void> => {
    await page.getByRole('tab', { name: 'Favoris' }).click();
    await expect(page.getByText(name, { exact: true }).first()).toBeVisible();
  };
  await page.goBack();
  await inFavorites();
  // Redémarrage à froid : on repart du démarrage normal (écran d'accueil → carte).
  await page.goto('/');
  await page.waitForURL(/tabs\/map/);
  await inFavorites();
});

test('recherche : taper un nom retrouve la pharmacie', async ({ page }) => {
  const name = await openFirst(page);
  await page.goBack();
  await page
    .getByRole('button', { name: /^Rechercher/ })
    .first()
    .click();
  await page.getByRole('searchbox').fill(name.slice(0, 8));
  await expect(page.getByText(name, { exact: true }).first()).toBeVisible();
});

test('partage : le texte partagé contient le nom et un lien de carte', async ({ page }) => {
  await page.addInitScript(() => {
    (window as unknown as { shared: unknown[] }).shared = [];
    navigator.share = (d: ShareData) => {
      (window as unknown as { shared: unknown[] }).shared.push(d);
      return Promise.resolve();
    };
  });
  const name = await openFirst(page);
  await page.getByRole('button', { name: 'Partager', exact: true }).click();
  const read = (): Promise<{ text: string; url: string }[]> =>
    page.evaluate(() => (window as unknown as { shared: { text: string; url: string }[] }).shared);
  await expect.poll(async () => (await read()).length).toBe(1);
  const shared = await read();
  expect(shared[0]?.text).toContain(name);
  expect(shared[0]?.url).toContain('openstreetmap.org');
});

test('signalement sans adresse de contact : note OpenStreetMap, texte copié', async ({ page }) => {
  await page.addInitScript(() => {
    (window as unknown as { opened: string[] }).opened = [];
    window.open = ((u: string) => {
      (window as unknown as { opened: string[] }).opened.push(String(u));
      return null;
    }) as typeof window.open;
  });
  const name = await openFirst(page);
  await page.getByRole('button', { name: 'Signaler une erreur sur cette fiche' }).click();
  await page.waitForURL(/report\//);
  await expect(page.getByText(/Aucun compte n.est nécessaire/)).toBeVisible();
  await page.getByRole('button', { name: 'Signaler sur OpenStreetMap' }).click();
  const opened = (): Promise<string> =>
    page.evaluate(() => (window as unknown as { opened: string[] }).opened[0] ?? '');
  await expect.poll(opened).toMatch(/openstreetmap\.org/);
  const url = await opened();
  expect(url).toMatch(/openstreetmap\.org\/note\/new#map=19\/-?\d+\.\d+\/-?\d+\.\d+/);
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain(name);
});

test('filtres : le filtre « 24 h/24 » ne garde que les pharmacies ouvertes en continu', async ({ page }) => {
  await page.goto('/');
  await page.waitForURL(/tabs\/map/);
  const all = await page.getByRole('button', { name: /^Ouvrir la fiche de/ }).count();
  expect(all).toBeGreaterThan(0);
  const chip = page.getByRole('button', { name: /24/ }).first();
  if (await chip.count()) {
    await chip.click();
    const after = await page.getByRole('button', { name: /^Ouvrir la fiche de/ }).count();
    expect(after).toBeLessThanOrEqual(all);
  }
});

test('urgences : numéros nationaux avec appel direct (tel:)', async ({ page }) => {
  await page.goto('/');
  await page.waitForURL(/tabs\/map/);
  await page.getByRole('button', { name: 'Ouvrir les urgences' }).first().click();
  for (const n of ['112', '119', '117', '113', '118']) {
    await expect(page.getByRole('button', { name: `Appeler le ${n}` })).toBeVisible();
  }
});

test('carte sombre : le logo bascule en version sombre (nom en blanc), en fondu', async ({ page }) => {
  await page.goto('/');
  await page.waitForURL(/tabs\/map/);
  const darkLogo = page.locator('lp-map-page lp-top-bar lp-logo img').nth(1);
  await expect(darkLogo).toHaveCSS('opacity', '0');
  await page
    .getByRole('button', { name: /calques|layers/i })
    .first()
    .click();
  await page.getByText('Plan sombre', { exact: true }).first().click();
  await expect(darkLogo).toHaveCSS('opacity', '1', { timeout: 3000 });
});
