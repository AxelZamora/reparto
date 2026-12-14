import { Component, computed, signal } from '@angular/core';
import { enRango, margenItem, saldos, stockEnClientes, subtotalItem } from '../core/calc';
import { db } from '../core/db';
import { fecha } from '../core/format';
import { live } from '../core/live';
import { Header } from '../ui/header';
import { PIPES } from '../ui/pipes';

type Periodo = 'hoy' | 'miercoles' | 'sabado' | 'semana' | 'mes';

const PERIODOS: { id: Periodo; texto: string }[] = [
  { id: 'hoy', texto: 'Hoy' },
  { id: 'miercoles', texto: 'Últ. miércoles' },
  { id: 'sabado', texto: 'Últ. sábado' },
  { id: 'semana', texto: '7 días' },
  { id: 'mes', texto: 'Este mes' },
];

function inicioDia(d: Date) {
  const r = new Date(d);
  r.setHours(0, 0, 0, 0);
  return r;
}

function masDias(d: Date, n: number) {
  const r = new Date(d);
  r.setDate(r.getDate() + n);
  return r;
}

/** Rango [desde, hasta) del período. */
function rango(p: Periodo): { desde: Date; hasta: Date } {
  const hoy = inicioDia(new Date());
  const ultimo = (dia: number) => {
    let d = hoy;
    while (d.getDay() !== dia) d = masDias(d, -1);
    return { desde: d, hasta: masDias(d, 1) };
  };
  switch (p) {
    case 'hoy':
      return { desde: hoy, hasta: masDias(hoy, 1) };
    case 'miercoles':
      return ultimo(3);
    case 'sabado':
      return ultimo(6);
    case 'semana':
      return { desde: masDias(hoy, -6), hasta: masDias(hoy, 1) };
    case 'mes':
      return { desde: new Date(hoy.getFullYear(), hoy.getMonth(), 1), hasta: masDias(hoy, 1) };
  }
}

@Component({
  imports: [Header, ...PIPES],
  template: `
    <app-header titulo="Reportes" [atras]="true" />
    <div class="pad stack">
      <div class="chips scroll">
        @for (p of periodos; track p.id) {
          <button type="button" class="chip" [class.on]="periodo() === p.id" (click)="periodo.set(p.id)">{{ p.texto }}</button>
        }
      </div>
      <p class="sub">{{ textoRango() }}</p>

      <section class="card">
        <h2 class="card-tit">Ventas del período</h2>
        <div class="linea"><span class="grow">Vendido</span><strong class="grande">{{ r().ventas | pesos }}</strong></div>
        <div class="linea"><span class="grow sub">· venta directa</span><span>{{ r().directas | pesos }}</span></div>
        <div class="linea"><span class="grow sub">· consignación vendida</span><span>{{ r().consig | pesos }}</span></div>
        <div class="linea"><span class="grow">Costo</span><span>{{ r().costo | pesos }}</span></div>
        <div class="linea total">
          <span class="grow">Margen</span>
          <strong class="grande ok">{{ r().margen | pesos }}</strong>
        </div>
        @if (r().ventas) {
          <div class="sub der-txt">{{ r().pct }}% sobre lo vendido</div>
        }
        <div class="linea"><span class="grow">Cobrado</span><strong>{{ r().cobrado | pesos }}</strong></div>
        <div class="linea"><span class="grow">Entregas</span><strong>{{ r().entregas }}</strong></div>
      </section>

      @if (r().porProducto.length) {
        <section class="card">
          <h2 class="card-tit">Por producto</h2>
          @for (p of r().porProducto; track p.id) {
            <div class="linea col">
              <div class="linea"><span class="grow">{{ p.nombre }}</span><strong>{{ p.ventas | pesos }}</strong></div>
              <div class="sub">{{ p.unidades }} u · margen {{ p.margen | pesos }}</div>
            </div>
          }
        </section>
      }

      <section class="card">
        <h2 class="card-tit">Hoy en la calle</h2>
        <div class="linea"><span class="grow">Te deben en total</span><strong class="grande deuda">{{ global().deuda | pesos }}</strong></div>
        @if (global().aFavor) {
          <div class="linea"><span class="grow sub">Saldos a favor de clientes</span><span>{{ global().aFavor | pesos }}</span></div>
        }
        <div class="linea"><span class="grow">Mercadería en consignación</span><strong>{{ global().consigUnidades }} u</strong></div>
        <div class="linea"><span class="grow sub">· a costo</span><span>{{ global().consigCosto | pesos }}</span></div>
        <div class="linea"><span class="grow sub">· a precio de venta actual</span><span>{{ global().consigPrecio | pesos }}</span></div>
      </section>
    </div>
  `,
})
export class Reportes {
  readonly periodos = PERIODOS;
  readonly periodo = signal<Periodo>('semana');

