import { describe, expect, it } from 'vitest';
import { LogService } from './log.service';

describe('LogService', () => {
  it('garde au plus 500 lignes', () => {
    const l = new LogService();
    for (let i = 0; i < 620; i++) l.info(`ligne ${i}`);
    expect(l.all()).toHaveLength(500);
    expect(l.all()[499]).toContain('ligne 619');
    expect(l.all()[0]).toContain('ligne 120');
  });
  it('masque les coordonnées', () => {
    const l = new LogService();
    l.info('pos 4.05112233 9.76789012 ok');
    expect(l.text()).not.toMatch(/4\.0511/);
    expect(l.text()).toContain('pos # # ok');
  });
  it('se vide', () => {
    const l = new LogService();
    l.error('x');
    l.clear();
    expect(l.text()).toBe('');
  });
});
