import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { db, Modalidad, Producto } from '../core/db';
import { parsePesos, pesos, pesosInput } from '../core/format';
import { guardarProducto } from '../core/ops';
import { Header } from '../ui/header';
import { Ui } from '../ui/ui.service';

@Component({
  imports: [FormsModule, Header],
  template: `
    <app-header [titulo]="esNuevo ? 'Nuevo producto' : 'Editar producto'" [atras]="true" />

    @if (listo()) {
      <form class="pad stack" (ngSubmit)="guardar()" id="form-prod">
        <label class="campo">
          <span>Nombre</span>
          <input name="nombre" [(ngModel)]="f.nombre" required autocomplete="off" />
        </label>

        <div class="dos-col">
          <label class="campo">
            <span>Costo por unidad</span>
            <input name="costo" [(ngModel)]="f.costo" inputmode="decimal" placeholder="$ 0" />
          </label>
          <label class="campo">
            <span>Precio por unidad</span>
            <input name="precio" [(ngModel)]="f.precio" inputmode="decimal" placeholder="$ 0" />
          </label>
        </div>

        <div class="dos-col">
          <label class="campo">
            <span>Unidades por caja</span>
            <input name="upc" [(ngModel)]="f.upc" inputmode="numeric" placeholder="No se vende por caja" />
          </label>
          <label class="campo">
            <span>Precio por caja</span>
            <input name="pcaja" [(ngModel)]="f.precioCaja" inputmode="decimal" placeholder="Automático" [disabled]="!f.upc" />
          </label>
        </div>
        <p class="ayuda">Si dejás el precio por caja vacío, se cobra unidades × precio por unidad.</p>

        <div class="campo">
          <span>Al entregar, por defecto es…</span>
          <div class="segmentado">
            <button type="button" [class.on]="f.modalidad === 'venta'" (click)="f.modalidad = 'venta'">Venta</button>
            <button type="button" [class.on]="f.modalidad === 'consignacion'" (click)="f.modalidad = 'consignacion'">Consignación</button>
          </div>
        </div>

        <label class="campo">
          <span>Stock objetivo en la camioneta (unidades)</span>
          <input name="obj" [(ngModel)]="f.objetivo" inputmode="numeric" placeholder="Opcional, para la reposición" />
        </label>

        @if (!esNuevo) {
          <button type="button" class="btn" [class.peligro-borde]="original?.activo" (click)="cambiarActivo()">
            {{ original?.activo ? 'Dar de baja' : 'Reactivar producto' }}
          </button>
          @if (!original?.activo) {
            <p class="ayuda">Este producto está dado de baja: no aparece al cargar entregas, pero sigue en el historial.</p>
          }
        }
      </form>

      <div class="barra-accion">
        <button type="submit" form="form-prod" class="btn primario ancho">Guardar</button>
      </div>
    }
  `,
})
export class ProductoForm {
  private ui = inject(Ui);
  private router = inject(Router);
  private idParam = inject(ActivatedRoute).snapshot.paramMap.get('id');
  readonly esNuevo = this.idParam === 'nuevo';
  original?: Producto;
  readonly listo = signal(false);

  f = {
    nombre: '',
    costo: '',
    precio: '',
    upc: '',
    precioCaja: '',
    modalidad: 'venta' as Modalidad,
    objetivo: '',
  };


  constructor() {
    this.cargar();
  }

  private async cargar() {
    if (!this.esNuevo) {
      const p = await db.productos.get(Number(this.idParam));
      if (!p) {
        this.router.navigateByUrl('/productos');
        return;
      }
      this.original = p;
      this.f = {
        nombre: p.nombre,
        costo: pesosInput(p.costoUnidad),
        precio: pesosInput(p.precioUnidad),
        upc: p.unidadesPorCaja ? String(p.unidadesPorCaja) : '',
        precioCaja: pesosInput(p.precioCaja),
        modalidad: p.modalidadDefault,
        objetivo: p.stockObjetivo != null ? String(p.stockObjetivo) : '',
      };
    }
    this.listo.set(true);
  }

  private entero(s: string): number | undefined {
    const n = parseInt(String(s).replace(/\D/g, ''), 10);
    return isNaN(n) || n <= 0 ? undefined : n;
  }

  async guardar() {
    const nombre = this.f.nombre.trim();
    if (!nombre) return this.ui.error('Falta el nombre del producto.');
    const costo = parsePesos(this.f.costo);
    const precio = parsePesos(this.f.precio);
    if (precio == null) return this.ui.error('Falta el precio por unidad (o no es un número).');
    if (costo == null) return this.ui.error('Falta el costo por unidad (o no es un número).');
    const upc = this.entero(this.f.upc);
    const precioCaja = upc ? (parsePesos(this.f.precioCaja) ?? undefined) : undefined;

    if (costo > precio) {
      const ok = await this.ui.confirmar({
        titulo: 'El costo es mayor que el precio',
        mensaje: `Costo ${pesos(costo)} y precio ${pesos(precio)}: perdés plata en cada venta. ¿Guardar igual?`,
        ok: 'Guardar igual',
      });
      if (!ok) return;
    }

    const p: Producto = {
      ...(this.original ?? { activo: true, creadoEn: '', actualizadoEn: '' }),
      nombre,
      costoUnidad: costo,
      precioUnidad: precio,
      unidadesPorCaja: upc,
      precioCaja,
      modalidadDefault: this.f.modalidad,
      stockObjetivo: this.entero(this.f.objetivo),
    };
    await guardarProducto(p);
    this.ui.ok('Producto guardado');
    this.router.navigateByUrl('/productos');
  }

  async cambiarActivo() {
    if (!this.original) return;
    const darDeBaja = this.original.activo;
    if (darDeBaja) {
      const ok = await this.ui.confirmar({
        titulo: `¿Dar de baja “${this.original.nombre}”?`,
        mensaje: 'No se borra nada: deja de aparecer al cargar entregas, pero sigue en el historial y los reportes. Lo podés reactivar cuando quieras.',
        ok: 'Dar de baja',
        peligro: true,
      });
      if (!ok) return;
    }
    await db.productos.update(this.original.id!, { activo: !darDeBaja, actualizadoEn: new Date().toISOString() });
    this.ui.ok(darDeBaja ? 'Producto dado de baja' : 'Producto reactivado');
    this.router.navigateByUrl('/productos');
  }
}
