import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { saldos, stockCamioneta, subtotalItem } from '../core/calc';
import { db, ItemEntrega, Modalidad, Producto } from '../core/db';
import { cajasUnidades, norm, parsePesos, pesos } from '../core/format';
import { live } from '../core/live';
import { guardarEntrega } from '../core/ops';
import { ElegirCliente, OpcionCliente } from '../ui/elegir-cliente';
import { Header } from '../ui/header';
import { PIPES } from '../ui/pipes';
import { Stepper } from '../ui/stepper';
import { Ui } from '../ui/ui.service';

interface Linea {
  cajas: number;
  unidades: number;
  modalidad: Modalidad;
}

/** Arma el ítem a guardar, copiando nombre, precios y costo vigentes. */
function armarItem(p: Producto, l: Linea): ItemEntrega {
  const upc = p.unidadesPorCaja ?? 0;
  const cajas = upc ? l.cajas : 0;
  const item: ItemEntrega = {
    productoId: p.id!,
    nombreProducto: p.nombre,
    cantidad: cajas * upc + l.unidades,
    precioUnidad: p.precioUnidad,
    costoUnidad: p.costoUnidad,
    modalidad: l.modalidad,
  };
  if (upc) item.unidadesPorCaja = upc;
  if (cajas > 0 && p.precioCaja != null) {
    item.precioCajaAplicado = p.precioCaja;
    item.cajas = cajas;
  }
  return item;
}

@Component({
  imports: [FormsModule, Header, ElegirCliente, Stepper, ...PIPES],
  template: `
    <app-header [titulo]="titulo()" [atras]="true" [volverPropio]="true" (volverClick)="atras()" />

    @switch (paso()) {
      @case (1) {
        <app-elegir-cliente [opciones]="opcionesClientes()" vacio="No hay clientes. Escribí un nombre para crearlo." (elegido)="elegirCliente($event)" />
      }

      @case (2) {
        <div class="pad stack con-barra">
          <input class="buscador" type="search" placeholder="Buscar producto…" [value]="busqueda()" (input)="busqueda.set($any($event.target).value)" />

          @for (p of productosFiltrados(); track p.id) {
            @let l = linea(p);
            @let cant = cantidad(p, l);
            @let st = stock().get(p.id!) ?? 0;
            <div class="card prod" [class.cargado]="cant > 0">
              <div class="prod-cab">
                <div class="grow">
                  <div class="tit">{{ p.nombre }}</div>
                  <div class="sub">
                    {{ p.precioUnidad | pesos }} c/u
                    @if (p.unidadesPorCaja) {
                      · caja x{{ p.unidadesPorCaja }}
                    }
                  </div>
                  <div class="sub" [class.neg]="st - cant < 0">Camioneta: {{ st | cj: p.unidadesPorCaja }}</div>
                </div>
                <button type="button" class="chip" [class.consig]="l.modalidad === 'consignacion'" (click)="cambiarModalidad(p)">
                  {{ l.modalidad === 'venta' ? 'Venta' : 'Consignación' }} ⇄
                </button>
              </div>
              <div class="prod-steps">
                @if (p.unidadesPorCaja) {
                  <app-stepper etiqueta="Cajas" [valor]="l.cajas" (valorChange)="poner(p, 'cajas', $event)" />
                }
                <app-stepper etiqueta="Unidades" [valor]="l.unidades" (valorChange)="poner(p, 'unidades', $event)" />
              </div>
              @if (cant > 0) {
                <div class="prod-pie">
                  <span>{{ cant }} u en total</span>
                  <strong>{{ subtotal(p, l) | pesos }}</strong>
                </div>
              }
            </div>
          } @empty {
            <p class="vacio">{{ busqueda() ? 'No hay productos que coincidan.' : 'No hay productos activos. Cargalos en Productos.' }}</p>
          }
        </div>

        <div class="barra-accion">
          <div class="barra-info">
            <span>{{ items().length }} producto{{ items().length === 1 ? '' : 's' }}</span>
            <strong>{{ totalVenta() | pesos }}</strong>
          </div>
          <button type="button" class="btn primario" [disabled]="!items().length" (click)="paso.set(3)">Siguiente ›</button>
        </div>
      }

      @case (3) {
        <div class="pad stack con-barra">
          <p class="sub">Cliente: <strong>{{ nombreCliente() }}</strong></p>

          @if (itemsVenta().length) {
            <section class="card">
              <h2 class="card-tit">Venta</h2>
              @for (it of itemsVenta(); track it.productoId) {
                <div class="linea">
                  <span class="grow">{{ it.nombreProducto }} · {{ it.cantidad | cj: it.unidadesPorCaja }}</span>
                  <span>{{ sub(it) | pesos }}</span>
                </div>
              }
              <div class="linea total"><span class="grow">Total venta</span><strong class="grande">{{ totalVenta() | pesos }}</strong></div>
            </section>
          }

          @if (itemsConsig().length) {
            <section class="card">
              <h2 class="card-tit">Queda en consignación <span class="sub">(no suma deuda)</span></h2>
              @for (it of itemsConsig(); track it.productoId) {
                <div class="linea">
                  <span class="grow">{{ it.nombreProducto }} · {{ it.cantidad | cj: it.unidadesPorCaja }}</span>
                  <span>{{ sub(it) | pesos }}</span>
                </div>
              }
              <div class="linea total"><span class="grow">Valor dejado</span><strong>{{ totalConsig() | pesos }}</strong></div>
            </section>
          }

          <section class="card">
            <div class="linea"><span class="grow">Debía antes</span><span>{{ saldoAnterior() | pesos }}</span></div>
            <div class="linea"><span class="grow">+ Esta venta</span><span>{{ totalVenta() | pesos }}</span></div>
            <label class="campo">
              <span>¿Pagó algo?</span>
              <input [(ngModel)]="pagoTexto" inputmode="decimal" placeholder="$ 0" class="input-grande" />
            </label>
            <div class="fila-btns">
              @if (totalVenta() > 0) {
                <button type="button" class="btn chico" (click)="pagoTexto = soloNumero(totalVenta())">Esta venta</button>
              }
              @if (saldoAnterior() + totalVenta() > 0) {
                <button type="button" class="btn chico" (click)="pagoTexto = soloNumero(saldoAnterior() + totalVenta())">Todo lo que debe</button>
              }
            </div>
            <div class="linea total">
              <span class="grow">Queda debiendo</span>
              <strong class="grande" [class.deuda]="saldoFinal() > 0">{{ saldoFinal() | pesos }}</strong>
            </div>
          </section>

          <label class="campo">
            <span>Nota (opcional)</span>
            <input [(ngModel)]="nota" autocomplete="off" />
          </label>
        </div>

        <div class="barra-accion">
          <button type="button" class="btn ok-btn ancho" [disabled]="guardando()" (click)="confirmar()">✓ Confirmar entrega</button>
        </div>
      }
    }
  `,
})
export class NuevaEntrega {
  private ui = inject(Ui);
  private router = inject(Router);

