import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fx } from '../testing/fixtures';
import { PlatformService } from './platform.service';

describe('PlatformService', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('partage annulé : aucune erreur', async () => {
    vi.stubGlobal('navigator', { share: () => Promise.reject(new DOMException('annulé', 'AbortError')) });
    await expect(TestBed.inject(PlatformService).share(fx('A'), 'texte')).resolves.toBeUndefined();
  });
});
