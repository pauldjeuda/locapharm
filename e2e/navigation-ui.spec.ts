import { expect, test, type BrowserContext, type Page } from '@playwright/test';

/** Interface de guidage et boutons de carte : chaque commande doit produire un effet visible. */
const STYLE = {
  version: 8,
  glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
  sources: {},
  layers: [],
};
const START = { lat: 4.05, lon: 9.7 };
const LON = 0.001; // ~111 m
const coords = [
  ...Array.from({ length: 11 }, (_, i) => [START.lon + i * LON, START.lat]),
  ...Array.from({ length: 10 }, (_, i) => [START.lon + 10 * LON, START.lat + (i + 1) * LON]),
];
const osrm = {
  code: 'Ok',
  routes: [
    {
      distance: 2220,
      duration: 1500,
      geometry: { type: 'LineString', coordinates: coords },
      legs: [
        {
          steps: [
            { distance: 1110, duration: 750, name: 'Rue Test', maneuver: { type: 'depart', location: coords[0] } },
            {
              distance: 1110,
              duration: 750,
              name: 'Avenue Fin',
              maneuver: { type: 'turn', modifier: 'left', location: coords[10] },
            },
            { distance: 0, duration: 0, name: '', maneuver: { type: 'arrive', location: coords[20] } },
          ],
        },
      ],
    },
  ],
};

test.use({
  permissions: ['geolocation'],
  geolocation: { latitude: START.lat, longitude: START.lon, accuracy: 10 },
  viewport: { width: 390, height: 844 },
});

async function boot(page: Page): Promise<void> {
  await page.addInitScript(() => {
    if (!localStorage.getItem('lp.settings'))
      localStorage.setItem(
        'lp.settings',
        JSON.stringify({ lang: 'fr', onboardingDone: true, termsAcceptedAt: '2026-01-01T00:00:00Z' }),
      );
    localStorage.setItem('lp.routeConsent', 'routing.openstreetmap.de');
    const calls: string[] = [];
    (window as unknown as { calls: string[] }).calls = calls;
    speechSynthesis.speak = (u) => void calls.push(u.text);
    speechSynthesis.cancel = () => void calls.push('STOP');
  });
  await page.route(/github\.io/, (r) => r.abort());
  await page.route(/tiles\.openfreemap\.org/, (r) =>
    /styles/.test(r.request().url()) ? r.fulfill({ json: STYLE }) : r.abort(),
  );
  await page.route(/routing\.openstreetmap\.de/, (r) => r.fulfill({ json: osrm }));
  await page.goto('/');
  await expect(page).toHaveURL(/tabs\/map/, { timeout: 15_000 });
}