  readonly paso = signal<1 | 2 | 3>(1);
  readonly clienteId = signal<number | null>(null);
  readonly busqueda = signal('');
  readonly lineas = signal<Record<number, Linea>>({});
  readonly guardando = signal(false);
  pagoTexto = '';
  nota = '';

  private clientes = live(() => db.clientes.toArray(), []);
  private entregas = live(() => db.entregas.toArray(), []);
  private controles = live(() => db.controles.toArray(), []);
  private pagos = live(() => db.pagos.toArray(), []);
  private productos = live(() => db.productos.toArray(), []);
  private movs = live(() => db.movimientos.toArray(), []);

  readonly stock = computed(() => stockCamioneta(this.movs()));

  constructor() {
    const q = inject(ActivatedRoute).snapshot.queryParamMap.get('cliente');
    if (q) {
      this.clienteId.set(Number(q));
      this.paso.set(2);
    }
  }

  readonly titulo = computed(() => {
    switch (this.paso()) {
      case 1:
        return 'Nueva entrega · Cliente';
      case 2:
        return this.nombreCliente() || 'Productos';
      default:
        return 'Confirmar entrega';
    }
  });

  readonly nombreCliente = computed(() => this.clientes().find((c) => c.id === this.clienteId())?.nombre ?? '');

  /** Clientes activos, los que recibieron entregas más recientemente primero. */
  readonly opcionesClientes = computed<OpcionCliente[]>(() => {
    const ultima = new Map<number, string>();
    for (const e of this.entregas()) {
      if ((ultima.get(e.clienteId) ?? '') < e.fecha) ultima.set(e.clienteId, e.fecha);
    }
    const s = saldos(this.entregas(), this.controles(), this.pagos());
    return this.clientes()
      .filter((c) => c.activo)
      .sort((a, b) => (ultima.get(b.id!) ?? '').localeCompare(ultima.get(a.id!) ?? '') || a.nombre.localeCompare(b.nombre, 'es'))
      .map((c) => {
        const saldo = s.get(c.id!) ?? 0;
        return { id: c.id!, nombre: c.nombre, detalle: saldo > 0 ? `Debe ${pesos(saldo)}` : undefined };
      });
  });

