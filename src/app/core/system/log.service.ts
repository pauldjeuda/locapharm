import { Injectable } from '@angular/core';

const MAX = 500;

/** Journal local de 500 lignes, sans position, copiable depuis l'écran Diagnostic. Aucune télémétrie. */
@Injectable({ providedIn: 'root' })
export class LogService {
  private lines: string[] = [];

  info(msg: string): void {
    this.push('I', msg);
  }
  warn(msg: string): void {
    this.push('W', msg);
  }
  error(msg: string): void {
    this.push('E', msg);
  }

  private push(level: string, msg: string): void {
    // Protection : aucune coordonnée ne doit entrer dans le journal.
    const clean = msg.replace(/-?\d{1,3}\.\d{4,}/g, '#');
    this.lines.push(`${new Date().toISOString()} ${level} ${clean}`);
    if (this.lines.length > MAX) this.lines = this.lines.slice(-MAX);
  }

  all(): readonly string[] {
    return this.lines;
  }
  text(): string {
    return this.lines.join('\n');
  }
  clear(): void {
    this.lines = [];
  }
}
