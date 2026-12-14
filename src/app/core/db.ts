import Dexie, { Table } from 'dexie';

// Todo el dinero va en CENTAVOS (enteros). Todas las cantidades van en UNIDADES (enteros).

export type Modalidad = 'venta' | 'consignacion';

export interface Producto {
  id?: number;
  nombre: string;
  costoUnidad: number;
  precioUnidad: number;
  unidadesPorCaja?: number; // vacío = no se vende por caja
  precioCaja?: number; // opcional; si vacío = unidadesPorCaja * precioUnidad
  modalidadDefault: Modalidad;
  stockObjetivo?: number;
  activo: boolean; // dar de baja = false. NUNCA se borra.
  creadoEn: string;
  actualizadoEn: string;
}

export interface Cliente {
  id?: number;
  nombre: string;
  activo: boolean;
  creadoEn: string;
}

export interface ItemEntrega {
  productoId: number;
  nombreProducto: string; // copia al momento de la entrega
  cantidad: number; // unidades totales
  precioUnidad: number; // copia al momento
  costoUnidad: number; // copia al momento
  precioCajaAplicado?: number; // si se cargó por cajas y había precioCaja
  /** Cajas cobradas a precioCajaAplicado (para poder recalcular el subtotal exacto). */
  cajas?: number;
  /** Copia de unidadesPorCaja al momento (para poder recalcular el subtotal exacto). */
  unidadesPorCaja?: number;
  modalidad: Modalidad;
}

export interface Entrega {
  id?: number;
  clienteId: number;
  fecha: string;
  items: ItemEntrega[];
  nota?: string;
}

export interface LineaControl {
  productoId: number;
  nombreProducto: string;
  vendido: number; // -> genera deuda
  devuelto: number; // -> vuelve a la camioneta
  precioUnidad: number; // precio de cuando se dejó
  costoUnidad: number;
}

export interface ControlConsignacion {
  id?: number;
  clienteId: number;
  fecha: string;
  lineas: LineaControl[];
}

export interface Pago {
  id?: number;
  clienteId: number;
  fecha: string;
  monto: number;
  nota?: string;
}

export type TipoMovimiento =
  | 'carga' // + camioneta
  | 'venta' // - camioneta
  | 'consignacion_salida' // - camioneta, + en cliente
  | 'consignacion_vendido' // - en cliente
  | 'devolucion' // - en cliente, + camioneta
  | 'ajuste'; // +/- camioneta

export interface MovimientoStock {
  id?: number;
  fecha: string;
  tipo: TipoMovimiento;
  productoId: number;
  /**
   * Unidades. Siempre positiva y el signo lo da el tipo,
   * EXCEPTO en 'ajuste', donde el signo indica si se sumó (+) o restó (−).
   */
  cantidad: number;
  clienteId?: number;
  refId?: number;
  motivo?: string; // obligatorio en 'ajuste'
}

export class RepartoDB extends Dexie {
  productos!: Table<Producto, number>;
  clientes!: Table<Cliente, number>;
  entregas!: Table<Entrega, number>;
  controles!: Table<ControlConsignacion, number>;
  pagos!: Table<Pago, number>;
  movimientos!: Table<MovimientoStock, number>;

  constructor() {
    super('reparto');
    this.version(1).stores({
      productos: '++id, nombre, activo',
      clientes: '++id, nombre, activo',
      entregas: '++id, clienteId, fecha',
      controles: '++id, clienteId, fecha',
      pagos: '++id, clienteId, fecha',
      movimientos: '++id, productoId, clienteId, tipo, fecha',
    });
  }
}

export const db = new RepartoDB();

export const TABLAS = ['productos', 'clientes', 'entregas', 'controles', 'pagos', 'movimientos'] as const;
export type NombreTabla = (typeof TABLAS)[number];

export const ahora = () => new Date().toISOString();
