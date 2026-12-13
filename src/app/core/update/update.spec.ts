import { describe, expect, it } from 'vitest';
import { candidates, parseAsset, pickUpdate, type GhRelease } from './update';

const BASE = 'https://github.com/pauldjeuda/locapharm/releases/download/';
const rel = (tag: string, _legacy: boolean, names: string[], extra: Partial<GhRelease> = {}): GhRelease => ({
  tag_name: tag,
  draft: false,
  prerelease: false,
  html_url: `https://github.com/pauldjeuda/locapharm/releases/tag/${tag}`,
  assets: names.map((n) => ({ name: n, size: 5_000_000, browser_download_url: `${BASE}${tag}/${n}` })),
  ...extra,
});

describe('parseAsset', () => {
  it('lit la version et le numéro de construction', () => {
    expect(parseAsset('locapharm-1.2.3-b45.apk')).toEqual({ versionName: '1.2.3', build: 45 });
  });
  it.each(['locapharm-debug.apk', 'locapharm-1.2-b4.apk', 'locapharm-1.2.3-b0.apk', 'x-1.2.3-b4.apk'])(
    'refuse %s',
    (n) => {
      expect(parseAsset(n)).toBeNull();
    },
  );
});

describe('pickUpdate', () => {
  const installed = { versionName: '1.0.0', build: 10 };
  it('retourne null quand rien de plus récent', () => {
    expect(pickUpdate(installed, [rel('apk-latest', true, ['locapharm-1.0.0-b10.apk'])])).toBeNull();
    expect(pickUpdate(installed, [])).toBeNull();
  });
  it('choisit le plus haut numéro de construction, tous canaux confondus', () => {
    const r = [rel('v1.1.0', false, ['locapharm-1.1.0-b12.apk']), rel('apk-latest', true, ['locapharm-1.1.1-b15.apk'])];
    const c = pickUpdate(installed, r);
    expect(c?.build).toBe(15);
    expect(c?.channel).toBe('test');
  });
  it('respecte le canal suivi', () => {
    const r = [rel('v1.1.0', false, ['locapharm-1.1.0-b12.apk']), rel('apk-latest', true, ['locapharm-1.1.1-b15.apk'])];
    const c = pickUpdate(installed, r, ['stable']);
    expect(c?.tag).toBe('v1.1.0');
    expect(c?.channel).toBe('stable');
  });
  it('compare des nombres, pas du texte (b9 < b10 < b100)', () => {
    const r = [rel('a', true, ['locapharm-1.0.0-b9.apk', 'locapharm-1.0.0-b100.apk'])];
    expect(pickUpdate({ versionName: '1.0.0', build: 10 }, r)?.build).toBe(100);
  });
  it('ignore brouillons, mauvaises URL et noms inconnus', () => {
    const draft = rel('d', true, ['locapharm-9.9.9-b99.apk'], { draft: true });
    const foreign = rel('f', false, ['locapharm-9.9.9-b98.apk']);
    foreign.assets[0]!.browser_download_url = 'https://evil.example/locapharm-9.9.9-b98.apk';
    const junk = rel('j', false, ['notes.txt', 'locapharm-debug.apk']);
    expect(candidates([draft, foreign, junk])).toEqual([]);
  });
  it('lit l’empreinte sha256 quand elle est fournie', () => {
    const r = rel('apk-latest', true, ['locapharm-1.0.1-b11.apk']);
    r.assets[0]!.digest = `sha256:${'ab'.repeat(32)}`;
    expect(pickUpdate(installed, [r])?.sha256).toBe('ab'.repeat(32));
    r.assets[0]!.digest = 'md5:xyz';
    expect(pickUpdate(installed, [r])?.sha256).toBeNull();
  });
});
