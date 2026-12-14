// Operaciones que escriben en la base. Cada operación compuesta va en UNA transacción.

import { ahora, Cliente, db, ItemEntrega, LineaControl, MovimientoStock, Producto } from './db';

export async function guardarProducto(p: Producto): Promise<number> {
  const t = ahora();
  if (p.id) {
    await db.productos.put({ ...p, actualizadoEn: t });
    return p.id;
  }
  return db.productos.add({ ...p, creadoEn: t, actualizadoEn: t });
}

export async function guardarCliente(c: Partial<Cliente> & { nombre: string }): Promise<number> {
  if (c.id) {
    await db.clientes.update(c.id, { nombre: c.nombre, activo: c.activo ?? true });
    return c.id;
  }
  return db.clientes.add({ nombre: c.nombre, activo: true, creadoEn: ahora() });
}

export async function guardarEntrega(
  clienteId: number,
  items: ItemEntrega[],
  pago: number | null,
  nota?: string,
): Promise<number> {
  return db.transaction('rw', db.entregas, db.movimientos, db.pagos, async () => {
    const fecha = ahora();
    const id = await db.entregas.add({ clienteId, fecha, items, ...(nota ? { nota } : {}) });
    await db.movimientos.bulkAdd(
      items.map<MovimientoStock>((it) => ({
        fecha,
        tipo: it.modalidad === 'venta' ? 'venta' : 'consignacion_salida',
        productoId: it.productoId,
        cantidad: it.cantidad,
        clienteId,
        refId: id,
      })),
    );
    if (pago && pago > 0) await db.pagos.add({ clienteId, fecha, monto: pago, nota: 'Pago en la entrega' });
    return id;
  });
}

export async function guardarControl(clienteId: number, lineas: LineaControl[], pago: number | null): Promise<number> {
  return db.transaction('rw', db.controles, db.movimientos, db.pagos, async () => {
    const fecha = ahora();
    const id = await db.controles.add({ clienteId, fecha, lineas });
    const movs: MovimientoStock[] = [];
    for (const l of lineas) {
      if (l.vendido > 0)
        movs.push({ fecha, tipo: 'consignacion_vendido', productoId: l.productoId, cantidad: l.vendido, clienteId, refId: id });
      if (l.devuelto > 0)
        movs.push({ fecha, tipo: 'devolucion', productoId: l.productoId, cantidad: l.devuelto, clienteId, refId: id });
    }
    await db.movimientos.bulkAdd(movs);
    if (pago && pago > 0) await db.pagos.add({ clienteId, fecha, monto: pago, nota: 'Pago en el control' });
    return id;
  });
}

export async function registrarPago(clienteId: number, monto: number, nota?: string): Promise<number> {
  return db.pagos.add({ clienteId, fecha: ahora(), monto, ...(nota ? { nota } : {}) });
}

export async function guardarCarga(lineas: { productoId: number; cantidad: number }[]): Promise<void> {
  const fecha = ahora();
  await db.movimientos.bulkAdd(
    lineas.filter((l) => l.cantidad > 0).map<MovimientoStock>((l) => ({ fecha, tipo: 'carga', ...l })),
  );
}

/** diferencia con signo: + suma a la camioneta, − resta. */
export async function guardarAjuste(productoId: number, diferencia: number, motivo: string): Promise<void> {
  if (!diferencia) return;
  await db.movimientos.add({ fecha: ahora(), tipo: 'ajuste', productoId, cantidad: diferencia, motivo });
}

/**
 * Precio al que se dejó en consignación un producto a un cliente.
 * v1: se toma el de la ÚLTIMA entrega en consignación de ese producto a ese cliente.
 * TODO (mejora): FIFO por lote, para cuando hubo cambios de precio entre entregas.
 */
export async function precioConsignado(
  clienteId: number,
  productoId: number,
): Promise<{ precioUnidad: number; costoUnidad: number; nombreProducto: string } | null> {
  const entregas = await db.entregas.where('clienteId').equals(clienteId).toArray();
  entregas.sort((a, b) => b.fecha.localeCompare(a.fecha));
  for (const e of entregas) {
    const it = e.items.find((i) => i.productoId === productoId && i.modalidad === 'consignacion');
    if (it) return { precioUnidad: it.precioUnidad, costoUnidad: it.costoUnidad, nombreProducto: it.nombreProducto };
  }
  return null;
}
