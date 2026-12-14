import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { saldos, stockEnClientes } from '../core/calc';
import { db } from '../core/db';
import { norm } from '../core/format';
import { live } from '../core/live';
import { guardarCliente } from '../core/ops';
import { Header } from '../ui/header';
import { PIPES } from '../ui/pipes';
import { Ui } from '../ui/ui.service';

@Component({
  imports: [RouterLink, FormsModule, Header, ...PIPES],
  template: `
    <app-header titulo="Clientes" />
    <div class="pad stack">
      <div class="card total-deuda">
        <span>Te deben en total</span>
        <strong class="grande">{{ deudaTotal() | pesos }}</strong>
      </div>

      <input class="buscador" type="search" placeholder="Buscar cliente…" [value]="busqueda()" (input)="busqueda.set($any($event.target).value)" />
      <div class="segmentado">
        <button type="button" [class.on]="orden() === 'deuda'" (click)="orden.set('deuda')">Por deuda</button>
        <button type="button" [class.on]="orden() === 'nombre'" (click)="orden.set('nombre')">Por nombre</button>
      </div>

      @for (c of lista(); track c.id) {
        <a class="card fila-card" [routerLink]="['/clientes', c.id]" [class.inactivo]="!c.activo">
          <div class="grow">
            <div class="tit">{{ c.nombre }}</div>
            @if (c.consig) {
              <div class="sub"><span class="chip mini consig">{{ c.consig }} u en consignación</span></div>
            }
            @if (!c.activo) {
              <div class="sub">Dado de baja</div>
            }
          </div>
          <div class="der">
            <div class="num" [class.deuda]="c.saldo > 0" [class.ok]="c.saldo < 0">{{ c.saldo | pesos }}</div>
            <div class="sub">{{ c.saldo < 0 ? 'a favor' : 'debe' }}</div>
          </div>
        </a>
      } @empty {
        <p class="vacio">{{ busqueda() ? 'No hay clientes que coincidan.' : 'Todavía no cargaste clientes.' }}</p>
      }
    </div>

    <div class="barra-accion con-nav">
      <button type="button" class="btn primario ancho" (click)="nuevo.set(true)">＋ Nuevo cliente</button>
    </div>

    @if (nuevo()) {
      <div class="modal-fondo" (click)="nuevo.set(false)">
        <form class="modal" (click)="$event.stopPropagation()" (ngSubmit)="crear()">
          <h2>Nuevo cliente</h2>
          <label class="campo">
            <span>Nombre</span>
            <input name="nombre" [(ngModel)]="nombreNuevo" autocomplete="off" autofocus />
          </label>
          <div class="fila-btns">
            <button type="button" class="btn" (click)="nuevo.set(false)">Cancelar</button>
            <button type="submit" class="btn primario">Crear</button>
          </div>
        </form>
      </div>
    }
  `,
})
export class Clientes {
  private ui = inject(Ui);
  private router = inject(Router);
  readonly busqueda = signal('');
  readonly orden = signal<'deuda' | 'nombre'>('deuda');
  readonly nuevo = signal(false);
  nombreNuevo = '';

  private clientes = live(() => db.clientes.toArray(), []);
  private entregas = live(() => db.entregas.toArray(), []);
  private controles = live(() => db.controles.toArray(), []);
  private pagos = live(() => db.pagos.toArray(), []);
  private movs = live(() => db.movimientos.where('clienteId').above(0).toArray(), []);

  private saldos = computed(() => saldos(this.entregas(), this.controles(), this.pagos()));
  private consig = computed(() => stockEnClientes(this.movs()));

  readonly deudaTotal = computed(() => [...this.saldos().values()].filter((s) => s > 0).reduce((a, b) => a + b, 0));

  readonly lista = computed(() => {
    const q = norm(this.busqueda().trim());
    const s = this.saldos();
    const cons = this.consig();
    const r = this.clientes()
      .filter((c) => !q || norm(c.nombre).includes(q))
      // los dados de baja solo aparecen si deben algo o si se los busca
      .filter((c) => c.activo || q || (s.get(c.id!) ?? 0) !== 0)
      .map((c) => ({
        ...c,
        saldo: s.get(c.id!) ?? 0,
        consig: [...(cons.get(c.id!)?.values() ?? [])].reduce((a, b) => a + b, 0),
      }));
    if (this.orden() === 'deuda') r.sort((a, b) => b.saldo - a.saldo || a.nombre.localeCompare(b.nombre, 'es'));
    else r.sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
    return r;
  });

  async crear() {
    const nombre = this.nombreNuevo.trim();
    if (!nombre) return this.ui.error('Escribí el nombre del cliente.');
    const existe = this.clientes().find((c) => norm(c.nombre) === norm(nombre));
    if (existe) {
      const ok = await this.ui.confirmar({
        titulo: 'Ya hay un cliente con ese nombre',
        mensaje: `¿Crear otro “${nombre}” igual?`,
        ok: 'Crear igual',
      });
      if (!ok) return;
    }
    const id = await guardarCliente({ nombre });
    this.nombreNuevo = '';
    this.nuevo.set(false);
    this.router.navigate(['/clientes', id]);
  }
}
