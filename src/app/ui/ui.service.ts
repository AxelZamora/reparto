import { Injectable, signal } from '@angular/core';

export interface DialogoConfirm {
  titulo: string;
  mensaje?: string;
  ok?: string;
  cancelar?: string;
  peligro?: boolean;
  resolver: (v: boolean) => void;
}

@Injectable({ providedIn: 'root' })
export class Ui {
  readonly dialogo = signal<DialogoConfirm | null>(null);
  readonly aviso = signal<{ texto: string; tipo: 'ok' | 'error' } | null>(null);
  private timer?: ReturnType<typeof setTimeout>;

  confirmar(opts: Omit<DialogoConfirm, 'resolver'>): Promise<boolean> {
    return new Promise((resolver) => this.dialogo.set({ ...opts, resolver }));
  }

  responder(v: boolean) {
    const d = this.dialogo();
    this.dialogo.set(null);
    d?.resolver(v);
  }

  ok(texto: string) {
    this.mostrar(texto, 'ok');
  }

  error(texto: string) {
    this.mostrar(texto, 'error');
  }

  private mostrar(texto: string, tipo: 'ok' | 'error') {
    clearTimeout(this.timer);
    this.aviso.set({ texto, tipo });
    this.timer = setTimeout(() => this.aviso.set(null), 3000);
  }
}
