import { DestroyRef, inject, Signal, signal } from '@angular/core';
import { liveQuery } from 'dexie';

/**
 * Convierte una consulta Dexie en un signal que se actualiza solo cuando cambian los datos.
 * Llamar en contexto de inyección (inicializador de campo o constructor).
 */
export function live<T>(query: () => T | Promise<T>, inicial: T): Signal<T> {
  const s = signal<T>(inicial);
  const sub = liveQuery(query).subscribe({
    next: (v) => s.set(v),
    error: (e) => console.error('liveQuery', e),
  });
  inject(DestroyRef).onDestroy(() => sub.unsubscribe());
  return s.asReadonly();
}
