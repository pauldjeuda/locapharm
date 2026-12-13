import { TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { describe, expect, it } from 'vitest';
import { LpToggle } from './lp-toggle';

describe('LpToggle', () => {
  it('affiche son libellé et bascule au clic', async () => {
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection()] });
    const fixture = TestBed.createComponent(LpToggle);
    fixture.componentRef.setInput('label', 'Retour haptique');
    await fixture.whenStable();
    const btn = (fixture.nativeElement as HTMLElement).querySelector('button') as HTMLButtonElement;
    expect(btn.textContent).toContain('Retour haptique');
    expect(btn.getAttribute('aria-checked')).toBe('false');
    btn.click();
    await fixture.whenStable();
    expect(btn.getAttribute('aria-checked')).toBe('true');
    expect(fixture.componentInstance.checked()).toBe(true);
  });
});