  private entregas = live(() => db.entregas.toArray(), []);
  private controles = live(() => db.controles.toArray(), []);
  private pagos = live(() => db.pagos.toArray(), []);
  private productos = live(() => db.productos.toArray(), []);
  private movs = live(() => db.movimientos.where('clienteId').above(0).toArray(), []);

  private rangoActual = computed(() => rango(this.periodo()));

  readonly textoRango = computed(() => {
    const { desde, hasta } = this.rangoActual();
    const fin = masDias(hasta, -1);
    return desde.getTime() === fin.getTime() ? fecha(desde) : `Del ${fecha(desde)} al ${fecha(fin)}`;
  });

  readonly r = computed(() => {
    const { desde, hasta } = this.rangoActual();
    let directas = 0;
    let consig = 0;
    let costo = 0;
    const porProd = new Map<number, { id: number; nombre: string; unidades: number; ventas: number; margen: number }>();
    const sumar = (id: number, nombre: string, u: number, v: number, m: number) => {
      const x = porProd.get(id) ?? { id, nombre, unidades: 0, ventas: 0, margen: 0 };
      x.unidades += u;
      x.ventas += v;
      x.margen += m;
      porProd.set(id, x);
    };

    const es = this.entregas().filter((e) => enRango(e.fecha, desde, hasta));
    for (const e of es) {
      for (const it of e.items) {
        if (it.modalidad !== 'venta') continue; // lo que está en consignación no es venta todavía
        const v = subtotalItem(it);
        directas += v;
        costo += it.costoUnidad * it.cantidad;
        sumar(it.productoId, it.nombreProducto, it.cantidad, v, margenItem(it));
      }
    }
    for (const c of this.controles().filter((c) => enRango(c.fecha, desde, hasta))) {
      for (const l of c.lineas) {
        if (!l.vendido) continue;
        const v = l.vendido * l.precioUnidad;
        const k = l.vendido * l.costoUnidad;
        consig += v;
        costo += k;
        sumar(l.productoId, l.nombreProducto, l.vendido, v, v - k);
      }
    }
    const ventas = directas + consig;
    const margen = ventas - costo;
    return {
      directas,
      consig,
      ventas,
      costo,
      margen,
      pct: (ventas ? Math.round((margen / ventas) * 1000) / 10 : 0).toLocaleString('es-AR'),
      cobrado: this.pagos()
        .filter((p) => enRango(p.fecha, desde, hasta))
        .reduce((s, p) => s + p.monto, 0),
      entregas: es.length,
      porProducto: [...porProd.values()].sort((a, b) => b.ventas - a.ventas),
    };
  });

  readonly global = computed(() => {
    const s = [...saldos(this.entregas(), this.controles(), this.pagos()).values()];
    const prods = new Map(this.productos().map((p) => [p.id!, p]));
    let consigUnidades = 0;
    let consigCosto = 0;
    let consigPrecio = 0;
    for (const porProd of stockEnClientes(this.movs()).values()) {
      for (const [id, n] of porProd) {
        consigUnidades += n;
        consigCosto += n * (prods.get(id)?.costoUnidad ?? 0);
        consigPrecio += n * (prods.get(id)?.precioUnidad ?? 0);
      }
    }
    return {
      deuda: s.filter((x) => x > 0).reduce((a, b) => a + b, 0),
      aFavor: -s.filter((x) => x < 0).reduce((a, b) => a + b, 0),
      consigUnidades,
      consigCosto,
      consigPrecio,
    };
  });
}
