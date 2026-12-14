import { signal } from '@angular/core';
import Dexie, { Table } from 'dexie';
import { db, NombreTabla, TABLAS } from './db';
import { nombreArchivoBackup } from './format';

export interface ArchivoBackup {
  app: 'reparto';
  schemaVersion: number;
  exportadoEn: string;
  datos: Record<NombreTabla, unknown[]>;
}

const CLAVE = 'reparto.ultimoBackup';

/** Fecha ISO del último backup exportado (preferencia trivial: va en localStorage). */
export const ultimoBackup = signal<string | null>(localStorage.getItem(CLAVE));

function marcarBackup() {
  const t = new Date().toISOString();
  localStorage.setItem(CLAVE, t);
  ultimoBackup.set(t);
}

export async function generarBackup(): Promise<ArchivoBackup> {
  return db.transaction('r', TABLAS.map((t) => db.table(t)), async () => {
    const datos = {} as Record<NombreTabla, unknown[]>;
    for (const t of TABLAS) datos[t] = await db.table(t).toArray();
    return { app: 'reparto', schemaVersion: db.verno, exportadoEn: new Date().toISOString(), datos };
  });
}

function aArchivo(b: ArchivoBackup, prefijo?: string): File {
  return new File([JSON.stringify(b)], nombreArchivoBackup(new Date(), prefijo), { type: 'application/json' });
}

function descargar(f: File) {
  const url = URL.createObjectURL(f);
  const a = document.createElement('a');
  a.href = url;
  a.download = f.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/**
 * Exporta todo. Si el celu permite compartir archivos, abre el menú de compartir
 * (WhatsApp, Drive...). Si no, lo descarga.
 */
export async function exportar(): Promise<'compartido' | 'descargado' | 'cancelado'> {
  const f = aArchivo(await generarBackup());
  if (navigator.canShare?.({ files: [f] })) {
    try {
      await navigator.share({ files: [f], title: 'Backup Reparto' });
      marcarBackup();
      return 'compartido';
    } catch (e) {
      if ((e as DOMException)?.name === 'AbortError') return 'cancelado';
      // otro error al compartir: caer a descarga
    }
  }
  descargar(f);
  marcarBackup();
  return 'descargado';
}

/**
 * Copia de seguridad previa a importar. Se guarda en una base aparte (no la toca la importación)
 * para poder deshacer, y además se puede descargar como archivo.
 */
class RespaldoDB extends Dexie {
  respaldo!: Table<{ id: number; fecha: string; contenido: ArchivoBackup }, number>;
  constructor() {
    super('reparto-respaldo');
    this.version(1).stores({ respaldo: 'id' });
  }
}
const respaldoDb = new RespaldoDB();

export async function guardarRespaldoPrevio(b: ArchivoBackup): Promise<void> {
  await respaldoDb.respaldo.put({ id: 1, fecha: new Date().toISOString(), contenido: b });
}

export async function leerRespaldoPrevio() {
  return respaldoDb.respaldo.get(1);
}

export function descargarBackup(b: ArchivoBackup, prefijo?: string) {
  descargar(aArchivo(b, prefijo));
}

/** Valida el contenido de un archivo. Tira Error con un mensaje para el usuario si no sirve. */
export function validarBackup(texto: string): ArchivoBackup {
  let b: ArchivoBackup;
  try {
    b = JSON.parse(texto);
  } catch {
    throw new Error('El archivo no es un backup válido (no se pudo leer).');
  }
  if (b?.app !== 'reparto') throw new Error('Este archivo no es un backup de esta app.');
  if (typeof b.schemaVersion !== 'number') throw new Error('Al backup le falta la versión.');
  if (b.schemaVersion > db.verno)
    throw new Error('El backup es de una versión más nueva de la app. Actualizá la app antes de importarlo.');
  for (const t of TABLAS) {
    if (!Array.isArray(b.datos?.[t])) throw new Error(`Al backup le falta la parte de "${t}".`);
  }
  return b;
}

export function resumenBackup(b: ArchivoBackup): string {
  const d = b.datos;
  return [
    `${d.clientes.length} clientes`,
    `${d.productos.length} productos`,
    `${d.entregas.length} entregas`,
    `${d.controles.length} controles`,
    `${d.pagos.length} pagos`,
    `${d.movimientos.length} movimientos de stock`,
  ].join(', ');
}

/** Reemplaza TODOS los datos por los del backup, en una sola transacción. */
export async function importar(b: ArchivoBackup): Promise<void> {
  await db.transaction('rw', TABLAS.map((t) => db.table(t)), async () => {
    for (const t of TABLAS) {
      await db.table(t).clear();
      await db.table(t).bulkAdd(b.datos[t]);
    }
  });
}
