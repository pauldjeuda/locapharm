import { describe, expect, it, vi } from 'vitest';
import { LayerService } from './layer.service';

describe('LayerService', () => {
  it('ferme d’abord la couche la plus haute', () => {
    const l = new LayerService();
    const a = vi.fn();
    const b = vi.fn();
    l.register(a);
    l.register(b);
    expect(l.closeTop()).toBe(true);
    expect(b).toHaveBeenCalledOnce();
    expect(a).not.toHaveBeenCalled();
  });
  it('retourne faux sans couche', () => expect(new LayerService().closeTop()).toBe(false));
  it('se désinscrit', () => {
    const l = new LayerService();
    const off = l.register(vi.fn());
    off();
    expect(l.depth).toBe(0);
    expect(l.closeTop()).toBe(false);
  });
});