  readonly productosFiltrados = computed(() => {
    const q = norm(this.busqueda().trim());
    return this.productos()
      .filter((p) => p.activo && (!q || norm(p.nombre).includes(q)))
      .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  });

  linea(p: Producto): Linea {
    return this.lineas()[p.id!] ?? { cajas: 0, unidades: 0, modalidad: p.modalidadDefault };
  }

  cantidad(p: Producto, l: Linea): number {
    return (p.unidadesPorCaja ? l.cajas * p.unidadesPorCaja : 0) + l.unidades;
  }

  subtotal(p: Producto, l: Linea): number {
    return subtotalItem(armarItem(p, l));
  }

  poner(p: Producto, campo: 'cajas' | 'unidades', v: number) {
    this.lineas.update((ls) => ({ ...ls, [p.id!]: { ...this.linea(p), [campo]: v } }));
  }

  cambiarModalidad(p: Producto) {
    const l = this.linea(p);
    this.lineas.update((ls) => ({ ...ls, [p.id!]: { ...l, modalidad: l.modalidad === 'venta' ? 'consignacion' : 'venta' } }));
  }

  readonly items = computed(() => {
    const prods = new Map(this.productos().map((p) => [p.id!, p]));
    return Object.entries(this.lineas())
      .map(([id, l]) => ({ p: prods.get(Number(id)), l }))
      .filter((x): x is { p: Producto; l: Linea } => !!x.p && this.cantidad(x.p, x.l) > 0)
      .map(({ p, l }) => armarItem(p, l))
      .sort((a, b) => a.nombreProducto.localeCompare(b.nombreProducto, 'es'));
  });

  readonly itemsVenta = computed(() => this.items().filter((i) => i.modalidad === 'venta'));
  readonly itemsConsig = computed(() => this.items().filter((i) => i.modalidad === 'consignacion'));
  readonly totalVenta = computed(() => this.itemsVenta().reduce((s, i) => s + subtotalItem(i), 0));
  readonly totalConsig = computed(() => this.itemsConsig().reduce((s, i) => s + subtotalItem(i), 0));
  readonly saldoAnterior = computed(() => saldos(this.entregas(), this.controles(), this.pagos()).get(this.clienteId() ?? -1) ?? 0);
  readonly sub = subtotalItem;

  saldoFinal() {
    return this.saldoAnterior() + this.totalVenta() - (parsePesos(this.pagoTexto) ?? 0);
  }

  soloNumero(c: number) {
    return pesos(c).replace('$ ', '');
  }

  elegirCliente(id: number) {
    this.clienteId.set(id);
    this.paso.set(2);
  }

  async atras() {
    const p = this.paso();
    if (p === 3) return this.paso.set(2);
    if (p === 2 && this.items().length) {
      const ok = await this.ui.confirmar({
        titulo: '¿Salir sin guardar?',
        mensaje: 'Se pierde lo que cargaste en esta entrega.',
        ok: 'Salir',
        cancelar: 'Seguir cargando',
        peligro: true,
      });
      if (!ok) return;
    }
    this.router.navigateByUrl('/');
  }

  async confirmar() {
    const clienteId = this.clienteId();
    const items = this.items();
    if (!clienteId || !items.length) return;

    const pago = this.pagoTexto.trim() ? parsePesos(this.pagoTexto) : null;
    if (this.pagoTexto.trim() && pago == null) return this.ui.error('El pago no es un número válido.');

    // Stock negativo: avisar, pero permitir.
    const st = this.stock();
    const prods = new Map(this.productos().map((p) => [p.id!, p]));
    const faltan = items
      .filter((i) => (st.get(i.productoId) ?? 0) - i.cantidad < 0)
      .map((i) => `• ${i.nombreProducto}: quedaría en ${cajasUnidades((st.get(i.productoId) ?? 0) - i.cantidad, prods.get(i.productoId)?.unidadesPorCaja)}`);
    if (faltan.length) {
      const ok = await this.ui.confirmar({
        titulo: 'No alcanza el stock de la camioneta',
        mensaje: faltan.join('\n') + '\n\nPuede ser un error de carga anterior. ¿Guardar igual?',
        ok: 'Guardar igual',
      });
      if (!ok) return;
    }

    this.guardando.set(true);
    try {
      await guardarEntrega(clienteId, items, pago, this.nota.trim() || undefined);
      this.ui.ok('Entrega guardada');
      this.router.navigate(['/clientes', clienteId], { replaceUrl: true });
    } catch (e) {
      console.error(e);
      this.ui.error('No se pudo guardar la entrega. Probá de nuevo.');
      this.guardando.set(false);
    }
  }
}
