import { Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { stockCamioneta } from '../core/calc';
import { db, Producto } from '../core/db';
import { cajasUnidades, norm } from '../core/format';
import { live } from '../core/live';
import { guardarCarga } from '../core/ops';
import { Header } from '../ui/header';
import { PIPES } from '../ui/pipes';
import { Stepper } from '../ui/stepper';
import { Ui } from '../ui/ui.service';

interface Cant {
  cajas: number;
  unidades: number;
}

@Component({
  imports: [Header, Stepper, ...PIPES],
  template: `
    <app-header titulo="Cargar mercadería" [atras]="true" />
    <div class="pad stack con-barra">
      <input class="buscador" type="search" placeholder="Buscar producto…" [value]="busqueda()" (input)="busqueda.set($any($event.target).value)" />

      @for (p of lista(); track p.id) {
        @let c = cant(p);
        @let total = unidades(p, c);
        <div class="card prod" [class.cargado]="total > 0">
          <div class="prod-cab">
            <div class="grow">
              <div class="tit">{{ p.nombre }}</div>
              <div class="sub">
                Hay: {{ stock().get(p.id!) ?? 0 | cj: p.unidadesPorCaja }}
                @if (p.stockObjetivo) {
                  · objetivo {{ p.stockObjetivo | cj: p.unidadesPorCaja }}
                }
              </div>
            </div>
          </div>
          <div class="prod-steps">
            @if (p.unidadesPorCaja) {
              <app-stepper etiqueta="Cajas" [valor]="c.cajas" (valorChange)="poner(p, 'cajas', $event)" />
            }
            <app-stepper etiqueta="Unidades" [valor]="c.unidades" (valorChange)="poner(p, 'unidades', $event)" />
          </div>
          @if (total > 0) {
            <div class="prod-pie">
              <span>Suma {{ total }} u</span>
              <strong>Queda en {{ (stock().get(p.id!) ?? 0) + total | cj: p.unidadesPorCaja }}</strong>
            </div>
          }
        </div>
      } @empty {
        <p class="vacio">No hay productos activos.</p>
      }
    </div>

    <div class="barra-accion">
      <div class="barra-info">
        <span>{{ resumen().length }} producto{{ resumen().length === 1 ? '' : 's' }}</span>
      </div>
      <button type="button" class="btn ok-btn" [disabled]="!resumen().length || guardando()" (click)="confirmar()">✓ Guardar carga</button>
    </div>
  `,
})
export class Carga {
  private ui = inject(Ui);
  private router = inject(Router);
  readonly busqueda = signal('');
  readonly cants = signal<Record<number, Cant>>({});
  readonly guardando = signal(false);
  private todos = live(() => db.productos.toArray(), []);
  private movs = live(() => db.movimientos.toArray(), []);
  readonly stock = computed(() => stockCamioneta(this.movs()));

  readonly lista = computed(() => {
    const q = norm(this.busqueda().trim());
    return this.todos()
      .filter((p) => p.activo && (!q || norm(p.nombre).includes(q)))
      .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  });

  cant(p: Producto): Cant {
    return this.cants()[p.id!] ?? { cajas: 0, unidades: 0 };
  }

  unidades(p: Producto, c: Cant) {
    return (p.unidadesPorCaja ? c.cajas * p.unidadesPorCaja : 0) + c.unidades;
  }

  poner(p: Producto, campo: keyof Cant, v: number) {
    this.cants.update((cs) => ({ ...cs, [p.id!]: { ...this.cant(p), [campo]: v } }));
  }

  readonly resumen = computed(() => {
    const prods = new Map(this.todos().map((p) => [p.id!, p]));
    return Object.entries(this.cants())
      .map(([id, c]) => {
        const p = prods.get(Number(id))!;
        return { p, cantidad: this.unidades(p, c) };
      })
      .filter((x) => x.p && x.cantidad > 0);
  });

  async confirmar() {
    const r = this.resumen();
    const ok = await this.ui.confirmar({
      titulo: '¿Guardar la carga?',
      mensaje: r.map((x) => `• ${x.p.nombre}: + ${cajasUnidades(x.cantidad, x.p.unidadesPorCaja)}`).join('\n'),
      ok: 'Guardar',
    });
    if (!ok) return;
    this.guardando.set(true);
    await guardarCarga(r.map((x) => ({ productoId: x.p.id!, cantidad: x.cantidad })));
    this.ui.ok('Carga guardada');
    this.router.navigateByUrl('/camioneta', { replaceUrl: true });
  }
}
