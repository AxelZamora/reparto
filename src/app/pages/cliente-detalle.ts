import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { saldos, stockEnClientes, subtotalItem, totalConsignacionEntrega, totalControl, totalVentaEntrega } from '../core/calc';
import { ControlConsignacion, db, Entrega, Pago } from '../core/db';
import { parsePesos, pesos } from '../core/format';
import { live } from '../core/live';
import { guardarCliente, registrarPago } from '../core/ops';
import { Header } from '../ui/header';
import { PIPES } from '../ui/pipes';
import { Ui } from '../ui/ui.service';

type Evento =
  | { clave: string; fecha: string; tipo: 'entrega'; e: Entrega; venta: number; consig: number }
  | { clave: string; fecha: string; tipo: 'control'; c: ControlConsignacion; total: number }
  | { clave: string; fecha: string; tipo: 'pago'; p: Pago };

@Component({
  imports: [RouterLink, FormsModule, Header, ...PIPES],
  template: `
    <app-header [titulo]="cliente()?.nombre ?? 'Cliente'" [atras]="true">
      <button type="button" class="top-accion" (click)="abrirEditar()">Editar</button>
    </app-header>

    @if (cliente(); as c) {
      <div class="pad stack">
        @if (!c.activo) {
          <p class="banda-aviso">Este cliente está dado de baja.</p>
        }
        <div class="card saldo-card">
          <span>{{ saldo() < 0 ? 'Saldo a favor del cliente' : 'Debe' }}</span>
          <strong class="enorme" [class.deuda]="saldo() > 0" [class.ok]="saldo() <= 0">{{ (saldo() < 0 ? -saldo() : saldo()) | pesos }}</strong>
        </div>

        <div class="tres-btns">
          <button type="button" class="btn primario" (click)="pagoAbierto.set(true)">Cargar pago</button>
          <a class="btn" routerLink="/entrega" [queryParams]="{ cliente: c.id }">Nueva entrega</a>
          <a class="btn" routerLink="/control" [queryParams]="{ cliente: c.id }" [class.apagado]="!consignacion().length">Control</a>
        </div>

        @if (consignacion().length) {
          <section class="card">
            <h2 class="card-tit">Tiene en consignación</h2>
            @for (l of consignacion(); track l.productoId) {
              <div class="linea">
                <span class="grow">{{ l.nombre }}</span>
                <strong>{{ l.cantidad | cj: l.porCaja }}</strong>
              </div>
            }
          </section>
        }

        <h2 class="seccion">Historial</h2>
        @for (ev of historial(); track ev.clave) {
          <button type="button" class="card hist" (click)="alternar(ev.clave)">
            <div class="hist-cab">
              <span class="hist-tipo" [class]="'t-' + ev.tipo">
                @switch (ev.tipo) {
                  @case ('entrega') { Entrega }
                  @case ('control') { Control }
                  @case ('pago') { Pago }
                }
              </span>
              <span class="sub grow">{{ ev.fecha | fecha: true }}</span>
              @switch (ev.tipo) {
                @case ('entrega') {
                  <strong>{{ ev.venta | pesos }}</strong>
                }
                @case ('control') {
                  <strong>{{ ev.total | pesos }}</strong>
                }
                @case ('pago') {
                  <strong class="ok">− {{ ev.p.monto | pesos }}</strong>
                }
              }
            </div>
            @if (abiertos().has(ev.clave)) {
              <div class="hist-det">
                @switch (ev.tipo) {
                  @case ('entrega') {
                    @for (it of ev.e.items; track $index) {
                      <div class="linea">
                        <span class="grow">
                          {{ it.nombreProducto }} · {{ it.cantidad | cj: it.unidadesPorCaja }}
                          @if (it.modalidad === 'consignacion') {
                            <span class="chip mini consig">consig.</span>
                          }
                        </span>
                        <span>{{ sub(it) | pesos }}</span>
                      </div>
                    }
                    @if (ev.consig) {
                      <div class="sub">Dejado en consignación: {{ ev.consig | pesos }} (no suma deuda)</div>
                    }
                    @if (ev.e.nota) {
                      <div class="sub">Nota: {{ ev.e.nota }}</div>
                    }
                  }
                  @case ('control') {
                    @for (l of ev.c.lineas; track $index) {
                      <div class="linea">
                        <span class="grow">{{ l.nombreProducto }} · vendió {{ l.vendido }} · devolvió {{ l.devuelto }}</span>
                        <span>{{ l.vendido * l.precioUnidad | pesos }}</span>
                      </div>
                    }
                  }
                  @case ('pago') {
                    <div class="sub">{{ ev.p.nota || 'Sin nota' }}</div>
                  }
                }
              </div>
            }
          </button>
        } @empty {
          <p class="vacio">Sin movimientos todavía.</p>
        }
      </div>
    }

    @if (pagoAbierto()) {
      <div class="modal-fondo" (click)="pagoAbierto.set(false)">
        <form class="modal" (click)="$event.stopPropagation()" (ngSubmit)="guardarPago()">
          <h2>Cargar pago</h2>
          <p class="sub">Saldo actual: {{ saldo() | pesos }}</p>
          <label class="campo">
            <span>¿Cuánto pagó?</span>
            <input name="monto" [(ngModel)]="montoPago" inputmode="decimal" placeholder="$ 0" class="input-grande" autofocus />
          </label>
          @if (saldo() > 0) {
            <button type="button" class="btn chico" (click)="montoPago = pesosTexto(saldo())">Pagó todo ({{ saldo() | pesos }})</button>
          }
          <label class="campo">
            <span>Nota (opcional)</span>
            <input name="nota" [(ngModel)]="notaPago" autocomplete="off" />
          </label>
          <div class="fila-btns">
            <button type="button" class="btn" (click)="pagoAbierto.set(false)">Cancelar</button>
            <button type="submit" class="btn primario">Guardar pago</button>
          </div>
        </form>
      </div>
    }

    @if (editando()) {
      <div class="modal-fondo" (click)="editando.set(false)">
        <form class="modal" (click)="$event.stopPropagation()" (ngSubmit)="guardarNombre()">
          <h2>Editar cliente</h2>
          <label class="campo">
            <span>Nombre</span>
            <input name="nombre" [(ngModel)]="nombreEdit" autocomplete="off" />
          </label>
          <button type="button" class="btn" [class.peligro-borde]="cliente()?.activo" (click)="cambiarActivo()">
            {{ cliente()?.activo ? 'Dar de baja' : 'Reactivar cliente' }}
          </button>
          <div class="fila-btns">
            <button type="button" class="btn" (click)="editando.set(false)">Cancelar</button>
            <button type="submit" class="btn primario">Guardar</button>
          </div>
        </form>
      </div>
    }
  `,
})
export class ClienteDetalle {
  private ui = inject(Ui);
  readonly id = Number(inject(ActivatedRoute).snapshot.paramMap.get('id'));

