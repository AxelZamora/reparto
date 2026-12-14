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
    <app-header titulo="Productos" />
    <div class="pad stack">
      <input class="buscador" type="search" placeholder="Buscar producto…" [value]="busqueda()" (input)="busqueda.set($any($event.target).value)" />
      <div class="segmentado">
        <button type="button" [class.on]="verActivos()" (click)="verActivos.set(true)">Activos</button>
        <button type="button" [class.on]="!verActivos()" (click)="verActivos.set(false)">Dados de baja</button>
      </div>

      @for (p of lista(); track p.id) {
        <a class="card fila-card" [routerLink]="['/productos', p.id]">
          <div class="grow">
            <div class="tit">{{ p.nombre }}</div>
            <div class="sub">
              {{ p.precioUnidad | pesos }} c/u
              @if (p.unidadesPorCaja) {
                · caja x{{ p.unidadesPorCaja }}
              }
              @if (p.modalidadDefault === 'consignacion') {
                · <span class="chip mini consig">consignación</span>
              }
            </div>
          </div>
          <div class="der">
            <div class="num" [class.neg]="(stock().get(p.id!) ?? 0) < 0">{{ stock().get(p.id!) ?? 0 | cj: p.unidadesPorCaja }}</div>
            <div class="sub">en camioneta</div>
          </div>
        </a>
      } @empty {
        <p class="vacio">
          @if (busqueda()) {
            No hay productos que coincidan.
          } @else if (verActivos()) {
            Todavía no cargaste productos. Tocá “Nuevo producto”.
          } @else {
            No hay productos dados de baja.
          }
        </p>
      }
    </div>

    <div class="barra-accion con-nav">
      <a routerLink="/productos/nuevo" class="btn primario ancho">＋ Nuevo producto</a>
    </div>
  `,
})
export class Productos {
  readonly busqueda = signal('');
  readonly verActivos = signal(true);
  private productos = live(() => db.productos.toArray(), []);
  readonly stock = computed(() => stockCamioneta(this.movs()));
  private movs = live(() => db.movimientos.toArray(), []);

  readonly lista = computed(() => {
    const q = norm(this.busqueda().trim());
    return this.productos()
      .filter((p) => p.activo === this.verActivos())
      .filter((p) => !q || norm(p.nombre).includes(q))
      .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  });
}
