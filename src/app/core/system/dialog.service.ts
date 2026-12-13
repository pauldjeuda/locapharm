import { Injectable, signal } from '@angular/core';

export interface DialogRequest {
  title: string;
  text?: string;
  confirmLabel: string;
  cancelLabel: string;
  danger?: boolean;
  resolve: (ok: boolean) => void;
}

/** Confirmation modale (jamais les boîtes natives du navigateur). */
@Injectable({ providedIn: 'root' })
export class DialogService {
  readonly request = signal<DialogRequest | null>(null);

  confirm(o: Omit<DialogRequest, 'resolve'>): Promise<boolean> {
    return new Promise((resolve) => this.request.set({ ...o, resolve }));
  }

  answer(ok: boolean): void {
    const r = this.request();
    this.request.set(null);
    r?.resolve(ok);
  }
}