async function guide(page: Page): Promise<void> {
  await boot(page);
  await page
    .getByRole('button', { name: /^Itinéraire vers/ })
    .first()
    .click({ timeout: 15_000 });
  await page.getByRole('button', { name: /Démarrer l'itinéraire/ }).click({ timeout: 15_000 });
  await expect(page).toHaveURL(/\/navigate\//);
  await expect(page.locator('[data-puck]')).toBeVisible();
}

const move = async (context: BrowserContext, i: number): Promise<void> => {
  await context.setGeolocation({ latitude: START.lat, longitude: START.lon + i * 0.0001, accuracy: 10 });
  await new Promise((r) => setTimeout(r, 500));
};
const calls = (page: Page) => page.evaluate(() => (window as unknown as { calls: string[] }).calls);
const centre = async (page: Page, sel: string): Promise<{ x: number; y: number }> => {
  const b = await page.locator(sel).boundingBox();
  return { x: (b?.x ?? 0) + (b?.width ?? 0) / 2, y: (b?.y ?? 0) + (b?.height ?? 0) / 2 };
};
async function drag(page: Page, dx: number, dy: number, y = 400): Promise<void> {
  await page.mouse.move(195, y);
  await page.mouse.down();
  for (let i = 1; i <= 10; i++) await page.mouse.move(195 + (dx * i) / 10, y + (dy * i) / 10);
  await page.waitForTimeout(80);
  await page.mouse.up();
}

test('guidage : explorer la carte la libère, « Recentrer » ramène sur la position', async ({ page, context }) => {
  await guide(page);
  await page.waitForTimeout(1200);
  const pill = page.getByRole('button', { name: 'Recentrer' });
  await expect(pill).toHaveCount(0);
  const home = await centre(page, '[data-puck]');
  expect(Math.abs(home.x - 195)).toBeLessThan(6);
  expect(home.y).toBeGreaterThan(844 * 0.5);

  for (let i = 1; i <= 3; i++) await move(context, i);
  await drag(page, -120, -140);
  await expect(pill).toBeVisible();
  // De nouvelles positions arrivent : la carte ne doit plus revenir toute seule.
  for (let i = 4; i <= 6; i++) await move(context, i);
  await expect(pill).toBeVisible();
  expect(Math.abs((await centre(page, '[data-puck]')).y - home.y)).toBeGreaterThan(60);

  await pill.click();
  await expect(pill).toHaveCount(0);
  await page.waitForTimeout(1200);
  const back = await centre(page, '[data-puck]');
  expect(Math.abs(back.x - 195)).toBeLessThan(8);
  expect(Math.abs(back.y - home.y)).toBeLessThan(12);
});

test('guidage : vue d’ensemble, orientation et détails du trajet', async ({ page }) => {
  await guide(page);
  await page.waitForTimeout(1000);
  await page.getByRole('button', { name: "Vue d'ensemble" }).click();
  await page.waitForTimeout(900);
  const puck = await centre(page, '[data-puck]');
  expect(puck.y).toBeGreaterThan(100);
  expect(puck.y).toBeLessThan(740);
  await page.getByRole('button', { name: 'Recentrer' }).click();
  await page.waitForTimeout(900);
  await page.getByRole('button', { name: /vers le nord/ }).click();
  await expect(page.getByRole('button', { name: /sens de la marche/ })).toBeVisible();
  await page.getByRole('button', { name: 'Détails du trajet' }).click();
  await expect(page.getByText('Étapes', { exact: true })).toBeVisible();
  await expect(page.locator('ol li')).toHaveCount(2);
  await page.getByRole('button', { name: 'Masquer les détails' }).click();
  await expect(page.locator('ol li')).toHaveCount(0);
});

test('guidage : la voix parle au départ, se coupe, se réactive, et le choix est conservé', async ({ page }) => {
  await guide(page);
  await expect
    .poll(() => calls(page))
    .toContainEqual(expect.stringMatching(/^C'est parti\. Prenez la rue Test\. Dans 1,1 kilomètre, tournez à gauche/));
  await page.getByRole('button', { name: 'Couper la voix' }).click();
  await expect(page.getByText('Consignes vocales coupées')).toBeVisible();
  expect((await calls(page)).at(-1)).toBe('STOP');
  const n = (await calls(page)).length;
  await page.getByRole('button', { name: /Répéter la consigne/ }).click();
  expect((await calls(page)).length).toBe(n);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('lp.settings') ?? '{}').voice)).toBe(false);
  await page.getByRole('button', { name: 'Activer la voix' }).click();
  await expect.poll(async () => (await calls(page)).at(-1)).toMatch(/tournez à gauche/);
});

test('carte : la liste ne ramène pas la carte pendant l’exploration, « Ma position » recentre', async ({
  page,
  context,
}) => {
  await boot(page);
  const dot = '.maplibregl-marker[aria-label="Position"]';
  await expect(page.locator(dot)).toBeVisible({ timeout: 15_000 });
  await page.waitForTimeout(1200);
  const home = await centre(page, dot);
  await drag(page, -110, -60, 330);
  await page.waitForTimeout(600);
  const away = await centre(page, dot);
  expect(Math.abs(away.x - home.x)).toBeGreaterThan(60);
  await context.setGeolocation({ latitude: START.lat, longitude: START.lon + 0.0003, accuracy: 10 });
  await page.waitForTimeout(1200);
  expect(Math.abs((await centre(page, dot)).x - home.x)).toBeGreaterThan(60);
  await page.locator('lp-map-page lp-icon-button button').nth(1).click();
  await page.waitForTimeout(1500);
  const back = await centre(page, dot);
  expect(Math.abs(back.x - home.x)).toBeLessThan(8);
  expect(Math.abs(back.y - home.y)).toBeLessThan(8);
});

test('fiche : « Voir sur la carte » sélectionne la pharmacie et la montre en tête', async ({ page }) => {
  await boot(page);
  const first = page.getByRole('button', { name: /^Ouvrir la fiche de/ }).nth(2);
  const name = ((await first.getAttribute('aria-label')) ?? '').replace('Ouvrir la fiche de ', '');
  await first.click();
  await page.getByRole('button', { name: /Voir sur la carte/ }).click();
  const card = page.getByRole('region', { name: 'Sélectionnée' });
  await expect(card).toContainText(name);
  await page.waitForTimeout(900);
  await card.getByRole('button', { name: 'Fermer la sélection' }).click();
  await expect(card).toHaveCount(0);
});

test('aperçu : le panneau se replie et le retour ramène à l’écran d’origine', async ({ page }) => {
  await boot(page);
  await page
    .getByRole('button', { name: /^Itinéraire vers/ })
    .first()
    .click();
  await expect(page.getByRole('button', { name: /Démarrer l'itinéraire/ })).toBeVisible({ timeout: 15_000 });
  await page.getByRole('button', { name: 'Réduire le panneau' }).click();
  await expect(page.getByRole('button', { name: /autre application/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Démarrer l'itinéraire/ })).toBeVisible();
  await page.getByRole('button', { name: 'Retour' }).click();
  await expect(page).toHaveURL(/tabs\/map/);
});

test('guidage : distances affichées conformes à la position (WGS84)', async ({ page, context }) => {
  await guide(page);
  let at = 0;
  // Valeurs calculées à part : virage à 1 110,4 m du départ, puis 1 105,8 m jusqu'au bout.
  for (const [lon, toTurn, left] of [
    [0.0025, '830 m', '1,9 km'],
    [0.0055, '500 m', '1,6 km'],
    [0.008, '220 m', '1,3 km'],
  ] as const) {
    // Par bonds de 33 m : un saut de plusieurs centaines de mètres serait écarté comme une erreur du GPS.
    while (at < lon - 1e-9) {
      at = Math.min(lon, at + 0.0003);
      await context.setGeolocation({ latitude: START.lat, longitude: START.lon + at, accuracy: 5 });
      await page.waitForTimeout(700);
    }
    await expect(page.getByRole('button', { name: new RegExp(`^${toTurn}, Tournez à gauche`) })).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.locator('[data-nav="remaining"]')).toContainText(left);
  }
});

test('départ en retrait de la rue : position réelle, consigne pour rejoindre, pas de recalcul', async ({
  page,
  context,
}) => {
  // 44 m au sud du tracé : une cour, un immeuble.
  await context.setGeolocation({ latitude: START.lat - 0.0004, longitude: START.lon, accuracy: 8 });
  await guide(page);
  await expect
    .poll(() => calls(page))
    .toContainEqual(expect.stringMatching(/Rejoignez d'abord la rue Test, à 40 mètres/));
  await page.waitForTimeout(8000);
  expect((await calls(page)).filter((c) => /autre chemin/i.test(c))).toEqual([]);
});

test('le repère glisse : aucune image avec un saut, même entre deux positions espacées', async ({ page, context }) => {
  await guide(page);
  await page.getByRole('button', { name: "Vue d'ensemble" }).click();
  await page.waitForTimeout(1500);
  await page.evaluate(() => {
    const el = document.querySelector('[data-puck]') as HTMLElement;
    const xs: number[] = ((window as unknown as { xs: number[] }).xs = []);
    const f = (): void => {
      const b = el.getBoundingClientRect();
      xs.push(b.x + b.width / 2);
      requestAnimationFrame(f);
    };
    f();
  });
  // 11 m toutes les demi-secondes (80 km/h) : à une vitesse impossible, le garde-fou des sauts GPS fausserait la mesure.
  for (let i = 1; i <= 16; i++) await move(context, i);
  await page.waitForTimeout(2500);
  const xs = await page.evaluate(() => (window as unknown as { xs: number[] }).xs);
  const jumps = xs.slice(1).map((x, i) => Math.abs(x - (xs[i] as number)));
  const total = Math.abs((xs.at(-1) as number) - (xs[0] as number));
  expect(total).toBeGreaterThan(20);
  expect(Math.max(...jumps)).toBeLessThan(total / 8);
  // Au demi-pixel près : arrondi au pixel entier, le repère tremblerait.
  expect(xs.some((x) => Math.abs(x - Math.round(x)) > 0.05)).toBe(true);
});
