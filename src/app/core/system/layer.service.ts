import { Injectable, signal } from '@angular/core';

/** Pile de couches ouvertes (feuilles, dialogues). Le bouton retour ferme d'abord la plus haute. */
@Injectable({ providedIn: 'root' })
export class LayerService {
  private readonly stack: { id: number; close: () => void }[] = [];
  private seq = 0;
  /** Nombre de couches ouvertes, réactif : la barre d'onglets se range quand une couche est ouverte. */
  readonly openCount = signal(0);

  register(close: () => void): () => void {
    const id = ++this.seq;
    this.stack.push({ id, close });
    this.openCount.set(this.stack.length);
    return () => {
      const i = this.stack.findIndex((l) => l.id === id);
      if (i >= 0) this.stack.splice(i, 1);
      this.openCount.set(this.stack.length);
    };
  }

  /** Retourne vrai si une couche a été fermée. */
  closeTop(): boolean {
    const top = this.stack[this.stack.length - 1];
    if (!top) return false;
    top.close();
    return true;
  }

  get depth(): number {
    return this.stack.length;
  }
}
