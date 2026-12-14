import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { stockCamioneta } from '../core/calc';
import { db, Producto } from '../core/db';
import { cajasUnidades, norm } from '../core/format';
import { live } from '../core/live';
import { guardarAjuste } from '../core/ops';
import { Header } from '../ui/header';
import { PIPES } from '../ui/pipes';
import { Stepper } from '../ui/stepper';
import { Ui } from '../ui/ui.service';

@Component({
  imports: [FormsModule, Header, Stepper, ...PIPES],
  template: `
    <app-header [titulo]="prod() ? 'Ajustar · ' + prod()!.nombre : 'Ajustar stock'" [atras]="true" [volverPropio]="true" (volverClick)="atras()" />

    @if (!prod()) {
      <div class="pad stack">
        <p class="ayuda">Elegí el producto que querés corregir.</p>
        <input class="buscador" type="search" placeholder="Buscar producto…" [value]="busqueda()" (input)="busqueda.set($any($event.target).value)" />
        @for (p of lista(); track p.id) {
          <button type="button" class="card fila-card" (click)="elegir(p)">
            <div class="grow"><div class="tit">{{ p.nombre }}</div></div>
            <div class="num" [class.neg]="(stock().get(p.id!) ?? 0) < 0">{{ stock().get(p.id!) ?? 0 | cj: p.unidadesPorCaja }}</div>
          </button>
        }
      </div>
    } @else {
      @let p = prod()!;
      <div class="pad stack con-barra">
        <div class="card saldo-card">
          <span>La app dice que hay</span>
          <strong class="grande" [class.neg]="actual() < 0">{{ actual() | cj: p.unidadesPorCaja }}</strong>
        </div>

        <div class="card">
          <h2 class="card-tit">¿Cuánto hay en realidad?</h2>
          <div class="prod-steps">
            @if (p.unidadesPorCaja) {
              <app-stepper etiqueta="Cajas" [(valor)]="cajas" />
            }
            <app-stepper etiqueta="Unidades" [(valor)]="unidades" />
          </div>
          <div class="prod-pie">
            <span>Diferencia</span>
            <strong [class.neg]="diferencia() < 0" [class.ok]="diferencia() > 0">
              {{ diferencia() > 0 ? '+' : '' }}{{ diferencia() }} u
            </strong>
          </div>
        </div>

        <label class="campo">
          <span>Motivo (obligatorio)</span>
          <input [(ngModel)]="motivo" autocomplete="off" placeholder="Ej: conté y había menos" />
        </label>
        <div class="chips">
          @for (m of motivos; track m) {
            <button type="button" class="chip" (click)="motivo = m">{{ m }}</button>
          }
        </div>
      </div>

      <div class="barra-accion">
        <button type="button" class="btn ok-btn ancho" [disabled]="!diferencia()" (click)="guardar()">✓ Guardar ajuste</button>
      </div>
    }
  `,
})
export class Ajuste {
  private ui = inject(Ui);
  private router = inject(Router);
  readonly busqueda = signal('');
  readonly prod = signal<Producto | null>(null);
  readonly cajas = signal(0);
  readonly unidades = signal(0);
  motivo = '';
  readonly motivos = ['Conteo', 'Rotura', 'Vencido', 'Error de carga', 'Muestra / regalo'];

  private productos = live(() => db.productos.toArray(), []);
  private movs = live(() => db.movimientos.toArray(), []);
  readonly stock = computed(() => stockCamioneta(this.movs()));

  readonly lista = computed(() => {
    const q = norm(this.busqueda().trim());
    return this.productos()
      .filter((p) => (p.activo || (this.stock().get(p.id!) ?? 0) !== 0) && (!q || norm(p.nombre).includes(q)))
      .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  });

  readonly actual = computed(() => this.stock().get(this.prod()?.id ?? -1) ?? 0);
  readonly real = computed(() => this.cajas() * (this.prod()?.unidadesPorCaja ?? 0) + this.unidades());
  readonly diferencia = computed(() => this.real() - this.actual());

  elegir(p: Producto) {
    const st = Math.max(0, this.stock().get(p.id!) ?? 0);
    const upc = p.unidadesPorCaja ?? 0;
    this.cajas.set(upc ? Math.floor(st / upc) : 0);
    this.unidades.set(upc ? st % upc : st);
    this.motivo = '';
    this.prod.set(p);
  }

  atras() {
    if (this.prod()) this.prod.set(null);
    else this.router.navigateByUrl('/camioneta');
  }

  async guardar() {
    const p = this.prod();
    const motivo = this.motivo.trim();
    if (!p) return;
    if (!motivo) return this.ui.error('Escribí el motivo del ajuste.');
    const d = this.diferencia();
    const ok = await this.ui.confirmar({
      titulo: '¿Guardar el ajuste?',
      mensaje: `${p.nombre}: ${d > 0 ? 'sumar' : 'restar'} ${Math.abs(d)} u.\nQueda en ${cajasUnidades(this.real(), p.unidadesPorCaja)}.\nMotivo: ${motivo}`,
      ok: 'Guardar',
    });
    if (!ok) return;
    await guardarAjuste(p.id!, d, motivo);
    this.ui.ok('Ajuste guardado');
    this.router.navigateByUrl('/camioneta', { replaceUrl: true });
  }
}
