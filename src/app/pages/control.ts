import { Component, computed, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { saldos, stockEnClientes } from '../core/calc';
import { db, LineaControl } from '../core/db';
import { parsePesos, pesos } from '../core/format';
import { live } from '../core/live';
import { guardarControl, precioConsignado } from '../core/ops';
import { ElegirCliente, OpcionCliente } from '../ui/elegir-cliente';
import { Header } from '../ui/header';
import { PIPES } from '../ui/pipes';
import { Stepper } from '../ui/stepper';
import { Ui } from '../ui/ui.service';

interface Conteo {
  queda: number;
  devuelto: number;
}

interface Precio {
  precioUnidad: number;
  costoUnidad: number;
  nombreProducto: string;
}

@Component({
  imports: [FormsModule, Header, ElegirCliente, Stepper, ...PIPES],
  template: `
    <app-header [titulo]="clienteId() ? 'Control · ' + nombreCliente() : 'Control de consignación'" [atras]="true" [volverPropio]="true" (volverClick)="atras()" />

    @if (!clienteId()) {
      <app-elegir-cliente
        [opciones]="opcionesClientes()"
        [permitirCrear]="false"
        tituloLista="Clientes con mercadería en consignación"
        vacio="Ningún cliente tiene mercadería en consignación."
        (elegido)="clienteId.set($event)"
      />
    } @else {
      <div class="pad stack con-barra">
        <p class="ayuda">
          Para cada producto, cargá cuánto <strong>se queda en el local</strong> y cuánto <strong>te llevás</strong>. Lo que falta es lo que vendió.
        </p>

        @for (l of lineas(); track l.productoId) {
          @let c = conteo(l.productoId, l.enCliente);
          @let vendido = l.enCliente - c.queda - c.devuelto;
          <div class="card prod" [class.cargado]="vendido > 0 || c.devuelto > 0">
            <div class="prod-cab">
              <div class="grow">
                <div class="tit">{{ l.nombre }}</div>
                <div class="sub">Tenía: <strong>{{ l.enCliente }} u</strong> · a {{ l.precio | pesos }} c/u</div>
              </div>
            </div>
            <div class="prod-steps">
              <app-stepper etiqueta="Se queda en el local" [valor]="c.queda" [max]="l.enCliente - c.devuelto" (valorChange)="poner(l.productoId, l.enCliente, 'queda', $event)" />
              <app-stepper etiqueta="Me llevo" [valor]="c.devuelto" [max]="l.enCliente - c.queda" (valorChange)="poner(l.productoId, l.enCliente, 'devuelto', $event)" />
            </div>
            <div class="prod-pie">
              <span>Vendió <strong>{{ vendido }} u</strong></span>
              <strong>{{ vendido * l.precio | pesos }}</strong>
            </div>
          </div>
        } @empty {
          <p class="vacio">Este cliente no tiene mercadería en consignación.</p>
        }

        @if (lineas().length) {
          <section class="card">
            <div class="linea"><span class="grow">Debía antes</span><span>{{ saldoAnterior() | pesos }}</span></div>
            <div class="linea"><span class="grow">+ Vendido en consignación</span><span>{{ totalVendido() | pesos }}</span></div>
            <label class="campo">
              <span>¿Pagó algo?</span>
              <input [(ngModel)]="pagoTexto" inputmode="decimal" placeholder="$ 0" class="input-grande" />
            </label>
            @if (saldoAnterior() + totalVendido() > 0) {
              <button type="button" class="btn chico" (click)="pagoTexto = soloNumero(saldoAnterior() + totalVendido())">Todo lo que debe</button>
            }
            <div class="linea total">
              <span class="grow">Queda debiendo</span>
              <strong class="grande" [class.deuda]="saldoFinal() > 0">{{ saldoFinal() | pesos }}</strong>
            </div>
          </section>
        }
      </div>

      @if (lineas().length) {
        <div class="barra-accion">
          <div class="barra-info">
            <span>Vendido</span>
            <strong>{{ totalVendido() | pesos }}</strong>
          </div>
          <button type="button" class="btn ok-btn" [disabled]="guardando()" (click)="confirmar()">✓ Confirmar</button>
        </div>
      }
    }
  `,
})
export class Control {
  private ui = inject(Ui);
  private router = inject(Router);

  readonly clienteId = signal<number | null>(null);
  readonly conteos = signal<Record<number, Conteo>>({});
  readonly precios = signal<Map<number, Precio>>(new Map());
  readonly guardando = signal(false);
  pagoTexto = '';

  private clientes = live(() => db.clientes.toArray(), []);
  private productos = live(() => db.productos.toArray(), []);
  private movs = live(() => db.movimientos.where('clienteId').above(0).toArray(), []);
  private entregas = live(() => db.entregas.toArray(), []);
  private controles = live(() => db.controles.toArray(), []);
  private pagos = live(() => db.pagos.toArray(), []);

  private enClientes = computed(() => stockEnClientes(this.movs()));

  constructor() {
    const q = inject(ActivatedRoute).snapshot.queryParamMap.get('cliente');
    if (q) this.clienteId.set(Number(q));

    // Al elegir cliente, buscar el precio al que se dejó cada producto.
    effect(async () => {
      const id = this.clienteId();
      const porProd = this.enClientes().get(id ?? -1);
      if (!id || !porProd) return;
      const prods = new Map(this.productos().map((p) => [p.id!, p]));
      const r = new Map<number, Precio>();
      for (const productoId of porProd.keys()) {
        const pr = await precioConsignado(id, productoId);
        const p = prods.get(productoId);
        // Si no se encuentra la entrega original, usar el precio actual del producto.
        r.set(productoId, pr ?? { precioUnidad: p?.precioUnidad ?? 0, costoUnidad: p?.costoUnidad ?? 0, nombreProducto: p?.nombre ?? '¿?' });
      }
      this.precios.set(r);
    });
  }

  readonly nombreCliente = computed(() => this.clientes().find((c) => c.id === this.clienteId())?.nombre ?? '');

  readonly opcionesClientes = computed<OpcionCliente[]>(() => {
    const ec = this.enClientes();
    return this.clientes()
      .filter((c) => ec.has(c.id!))
      .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
      .map((c) => {
        const u = [...ec.get(c.id!)!.values()].reduce((a, b) => a + b, 0);
        return { id: c.id!, nombre: c.nombre, detalle: `${u} u en consignación` };
      });
  });

  readonly lineas = computed(() => {
    const porProd = this.enClientes().get(this.clienteId() ?? -1);
    if (!porProd) return [];
    const prods = new Map(this.productos().map((p) => [p.id!, p]));
    const precios = this.precios();
    return [...porProd]
      .filter(([, n]) => n > 0)
      .map(([productoId, enCliente]) => {
        const pr = precios.get(productoId);
        return {
          productoId,
          enCliente,
          nombre: prods.get(productoId)?.nombre ?? pr?.nombreProducto ?? '¿?',
          precio: pr?.precioUnidad ?? 0,
          costo: pr?.costoUnidad ?? 0,
        };
      })
      .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  });

  /** Por defecto: todo se queda en el local (vendido = 0). */
  conteo(productoId: number, enCliente: number): Conteo {
    return this.conteos()[productoId] ?? { queda: enCliente, devuelto: 0 };
  }

  poner(productoId: number, enCliente: number, campo: keyof Conteo, v: number) {
    const c = { ...this.conteo(productoId, enCliente), [campo]: v };
    // validar: vendido no puede ser negativo
    if (c.queda + c.devuelto > enCliente) return;
    this.conteos.update((cs) => ({ ...cs, [productoId]: c }));
  }

  private lineasControl = computed<LineaControl[]>(() =>
    this.lineas()
      .map((l) => {
        const c = this.conteo(l.productoId, l.enCliente);
        return {
          productoId: l.productoId,
          nombreProducto: l.nombre,
          vendido: l.enCliente - c.queda - c.devuelto,
          devuelto: c.devuelto,
          precioUnidad: l.precio,
          costoUnidad: l.costo,
        };
      })
      .filter((l) => l.vendido > 0 || l.devuelto > 0),
  );

  readonly totalVendido = computed(() => this.lineasControl().reduce((s, l) => s + l.vendido * l.precioUnidad, 0));
  readonly saldoAnterior = computed(() => saldos(this.entregas(), this.controles(), this.pagos()).get(this.clienteId() ?? -1) ?? 0);

  saldoFinal() {
    return this.saldoAnterior() + this.totalVendido() - (parsePesos(this.pagoTexto) ?? 0);
  }

  soloNumero(c: number) {
    return pesos(c).replace('$ ', '');
  }

  async atras() {
    if (this.clienteId() && Object.keys(this.conteos()).length) {
      const ok = await this.ui.confirmar({ titulo: '¿Salir sin guardar?', ok: 'Salir', cancelar: 'Seguir', peligro: true });
      if (!ok) return;
    }
    this.router.navigateByUrl('/');
  }

  async confirmar() {
    const id = this.clienteId();
    const lineas = this.lineasControl();
    const pago = this.pagoTexto.trim() ? parsePesos(this.pagoTexto) : null;
    if (this.pagoTexto.trim() && pago == null) return this.ui.error('El pago no es un número válido.');
    if (!id) return;
    if (lineas.some((l) => l.vendido < 0)) return this.ui.error('Revisá las cantidades: no puede quedar más de lo que había.');
    if (!lineas.length && !pago) return this.ui.error('No vendió ni devolvió nada: no hay nada para guardar.');

    const resumen = lineas
      .map((l) => `• ${l.nombreProducto}: vendió ${l.vendido}${l.devuelto ? `, te llevás ${l.devuelto}` : ''}`)
      .join('\n');
    const ok = await this.ui.confirmar({
      titulo: `Vendido: ${pesos(this.totalVendido())}`,
      mensaje: (resumen || 'Sin cambios en la mercadería.') + (pago ? `\n\nPagó ${pesos(pago)}` : ''),
      ok: 'Confirmar',
    });
    if (!ok) return;

    this.guardando.set(true);
    try {
      await guardarControl(id, lineas, pago);
      this.ui.ok('Control guardado');
      this.router.navigate(['/clientes', id], { replaceUrl: true });
    } catch (e) {
      console.error(e);
      this.ui.error('No se pudo guardar. Probá de nuevo.');
      this.guardando.set(false);
    }
  }
}
