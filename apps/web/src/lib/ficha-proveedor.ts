/** Textos de la ficha del proveedor (SISTEMA-163). La cuenta la hace la API. */
import { formatMoneyMinor } from "./report-format";

export const estadosDeCompra: Record<string, string> = {
  ORDERED: "Pedida",
  PARTIALLY_RECEIVED: "Recibida en parte",
  RECEIVED: "Recibida",
  CANCELLED: "Cancelada",
};

/** "30 días", "Al recibir", "Sin plazo definido" o "Sin cuenta corriente". */
export function plazoHabitual(proveedor: {
  accountEnabled?: boolean | null;
  accountTermDays?: number | null;
}): string {
  if (!proveedor.accountEnabled) return "Sin cuenta corriente";
  if (proveedor.accountTermDays == null) return "Sin plazo definido";
  if (proveedor.accountTermDays === 0) return "Al recibir";
  return `${proveedor.accountTermDays} días`;
}

/** "$ 150.000,00" o "No tiene" (SISTEMA-164). */
export function compraMinimaTexto(proveedor: {
  minimumPurchaseMinor?: string | null;
}): string {
  return proveedor.minimumPurchaseMinor
    ? formatMoneyMinor(proveedor.minimumPurchaseMinor)
    : "No tiene";
}

/**
 * Cómo cambió el costo en el año: "subió 12 %", "bajó 5 %", "sin cambios", o
 * null si se compró una sola vez (no hay con qué comparar).
 */
export function cambioDeCosto(porcentaje: number | null) {
  if (porcentaje === null) return null;
  if (porcentaje === 0) return { texto: "sin cambios", tono: "igual" as const };
  return porcentaje > 0
    ? { texto: `subió ${porcentaje} %`, tono: "sube" as const }
    : { texto: `bajó ${Math.abs(porcentaje)} %`, tono: "baja" as const };
}

/** "0003-00001234" o "Sin número". */
export function numeroDeComprobante(
  puntoDeVenta: string | null,
  numero: string | null,
): string {
  if (!numero) return "Sin número";
  return puntoDeVenta ? `${puntoDeVenta}-${numero}` : numero;
}

export type FiltroDeMovimientos = "todo" | "compras" | "pagos";

/**
 * Compras y pagos en una sola lista, lo más nuevo primero. En un empate de
 * fecha, la compra va antes que el pago.
 */
export function movimientosDelProveedor<
  C extends { createdAt: string },
  P extends { paidOn: string },
>(compras: C[], pagos: P[], filtro: FiltroDeMovimientos) {
  const lista = [
    ...(filtro === "pagos"
      ? []
      : compras.map((compra) => ({
          tipo: "compra" as const,
          fecha: compra.createdAt.slice(0, 10),
          compra,
        }))),
    ...(filtro === "compras"
      ? []
      : pagos.map((pago) => ({
          tipo: "pago" as const,
          fecha: pago.paidOn.slice(0, 10),
          pago,
        }))),
  ];
  return lista.sort(
    (a, b) =>
      b.fecha.localeCompare(a.fecha) ||
      (a.tipo === b.tipo ? 0 : a.tipo === "compra" ? -1 : 1),
  );
}
