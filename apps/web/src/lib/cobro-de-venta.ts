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

/**
 * Lo que se cobró online o con el QR de Mercado Pago y puede volver solo por
 * quien lo cobró al anular; null si se pagó de otra forma (SISTEMA-225). MODO y
 * Payway quedan como tarjeta en la venta: los nombra el servidor.
 */
export function vuelvePorQuienCobro(
  sale: Pick<Sale, "payments" | "totalMinor" | "detallePago">,
): { por: string; amountMinor: bigint } | null {
  const { partes } = cobroDeVenta(sale);
  const de = (medio: Medio) =>
    partes.find(({ method }) => method === medio)?.amountMinor;
  const conMercadoPago = de("MERCADO_PAGO");
  if (conMercadoPago !== undefined)
    return { por: "Mercado Pago", amountMinor: conMercadoPago };
  const por = sale.detallePago?.cobradoPor;
  return por
    ? { por, amountMinor: de("CARD") ?? BigInt(sale.totalMinor) }
    : null;
}
