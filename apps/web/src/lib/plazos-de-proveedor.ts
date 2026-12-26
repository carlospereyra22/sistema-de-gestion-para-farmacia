import type { PlazoDeProveedor } from "@gestion/contracts";

// Plazos por producto de un proveedor (SISTEMA-204).

export type FilaDePlazo = Omit<PlazoDeProveedor, "dias"> & { dias: string };

/** Los plazos escritos, o qué falta corregir. */
export function leerPlazos(
  filas: readonly FilaDePlazo[],
): { plazos: PlazoDeProveedor[] } | { error: string } {
  const plazos: PlazoDeProveedor[] = [];
  for (const fila of filas) {
    const dias = Number(fila.dias);
    if (!fila.dias.trim() || !Number.isInteger(dias) || dias < 0 || dias > 3650)
      return { error: `Escribí los días de «${fila.nombre}» (de 0 a 3650).` };
    plazos.push({ ...fila, dias });
  }
  return { plazos };
}
