import { Component, computed, inject, signal } from '@angular/core';
import {
  ArchivoBackup,
  descargarBackup,
  exportar,
  generarBackup,
  guardarRespaldoPrevio,
  importar,
  leerRespaldoPrevio,
  resumenBackup,
  ultimoBackup,
  validarBackup,
} from '../core/backup';
import { diasDesde, fecha, hora } from '../core/format';
import { Header } from '../ui/header';
import { PIPES } from '../ui/pipes';
import { Ui } from '../ui/ui.service';

@Component({
  imports: [Header, ...PIPES],
  template: `
    <app-header titulo="Backup" [atras]="true" />
    <div class="pad stack">
      <div class="card aviso-backup" [class.alerta]="viejo()">
        <strong>{{ ultimo() ? 'Último backup: ' + (ultimo()! | fecha: true) : 'Nunca hiciste un backup' }}</strong>
        <span>Todos los datos viven solo en este celular. Si se rompe o se pierde, sin backup se pierde todo.</span>
      </div>

      <section class="card stack">
        <h2 class="card-tit">Guardar backup</h2>
        <p class="ayuda">Se abre el menú de compartir: mandátelo por WhatsApp o guardalo en Drive. Hacelo al terminar cada día de reparto.</p>
        <button type="button" class="btn primario gigante" [disabled]="ocupado()" (click)="exportar()">Hacer backup ahora</button>
      </section>

      <section class="card stack">
        <h2 class="card-tit">Recuperar desde un backup</h2>
        <p class="ayuda">
          Reemplaza <strong>todos</strong> los datos de la app por los del archivo. Antes se guarda una copia de lo que hay ahora, por las dudas.
        </p>
        <label class="btn ancho" [class.apagado]="ocupado()">
          Elegir archivo de backup…
          <input type="file" accept="application/json,.json" hidden (change)="elegirArchivo($event)" />
        </label>
        @if (respaldo(); as r) {
          <button type="button" class="btn ancho peligro-borde" [disabled]="ocupado()" (click)="deshacer()">
            Volver a los datos de antes de importar ({{ r }})
          </button>
        }
      </section>
    </div>
  `,
})
export class Backup {
  private ui = inject(Ui);
  readonly ultimo = ultimoBackup;
  readonly ocupado = signal(false);
  /** Fecha del respaldo automático previo a la última importación, si hay. */
  readonly respaldo = signal<string | null>(null);
  readonly viejo = computed(() => {
    const d = diasDesde(this.ultimo());
    return d == null || d > 7;
  });

  constructor() {
    this.refrescarRespaldo();
  }

  private async refrescarRespaldo() {
    const r = await leerRespaldoPrevio();
    this.respaldo.set(r ? `${fecha(r.fecha)} ${hora(r.fecha)}` : null);
  }

  async exportar() {
    this.ocupado.set(true);
    try {
      const r = await exportar();
      if (r === 'compartido') this.ui.ok('Backup listo');
      else if (r === 'descargado') this.ui.ok('Backup descargado en Descargas');
    } catch (e) {
      console.error(e);
      this.ui.error('No se pudo generar el backup');
    } finally {
      this.ocupado.set(false);
    }
  }

  async elegirArchivo(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const archivo = input.files?.[0];
    input.value = '';
    if (!archivo) return;

    let b: ArchivoBackup;
    try {
      b = validarBackup(await archivo.text());
    } catch (e) {
      this.ui.error((e as Error).message);
      return;
    }

    // La copia de lo actual se arma ANTES de confirmar, para descargarla en el mismo toque.
    const actual = await generarBackup();
    const ok = await this.ui.confirmar({
      titulo: 'Esto reemplaza TODOS los datos actuales',
      mensaje: `El backup tiene: ${resumenBackup(b)}.\n\nAntes se guarda y se descarga una copia de lo que hay ahora.`,
      ok: 'Reemplazar todo',
      peligro: true,
    });
    if (!ok) return;

    this.ocupado.set(true);
    try {
      descargarBackup(actual, 'reparto-antes-de-importar');
      await guardarRespaldoPrevio(actual);
      await importar(b);
      await this.refrescarRespaldo();
      this.ui.ok('Datos recuperados');
    } catch (e) {
      console.error(e);
      this.ui.error('No se pudo importar. Tus datos no se tocaron.');
    } finally {
      this.ocupado.set(false);
    }
  }

  async deshacer() {
    const r = await leerRespaldoPrevio();
    if (!r) return;
    const ok = await this.ui.confirmar({
      titulo: '¿Volver a los datos de antes de importar?',
      mensaje: `Se reemplaza todo por lo que había el ${fecha(r.fecha)} a las ${hora(r.fecha)}: ${resumenBackup(r.contenido)}.`,
      ok: 'Volver atrás',
      peligro: true,
    });
    if (!ok) return;
    this.ocupado.set(true);
    try {
      await importar(r.contenido);
      this.ui.ok('Listo, volviste a los datos anteriores');
    } catch (e) {
      console.error(e);
      this.ui.error('No se pudo restaurar.');
    } finally {
      this.ocupado.set(false);
    }
  }
}
