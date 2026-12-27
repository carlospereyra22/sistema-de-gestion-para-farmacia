import type { Sale } from "./api";

type Medio = Sale["payments"][number]["method"];

export type CobroDeVenta = {
  /** Cada medio una sola vez, con lo que quedó cobrado (sin el vuelto). */
  partes: { method: Medio; amountMinor: bigint }[];
  /** Efectivo entregado por el cliente, si hubo vuelto. */
  recibidoMinor: bigint;
  vueltoMinor: bigint;
};

/**
 * Cómo se cobró una venta registrada (SISTEMA-211). La venta guarda lo que
 * entregó el cliente: lo que pasa del total es vuelto y, como en la API, sólo
 * puede salir del efectivo.
 */
export function cobroDeVenta(
  sale: Pick<Sale, "payments" | "totalMinor">,
): CobroDeVenta {
  const porMedio = new Map<Medio, bigint>();
  let pagado = 0n;
  for (const { method, amountMinor } of sale.payments) {
    const importe = BigInt(amountMinor);
    pagado += importe;
    porMedio.set(method, (porMedio.get(method) ?? 0n) + importe);
  }
  const efectivo = porMedio.get("CASH") ?? 0n;
  const sobra = pagado - BigInt(sale.totalMinor);
  const vuelto = sobra > 0n && sobra <= efectivo ? sobra : 0n;
  if (vuelto) porMedio.set("CASH", efectivo - vuelto);
  return {
    partes: [...porMedio].map(([method, amountMinor]) => ({
      method,
      amountMinor,
    })),
    recibidoMinor: vuelto ? efectivo : 0n,
    vueltoMinor: vuelto,
  };
}
