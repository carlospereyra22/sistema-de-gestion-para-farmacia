/**
 * Cuántas filas dibujar en la tabla de Productos mientras carga (SISTEMA-189):
 * las que tuvo la última vez en esa sucursal, para que no crezca y después se
 * achique. La primera vez, ninguna.
 */
const PREFIJO = "productos-filas:";
export const FILAS_POR_PAGINA = 10;
const vistas = new Map<string, number>();

const enRango = (filas: number) =>
  Number.isInteger(filas) && filas > 0 ? Math.min(filas, FILAS_POR_PAGINA) : 0;

export function filasRecordadas(clave: string): number {
  const vista = vistas.get(clave);
  if (vista !== undefined) return vista;
  try {
    return enRango(Number(window.localStorage.getItem(PREFIJO + clave)));
  } catch {
    return 0;
  }
}

/** ¿Ya se supo alguna vez cuántas eran en esta PC? Cero también es saberlo. */
export function filasSabidas(clave: string): boolean {
  if (vistas.has(clave)) return true;
  try {
    return window.localStorage.getItem(PREFIJO + clave) !== null;
  } catch {
    return false;
  }
}

export function recordarFilas(clave: string, total: number): void {
  const filas = enRango(total);
  if (vistas.get(clave) === filas) return;
  vistas.set(clave, filas);
  try {
    window.localStorage.setItem(PREFIJO + clave, String(filas));
  } catch {
    // Sin almacenamiento: vale mientras no se recargue la página.
  }
}
