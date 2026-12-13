import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { ThemeService } from '../../core/system/theme.service';
import { LpLogo } from './lp-logo';

function make(inputs: { variant?: 'horizontal' | 'mark'; onDark?: boolean | null; size?: number }) {
  const f = TestBed.createComponent(LpLogo);
  for (const [k, v] of Object.entries(inputs)) f.componentRef.setInput(k, v);
  f.detectChanges();
  const el = f.nativeElement as HTMLElement;
  const imgs = [...el.querySelectorAll('img')];
  return { el, imgs, light: imgs[0]!, dark: imgs[1]! };
}

describe('LpLogo', () => {
  it('thème clair : version claire visible, texte alternatif « Locapharm »', () => {
    TestBed.inject(ThemeService).dark.set(false);
    const { light, dark } = make({});
    expect(light.getAttribute('src')).toContain('logo-horizontal-light.svg');
    expect(dark.getAttribute('src')).toContain('logo-horizontal-dark.svg');
    expect(light.getAttribute('alt')).toBe('Locapharm');
    expect(light.classList.contains('opacity-0')).toBe(false);
    expect(dark.classList.contains('opacity-100')).toBe(false);
  });

  it('thème sombre : version sombre visible', () => {
    TestBed.inject(ThemeService).dark.set(true);
    const { light, dark } = make({});
    expect(light.classList.contains('opacity-0')).toBe(true);
    expect(dark.classList.contains('opacity-100')).toBe(true);
  });

  it('onDark force la version sombre quel que soit le thème', () => {
    TestBed.inject(ThemeService).dark.set(false);
    const { dark } = make({ onDark: true });
    expect(dark.classList.contains('opacity-100')).toBe(true);
  });

  it('symbole seul : carré, hauteur minimale 24 px', () => {
    TestBed.inject(ThemeService).dark.set(false);
    const { el, light } = make({ variant: 'mark', size: 10 });
    expect(light.getAttribute('src')).toContain('mark-on-light.svg');
    expect(el.style.height).toBe('24px');
    expect(el.style.width).toBe('24px');
  });

  it('version avec nom : hauteur minimale 28 px, ratio 792:120', () => {
    TestBed.inject(ThemeService).dark.set(false);
    const { el } = make({ size: 10 });
    expect(el.style.height).toBe('28px');
    expect(el.style.width).toBe('185px');
  });
});
