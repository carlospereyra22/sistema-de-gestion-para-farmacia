/**
 * La tanda siguiente de una fila que pasa de a una pantalla (SISTEMA-189).
 * La última puede ser más corta: la fila llega justo al final. Después de la
 * última, `vuelta`: sigue para el mismo lado hasta el comienzo otra vez, que
 * queda en el lugar `total`. Null si entran todas. `paso`: cuántas avanza; sin
 * el dato, la pantalla entera.
 */
export function tandaSiguiente(
  indice: number,
  visibles: number,
  total: number,
  paso = visibles,
): { indice: number; vuelta: boolean } | null {
  const ultimo = total - visibles;
  if (visibles < 1 || ultimo <= 0) return null;
  return indice >= ultimo
    ? { indice: total, vuelta: true }
    : { indice: Math.min(indice + paso, ultimo), vuelta: false };
}

/** Cuántas entran enteras: `paso` es de una tarjeta a la siguiente. */
export const cuantasEntran = (ancho: number, paso: number, espacio: number) =>
  paso > 0 ? Math.max(1, Math.floor((ancho + espacio + 4) / paso)) : 1;
