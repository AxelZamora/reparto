import { Component, computed, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { stockCamioneta } from '../core/calc';
import { db } from '../core/db';
import { norm } from '../core/format';
import { live } from '../core/live';
import { Header } from '../ui/header';
import { PIPES } from '../ui/pipes';

@Component({
  imports: [RouterLink, Header, ...PIPES],
  template: `
    <app-header titulo="Camioneta" />
    <div class="pad stack con-barra">
      <div class="card total-deuda">
        <span>Valor del stock (a costo)</span>
        <strong class="grande">{{ valorTotal() | pesos }}</strong>
      </div>

      <input class="buscador" type="search" placeholder="Buscar producto…" [value]="busqueda()" (input)="busqueda.set($any($event.target).value)" />

      @for (f of filas(); track f.id) {
        <div class="card fila-card">
          <div class="grow">
            <div class="tit">{{ f.nombre }}</div>
            <div class="sub">{{ f.valor | pesos }} a costo</div>
          </div>
          <div class="der">
            <div class="num" [class.neg]="f.stock < 0">{{ f.stock | cj: f.porCaja }}</div>
            @if (f.porCaja && f.stock >= f.porCaja) {
              <div class="sub">{{ f.stock }} u</div>
            }
          </div>
        </div>
      } @empty {
        <p class="vacio">No hay productos. Cargalos en Productos.</p>
      }
    </div>

    <div class="barra-accion con-nav dos">
      <a routerLink="/camioneta/ajustar" class="btn">Ajustar stock</a>
      <a routerLink="/camioneta/cargar" class="btn primario">＋ Cargar mercadería</a>
    </div>
  `,
})
export class Camioneta {
  readonly busqueda = signal('');
  private productos = live(() => db.productos.toArray(), []);
  private movs = live(() => db.movimientos.toArray(), []);

  private todas = computed(() => {
    const st = stockCamioneta(this.movs());
    return this.productos()
      // los dados de baja solo se muestran si todavía tienen stock
      .filter((p) => p.activo || (st.get(p.id!) ?? 0) !== 0)
      .map((p) => {
        const stock = st.get(p.id!) ?? 0;
        return { id: p.id!, nombre: p.nombre, porCaja: p.unidadesPorCaja, stock, valor: Math.max(0, stock) * p.costoUnidad };
      })
      .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  });

  readonly filas = computed(() => {
    const q = norm(this.busqueda().trim());
    return q ? this.todas().filter((f) => norm(f.nombre).includes(q)) : this.todas();
  });

  readonly valorTotal = computed(() => this.todas().reduce((s, f) => s + f.valor, 0));
}