  readonly cliente = live(() => db.clientes.get(this.id), undefined);
  private entregas = live(() => db.entregas.where('clienteId').equals(this.id).toArray(), []);
  private controles = live(() => db.controles.where('clienteId').equals(this.id).toArray(), []);
  private pagos = live(() => db.pagos.where('clienteId').equals(this.id).toArray(), []);
  private movs = live(() => db.movimientos.where('clienteId').equals(this.id).toArray(), []);
  private productos = live(() => db.productos.toArray(), []);

  readonly saldo = computed(() => saldos(this.entregas(), this.controles(), this.pagos()).get(this.id) ?? 0);

  readonly consignacion = computed(() => {
    const porProd = stockEnClientes(this.movs()).get(this.id) ?? new Map<number, number>();
    const prods = new Map(this.productos().map((p) => [p.id!, p]));
    return [...porProd]
      .map(([productoId, cantidad]) => ({
        productoId,
        cantidad,
        nombre: prods.get(productoId)?.nombre ?? '¿?',
        porCaja: prods.get(productoId)?.unidadesPorCaja,
      }))
      .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  });

  readonly historial = computed<Evento[]>(() =>
    [
      ...this.entregas().map<Evento>((e) => ({
        clave: 'e' + e.id,
        fecha: e.fecha,
        tipo: 'entrega',
        e,
        venta: totalVentaEntrega(e),
        consig: totalConsignacionEntrega(e),
      })),
      ...this.controles().map<Evento>((c) => ({ clave: 'c' + c.id, fecha: c.fecha, tipo: 'control', c, total: totalControl(c) })),
      ...this.pagos().map<Evento>((p) => ({ clave: 'p' + p.id, fecha: p.fecha, tipo: 'pago', p })),
    ].sort((a, b) => b.fecha.localeCompare(a.fecha)),
  );

  readonly abiertos = signal(new Set<string>());
  readonly pagoAbierto = signal(false);
  readonly editando = signal(false);
  montoPago = '';
  notaPago = '';
  nombreEdit = '';

  readonly sub = subtotalItem;
  pesosTexto(c: number) {
    return pesos(c).replace('$ ', '');
  }

  alternar(k: string) {
    const s = new Set(this.abiertos());
    if (s.has(k)) s.delete(k);
    else s.add(k);
    this.abiertos.set(s);
  }

  async guardarPago() {
    const monto = parsePesos(this.montoPago);
    if (!monto) return this.ui.error('Escribí cuánto pagó.');
    await registrarPago(this.id, monto, this.notaPago.trim() || undefined);
    this.montoPago = '';
    this.notaPago = '';
    this.pagoAbierto.set(false);
    this.ui.ok(`Pago de ${pesos(monto)} guardado`);
  }

  abrirEditar() {
    this.nombreEdit = this.cliente()?.nombre ?? '';
    this.editando.set(true);
  }

  async guardarNombre() {
    const nombre = this.nombreEdit.trim();
    if (!nombre) return this.ui.error('El nombre no puede quedar vacío.');
    await guardarCliente({ id: this.id, nombre, activo: this.cliente()?.activo });
    this.editando.set(false);
  }

  async cambiarActivo() {
    const c = this.cliente();
    if (!c) return;
    if (c.activo) {
      const ok = await this.ui.confirmar({
        titulo: `¿Dar de baja a ${c.nombre}?`,
        mensaje: 'No se borra nada: el historial y la deuda quedan guardados. Lo podés reactivar cuando quieras.',
        ok: 'Dar de baja',
        peligro: true,
      });
      if (!ok) return;
    }
    await db.clientes.update(this.id, { activo: !c.activo });
    this.editando.set(false);
  }
}
