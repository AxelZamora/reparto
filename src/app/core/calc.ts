// Reglas de negocio puras (sin acceso a la base). Los movimientos son la fuente de verdad del stock.

import { ControlConsignacion, Entrega, ItemEntrega, LineaControl, MovimientoStock, Pago, Producto } from './db';

/** Subtotal en centavos de un ítem, usando los valores copiados en la entrega. */
export function subtotalItem(it: ItemEntrega): number {
  if (it.precioCajaAplicado != null && it.cajas && it.unidadesPorCaja) {
    const sueltas = it.cantidad - it.cajas * it.unidadesPorCaja;
    return it.cajas * it.precioCajaAplicado + sueltas * it.precioUnidad;
  }
  return it.cantidad * it.precioUnidad;
}

/** Margen = lo cobrado − costo, con los valores copiados (con precio de caja, usa el precio real cobrado). */
export function margenItem(it: ItemEntrega): number {
  return subtotalItem(it) - it.costoUnidad * it.cantidad;
}

export function totalVentaEntrega(e: Entrega): number {
  return e.items.filter((i) => i.modalidad === 'venta').reduce((s, i) => s + subtotalItem(i), 0);
}

export function totalConsignacionEntrega(e: Entrega): number {
  return e.items.filter((i) => i.modalidad === 'consignacion').reduce((s, i) => s + subtotalItem(i), 0);
}

export function totalLinea(l: LineaControl): number {
  return l.vendido * l.precioUnidad;
}

export function totalControl(c: ControlConsignacion): number {
  return c.lineas.reduce((s, l) => s + totalLinea(l), 0);
}

/** Precio de caja vigente de un producto (propio o unidadesPorCaja × precioUnidad). */
export function precioCajaDe(p: Producto): number | null {
  if (!p.unidadesPorCaja) return null;
  return p.precioCaja ?? p.unidadesPorCaja * p.precioUnidad;
}

/** Efecto de un movimiento sobre el stock de la camioneta. */
export function deltaCamioneta(m: MovimientoStock): number {
  switch (m.tipo) {
    case 'carga':
    case 'devolucion':
      return m.cantidad;
    case 'venta':
    case 'consignacion_salida':
      return -m.cantidad;
    case 'ajuste':
      return m.cantidad; // con signo
    default:
      return 0;
  }
}

/** Efecto de un movimiento sobre el stock en el cliente (consignación). */
export function deltaCliente(m: MovimientoStock): number {
  switch (m.tipo) {
    case 'consignacion_salida':
      return m.cantidad;
    case 'consignacion_vendido':
    case 'devolucion':
      return -m.cantidad;
    default:
      return 0;
  }
}

/** productoId -> unidades en la camioneta */
export function stockCamioneta(movs: MovimientoStock[]): Map<number, number> {
  const r = new Map<number, number>();
  for (const m of movs) {
    const d = deltaCamioneta(m);
    if (d) r.set(m.productoId, (r.get(m.productoId) ?? 0) + d);
  }
  return r;
}

/** clienteId -> (productoId -> unidades en consignación) */
export function stockEnClientes(movs: MovimientoStock[]): Map<number, Map<number, number>> {
  const r = new Map<number, Map<number, number>>();
  for (const m of movs) {
    const d = deltaCliente(m);
    if (!d || m.clienteId == null) continue;
    let porProd = r.get(m.clienteId);
    if (!porProd) r.set(m.clienteId, (porProd = new Map()));
    porProd.set(m.productoId, (porProd.get(m.productoId) ?? 0) + d);
  }
  // limpiar ceros
  for (const [c, porProd] of r) {
    for (const [p, n] of porProd) if (n === 0) porProd.delete(p);
    if (porProd.size === 0) r.delete(c);
  }
  return r;
}

/** Saldo = Σ ventas en entregas + Σ vendido en controles − Σ pagos. clienteId -> centavos */
export function saldos(entregas: Entrega[], controles: ControlConsignacion[], pagos: Pago[]): Map<number, number> {
  const r = new Map<number, number>();
  const sumar = (id: number, v: number) => r.set(id, (r.get(id) ?? 0) + v);
  for (const e of entregas) sumar(e.clienteId, totalVentaEntrega(e));
  for (const c of controles) sumar(c.clienteId, totalControl(c));
  for (const p of pagos) sumar(p.clienteId, -p.monto);
  return r;
}

export function enRango(iso: string, desde: Date, hasta: Date): boolean {
  const t = new Date(iso).getTime();
  return t >= desde.getTime() && t < hasta.getTime();
}
