// Génère les sources PNG des icônes et écrans de lancement à partir du logo SVG (aucune image tierce).
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const PIN = (fill, cross) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><path d="M32 3C19.3 3 9 13.2 9 25.8 9 42.6 32 61 32 61s23-18.4 23-35.2C55 13.2 44.7 3 32 3Z" fill="${fill}"/><path d="M28 14h8v9h9v8h-9v9h-8v-9h-9v-8h9z" fill="${cross}"/></svg>`;

const jobs = [
  { file: 'icon-only.png', size: 1024, bg: '#3F5A36', svg: PIN('#F7F9FF', '#3F5A36'), scale: 0.62 },
  { file: 'icon-foreground.png', size: 1024, bg: 'transparent', svg: PIN('#F7F9FF', '#3F5A36'), scale: 0.5 },
  { file: 'icon-background.png', size: 1024, bg: '#3F5A36', svg: '', scale: 0 },
  { file: 'splash.png', size: 2732, bg: '#3F5A36', svg: PIN('#F7F9FF', '#3F5A36'), scale: 0.18 },
  { file: 'splash-dark.png', size: 2732, bg: '#3F5A36', svg: PIN('#F7F9FF', '#3F5A36'), scale: 0.18 },
];

mkdirSync('assets', { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, args: ['--no-sandbox'] });
for (const j of jobs) {
  const page = await browser.newPage({ viewport: { width: j.size, height: j.size } });
  const w = Math.round(j.size * j.scale);
  await page.setContent(
    `<body style="margin:0;background:${j.bg};display:flex;align-items:center;justify-content:center;width:${j.size}px;height:${j.size}px"><div style="width:${w}px;height:${w}px">${j.svg}</div></body>`,
  );
  await page.screenshot({ path: `assets/${j.file}`, omitBackground: j.bg === 'transparent' });
  await page.close();
}
await browser.close();
