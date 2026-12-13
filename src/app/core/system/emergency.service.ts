import { Injectable, signal } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class EmergencyService {
  readonly open = signal(false);
}
