import { Component, computed, inject, input, output, signal } from '@angular/core';
import { norm } from '../core/format';
import { guardarCliente } from '../core/ops';
import { PIPES } from './pipes';
import { Ui } from './ui.service';

export interface OpcionCliente {
  id: number;
  nombre: string;
  detalle?: string;
}

/** Paso "elegir cliente": buscador + lista ya ordenada (recientes primero). */
@Component({
  selector: 'app-elegir-cliente',
  imports: [...PIPES],
  template: `
    <div class="pad stack">
      <input
        class="buscador"
        type="search"
        placeholder="Buscar cliente…"
        [value]="busqueda()"
        (input)="busqueda.set($any($event.target).value)"
      />
      @if (!busqueda() && opciones().length) {
        <p class="sub">{{ tituloLista() }}</p>
      }
      @for (c of filtrados(); track c.id) {
        <button type="button" class="card fila-card" (click)="elegido.emit(c.id)">
          <div class="grow">
            <div class="tit">{{ c.nombre }}</div>
            @if (c.detalle) {
              <div class="sub">{{ c.detalle }}</div>
            }
          </div>
          <span class="flecha">›</span>
        </button>
      } @empty {
        <p class="vacio">{{ vacio() }}</p>
      }
      @if (permitirCrear() && busqueda().trim() && !hayExacto()) {
        <button type="button" class="btn ancho" (click)="crear()">＋ Crear cliente “{{ busqueda().trim() }}”</button>
      }
    </div>
  `,
})
export class ElegirCliente {
  private ui = inject(Ui);
  readonly opciones = input.required<OpcionCliente[]>();
  readonly permitirCrear = input(true);
  readonly tituloLista = input('Recientes primero');
  readonly vacio = input('No hay clientes que coincidan.');
  readonly elegido = output<number>();
  readonly busqueda = signal('');

  readonly filtrados = computed(() => {
    const q = norm(this.busqueda().trim());
    return q ? this.opciones().filter((c) => norm(c.nombre).includes(q)) : this.opciones();
  });

  readonly hayExacto = computed(() => {
    const q = norm(this.busqueda().trim());
    return this.opciones().some((c) => norm(c.nombre) === q);
  });

  async crear() {
    const nombre = this.busqueda().trim();
    if (!nombre) return;
    const id = await guardarCliente({ nombre });
    this.ui.ok(`Cliente “${nombre}” creado`);
    this.elegido.emit(id);
  }
}
