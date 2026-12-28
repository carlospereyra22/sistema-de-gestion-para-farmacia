// Una clave por operación (SISTEMA-216): si el servidor guardó un ingreso de
// stock y la respuesta se perdió, la PC no se entera y lo vuelve a mandar, sola
// (la bandeja sin conexión) o porque la persona toca «Guardar» otra vez. Con la
// misma clave el servidor lo reconoce y no lo aplica dos veces.

/** Pasado este rato, la misma carga ya no es un reintento: es otra. */
export const VALE_COMO_REINTENTO_MS = 10 * 60_000;

const sinConfirmar = new Map<string, { clave: string; hasta: number }>();

/**
 * Hace la operación con su clave. Si falla (no se sabe si llegó), la clave
 * queda para el reintento de **esa misma** operación con esos mismos datos;
 * cuando sale bien se descarta, así cargar dos veces lo mismo a propósito sigue
 * siendo dos operaciones.
 */
export async function conClaveDeOperacion<T>(
  operacion: unknown,
  hacer: (clave: string) => Promise<T>,
  ahora: () => number = Date.now,
): Promise<T> {
  for (const [firma, { hasta }] of sinConfirmar)
    if (hasta <= ahora()) sinConfirmar.delete(firma);
  const firma = JSON.stringify(operacion);
  const clave = sinConfirmar.get(firma)?.clave ?? crypto.randomUUID();
  sinConfirmar.set(firma, { clave, hasta: ahora() + VALE_COMO_REINTENTO_MS });
  const resultado = await hacer(clave);
  sinConfirmar.delete(firma);
  return resultado;
}
