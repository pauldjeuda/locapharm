const SELECTOR = 'button, a[href], [role="button"], [role="tab"], [role="switch"], [role="radio"], [role="option"]';

/** Vrai si le toucher porte sur un élément interactif actif (bouton, onglet, interrupteur, choix…). */
export function isHapticTarget(target: EventTarget | null): boolean {
  const el = target instanceof Element ? target.closest(SELECTOR) : null;
  return !!el && !el.matches(':disabled, [aria-disabled="true"]');
}
