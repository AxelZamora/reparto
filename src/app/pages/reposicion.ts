import { Component, computed, inject } from '@angular/core';
import { stockCamioneta } from '../core/calc';
import { db } from '../core/db';
import { cajasUnidades, fecha } from '../core/format';
import { live } from '../core/live';
import { Header } from '../ui/header';
import { PIPES } from '../ui/pipes';
import { Ui } from '../ui/ui.service';

interface FilaRepo {
  id: number;
  nombre: string;
  porCaja?: number;
  stock: number;
  salidas: number;
  ultimaCarga: string | null;
  objetivo?: number;
  falta: number;
  pedirCajas: number | null;
}

@Component({
  imports: [Header, ...PIPES],
  template: `
    <app-header titulo="Reposición" [atras]="true" />
    <div class="pad stack con-barra">
      <p class="ayuda">“Salió” es lo vendido o dejado en consignación desde la última carga de ese producto. “Falta” es lo que falta para llegar al stock objetivo.</p>

      @for (f of filas(); track f.id) {
        <div class="card">
          <div class="prod-cab">
            <div class="grow">
              <div class="tit">{{ f.nombre }}</div>
              <div class="sub">Última carga: {{ f.ultimaCarga ? (f.ultimaCarga | fecha) : 'nunca' }}</div>
            </div>
            @if (f.falta > 0) {
              <div class="der">
                <div class="num deuda">{{ f.falta | cj: f.porCaja }}</div>
                <div class="sub">falta</div>
              </div>
            }
          </div>
          <div class="mini-kpis">
            <span>Salió <strong>{{ f.salidas | cj: f.porCaja }}</strong></span>
            <span>Hay <strong [class.neg]="f.stock < 0">{{ f.stock | cj: f.porCaja }}</strong></span>
            <span>Objetivo <strong>{{ f.objetivo != null ? (f.objetivo | cj: f.porCaja) : '—' }}</strong></span>
          </div>
          @if (f.pedirCajas) {
            <div class="prod-pie"><span>Pedir</span><strong>{{ f.pedirCajas }} caja{{ f.pedirCajas === 1 ? '' : 's' }}</strong></div>
          }
        </div>
      } @empty {
        <p class="vacio">Nada para reponer. Cargá un “stock objetivo” en cada producto para que la app calcule qué pedir.</p>
      }
    </div>

    <div class="barra-accion dos">
      <button type="button" class="btn" [disabled]="!pedido().length" (click)="copiar()">Copiar</button>
      <button type="button" class="btn primario" [disabled]="!pedido().length" (click)="compartir()">Compartir pedido</button>
    </div>
  `,
})
export class Reposicion {
  private ui = inject(Ui);
  private productos = live(() => db.productos.toArray(), []);
  private movs = live(() => db.movimientos.toArray(), []);

  readonly filas = computed<FilaRepo[]>(() => {
    const movs = this.movs();
    const st = stockCamioneta(movs);
    const ultimaCarga = new Map<number, string>();
    for (const m of movs) {
      if (m.tipo === 'carga' && (ultimaCarga.get(m.productoId) ?? '') < m.fecha) ultimaCarga.set(m.productoId, m.fecha);
    }
    const salidas = new Map<number, number>();
    for (const m of movs) {
      if (m.tipo !== 'venta' && m.tipo !== 'consignacion_salida') continue;
      if (m.fecha > (ultimaCarga.get(m.productoId) ?? '')) salidas.set(m.productoId, (salidas.get(m.productoId) ?? 0) + m.cantidad);
    }
    return this.productos()
      .filter((p) => p.activo)
      .map((p) => {
        const stock = st.get(p.id!) ?? 0;
        const falta = p.stockObjetivo != null ? Math.max(0, p.stockObjetivo - stock) : 0;
        const upc = p.unidadesPorCaja;
        return {
          id: p.id!,
          nombre: p.nombre,
          porCaja: upc,
          stock,
          salidas: salidas.get(p.id!) ?? 0,
          ultimaCarga: ultimaCarga.get(p.id!) ?? null,
          objetivo: p.stockObjetivo,
          falta,
          pedirCajas: upc && falta > 0 ? Math.ceil(falta / upc) : null,
        };
      })
      .filter((f) => f.falta > 0 || f.salidas > 0)
      .sort((a, b) => b.falta - a.falta || a.nombre.localeCompare(b.nombre, 'es'));
  });

  readonly pedido = computed(() => this.filas().filter((f) => f.falta > 0));

  private texto(): string {
    const lineas = this.pedido().map((f) =>
      f.pedirCajas ? `• ${f.nombre}: ${f.pedirCajas} caja${f.pedirCajas === 1 ? '' : 's'} (faltan ${f.falta} u)` : `• ${f.nombre}: ${cajasUnidades(f.falta)}`,
    );
    return `Pedido ${fecha(new Date())}\n${lineas.join('\n')}`;
  }

  async copiar() {
    try {
      await navigator.clipboard.writeText(this.texto());
      this.ui.ok('Pedido copiado');
    } catch {
      this.ui.error('No se pudo copiar');
    }
  }

  async compartir() {
    const text = this.texto();
    if (navigator.share) {
      try {
        await navigator.share({ text });
        return;
      } catch (e) {
        if ((e as DOMException)?.name === 'AbortError') return;
      }
    }
    this.copiar();
  }
}
