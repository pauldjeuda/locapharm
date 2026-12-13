import { Injectable, signal } from '@angular/core';

export interface ToastMessage {
  id: number;
  text: string;
  actionLabel?: string;
  action?: () => void;
}

@Injectable({ providedIn: 'root' })
export class ToastService {
  readonly current = signal<ToastMessage | null>(null);
  private seq = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;

  show(text: string, opts: { actionLabel?: string; action?: () => void; ms?: number } = {}): void {
    clearTimeout(this.timer);
    const id = ++this.seq;
    this.current.set({
      id,
      text,
      ...(opts.actionLabel ? { actionLabel: opts.actionLabel } : {}),
      ...(opts.action ? { action: opts.action } : {}),
    });
    this.timer = setTimeout(() => this.dismiss(id), opts.ms ?? 5000);
  }

  dismiss(id?: number): void {
    if (id === undefined || this.current()?.id === id) this.current.set(null);
  }
}
