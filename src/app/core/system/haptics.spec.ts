import { describe, expect, it } from 'vitest';
import { isHapticTarget } from './haptics';

const html = (s: string): Element => {
  const d = document.createElement('div');
  d.innerHTML = s;
  return d.firstElementChild as Element;
};

describe('retour haptique', () => {
  it('bouton, onglet, interrupteur et enfant d’un bouton', () => {
    expect(isHapticTarget(html('<button>ok</button>'))).toBe(true);
    expect(isHapticTarget(html('<div role="tab">t</div>'))).toBe(true);
    expect(isHapticTarget(html('<div role="switch"></div>'))).toBe(true);
    expect(isHapticTarget(html('<button><span id="x">i</span></button>').querySelector('#x'))).toBe(true);
  });
  it('texte simple, bouton désactivé, cible nulle : rien', () => {
    expect(isHapticTarget(html('<p>texte</p>'))).toBe(false);
    expect(isHapticTarget(html('<button disabled>x</button>'))).toBe(false);
    expect(isHapticTarget(null)).toBe(false);
  });
});
