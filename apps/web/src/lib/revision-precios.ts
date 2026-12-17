import { formatearPorcentaje, margenSobreCosto } from "./costo-producto";
import type { PrecioParaRevisar, Revision } from "./precios-revisar-api";

// Pestaña "Para revisar" de Listas de precios (SISTEMA-161, de DRO-8). Cada
// renglón trae el precio que mantiene el margen; si se cambia a mano, va "a
// mano". La API vuelve a calcular y guarda.

/** Aumento del costo en texto ("+10 %"). */
export const textoAumento = (bps: number) =>
  `${bps > 0 ? "+" : ""}${formatearPorcentaje(bps)} %`;

/**
 * Pedido para "aplicar" o "dejar el precio" de los renglones elegidos.
 * `montos` son los precios cambiados a mano por renglón.
 */
export function revisionesDe(
  filas: PrecioParaRevisar[],
  ids: string[],
  accion: "APLICAR" | "DEJAR",
  montos: Record<string, string | null>,
): Revision[] {
  const elegidos = new Set(ids);
  return filas
    .filter((f) => elegidos.has(f.id))
    .map((f) => {
      const visto = f.precioGeneralMinor;
      if (accion === "DEJAR")
        return { id: f.id, accion: "DEJAR", expectedGeneralMinor: visto };
      const aMano = montos[f.id];
      if (aMano != null && aMano !== f.propuestoMinor && !f.fraccionado)
        return {
          id: f.id,
          accion: "A_MANO",
          amountMinor: aMano,
          expectedGeneralMinor: visto,
        };
      return { id: f.id, accion: "AJUSTAR", expectedGeneralMinor: visto };
    });
}

/** Precio que queda al aplicar: el cambiado a mano o el que mantiene el margen. */
export const precioNuevo = (
  fila: PrecioParaRevisar,
  montos: Record<string, string | null>,
) => (fila.fraccionado ? null : montos[fila.id]) ?? fila.propuestoMinor;

/** Renglones que no se pueden aplicar: sin precio de venta y sin precio a mano. */
export const sinPrecioNuevo = (
  filas: PrecioParaRevisar[],
  ids: string[],
  montos: Record<string, string | null>,
) => filas.filter((f) => ids.includes(f.id) && precioNuevo(f, montos) == null);

/**
 * Márgenes del renglón (sólo con permiso de costos): el de hoy, el que queda
 * si se deja el precio y el del precio nuevo con el costo nuevo.
 */
export function margenesDe(
  fila: PrecioParaRevisar,
  nuevo: string | null,
): { hoy: string | null; siDeja: string | null; nuevo: string | null } {
  if (fila.anteriorMinor === null || fila.nuevoMinor === null)
    return { hoy: null, siDeja: null, nuevo: null };
  const general =
    fila.precioGeneralMinor === null ? null : BigInt(fila.precioGeneralMinor);
  return {
    hoy:
      general === null
        ? null
        : margenSobreCosto(general, BigInt(fila.anteriorMinor)),
    siDeja:
      general === null
        ? null
        : margenSobreCosto(general, BigInt(fila.nuevoMinor)),
    nuevo:
      nuevo === null
        ? null
        : margenSobreCosto(BigInt(nuevo), BigInt(fila.nuevoMinor)),
  };
}
