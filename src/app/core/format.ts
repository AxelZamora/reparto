// Formatos para Argentina: $ 12.345,50 y dd/mm/aaaa.

const fmtPesos = new Intl.NumberFormat('es-AR', {
  style: 'currency',
  currency: 'ARS',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** Centavos -> "$ 12.345,50" */
export function pesos(centavos: number | null | undefined): string {
  return fmtPesos.format((centavos ?? 0) / 100).replace(/ /g, ' ');
}

/**
 * Texto que escribe el usuario -> centavos. Devuelve null si está vacío o no es un número.
 * Acepta "1.234,50", "1234,5", "1234.50", "$ 1.234".
 */
export function parsePesos(texto: string | null | undefined): number | null {
  if (texto == null) return null;
  let t = String(texto).replace(/[$\s]/g, '');
  if (!t) return null;
  if (t.includes(',')) {
    t = t.replace(/\./g, '').replace(',', '.');
  } else if (!/^\d+\.\d{1,2}$/.test(t)) {
    // Sin coma: los puntos son separadores de miles, salvo "123.45"
    t = t.replace(/\./g, '');
  }
  const n = Number(t);
  if (!isFinite(n) || n < 0) return null;
  return Math.round(n * 100);
}

/** Centavos -> texto editable ("1234,5" / "1234") */
export function pesosInput(centavos: number | null | undefined): string {
  if (centavos == null) return '';
  const s = (centavos / 100).toFixed(2).replace('.', ',');
  return s.endsWith(',00') ? s.slice(0, -3) : s;
}

const dos = (n: number) => String(n).padStart(2, '0');

/** ISO -> dd/mm/aaaa */
export function fecha(iso: string | Date): string {
  const d = typeof iso === 'string' ? new Date(iso) : iso;
  return `${dos(d.getDate())}/${dos(d.getMonth() + 1)}/${d.getFullYear()}`;
}

export function hora(iso: string): string {
  const d = new Date(iso);
  return `${dos(d.getHours())}:${dos(d.getMinutes())}`;
}

/** ISO -> "AAAA-MM-DD" en hora local (para agrupar por día). */
export function diaLocal(iso: string | Date): string {
  const d = typeof iso === 'string' ? new Date(iso) : iso;
  return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;
}

/** Unidades -> "2 cj + 3 u" (o "15 u" si no tiene cajas). */
export function cajasUnidades(unidades: number, porCaja?: number): string {
  if (!porCaja || porCaja <= 1) return `${unidades} u`;
  const neg = unidades < 0;
  const abs = Math.abs(unidades);
  const cj = Math.floor(abs / porCaja);
  const u = abs % porCaja;
  const partes: string[] = [];
  if (cj) partes.push(`${cj} cj`);
  if (u || !cj) partes.push(`${u} u`);
  return (neg ? '−' : '') + partes.join(' + ');
}

export function nombreArchivoBackup(d = new Date(), prefijo = "reparto-backup"): string {
  return `${prefijo}-${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}-${dos(d.getHours())}${dos(d.getMinutes())}.json`;
}

export function diasDesde(iso: string | null): number | null {
  if (!iso) return null;
  const ms = Date.now() - new Date(iso).getTime();
  return Math.floor(ms / 86_400_000);
}

/** Normaliza para buscar sin importar mayúsculas ni acentos. */
export function norm(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');
}
