// Génère public/icons/sprite.svg depuis ionicons (MIT). Usage : node scripts/assets/build-sprite.mjs
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const NAMES = [
  'map',
  'map-outline',
  'navigate',
  'navigate-outline',
  'call',
  'call-outline',
  'search',
  'options-outline',
  'locate',
  'locate-outline',
  'medkit',
  'medkit-outline',
  'heart',
  'heart-outline',
  'share-social-outline',
  'arrow-back',
  'arrow-forward',
  'arrow-up',
  'close',
  'chevron-down',
  'chevron-up',
  'chevron-forward',
  'warning',
  'time-outline',
  'shield-checkmark-outline',
  'settings-outline',
  'settings',
  'bookmark',
  'bookmark-outline',
  'flash-outline',
  'location',
  'location-outline',
  'cloud-offline-outline',
  'refresh',
  'trash-outline',
  'copy-outline',
  'information-circle-outline',
  'mail-outline',
  'bug-outline',
  'moon-outline',
  'sunny-outline',
  'contrast-outline',
  'list',
  'list-outline',
  'checkmark',
  'checkmark-circle',
  'alert-circle-outline',
  'walk-outline',
  'shield-outline',
  'document-text-outline',
  'lock-closed-outline',
  'ellipsis-horizontal',
  'remove',
  'add',
  'expand-outline',
  'contract-outline',
  'flag-outline',
  'call',
  'help-circle-outline',
  'download-outline',
  'phone-portrait-outline',
  'star-outline',
  'compass-outline',
  'time',
  'sync-outline',
  'volume-high',
  'volume-mute',
];
const out = [];
for (const name of [...new Set(NAMES)]) {
  const svg = readFileSync(join(root, 'node_modules/ionicons/dist/svg', `${name}.svg`), 'utf8');
  const viewBox = /viewBox="([^"]+)"/.exec(svg)?.[1] ?? '0 0 512 512';
  const inner = svg
    .replace(/^[\s\S]*?<svg[^>]*>/, '')
    .replace(/<\/svg>\s*$/, '')
    .replace(/<title>[\s\S]*?<\/title>/, '');
  out.push(`<symbol id="i-${name}" viewBox="${viewBox}">${inner}</symbol>`);
}
mkdirSync(join(root, 'public/icons'), { recursive: true });
writeFileSync(
  join(root, 'public/icons/sprite.svg'),
  `<svg xmlns="http://www.w3.org/2000/svg" style="display:none">\n${out.join('\n')}\n</svg>\n`,
);
console.log(`sprite: ${out.length} icônes`);
