import type { ItemAllocation } from "../accounts/item-allocations";

/**
 * Composición de saldos de la cuenta (SISTEMA-124, viene de DRO-18 de la droguería): cada comprobante (remito o
 * venta a cuenta) con lo que debía, lo que se le aplicó (cobros, ajustes,
 * notas de crédito) y lo que queda. Sin fechas, sólo los que tienen saldo;
 * con fechas, suma los que se terminaron de pagar en ese rango.
 */
export type ItemDeCuenta = {
  saleItemId: string;
  saleId: string;
  financedMinor: string;
  pendingMinor: string;
};

export type ComprobanteDeCuenta = {
  saleId: string;
  date: Date | null;
  dueDate: Date | null;
  remitoNumber: string | null;
  orderNumber: number | null;
};

export type AplicacionDeCuenta = {
  movementId: string;
  kind: "COBRO" | "AJUSTE" | "DEVOLUCION";
  receiptNumber: number | null;
  createdAt: Date;
  items: ItemAllocation[];
};

export type FilaDeComposicion = {
  saleId: string;
  date: string | null;
  dueDate: string | null;
  remitoNumber: string | null;
  orderNumber: number | null;
  debitMinor: string;
  pendingMinor: string;
  settledAt: string | null;
  applications: {
    movementId: string;
    kind: AplicacionDeCuenta["kind"];
    receiptNumber: number | null;
    date: string;
    amountMinor: string;
  }[];
};

export function composicionDeSaldos(
  items: ItemDeCuenta[],
  comprobantes: ComprobanteDeCuenta[],
  aplicaciones: AplicacionDeCuenta[],
  rango?: { inicio?: Date; fin?: Date },
): FilaDeComposicion[] {
  const ventaDeItem = new Map(items.map((i) => [i.saleItemId, i.saleId]));
  const filas: FilaDeComposicion[] = [];
  for (const comprobante of comprobantes) {
    const propios = items.filter((i) => i.saleId === comprobante.saleId);
    if (!propios.length) continue;
    const debe = propios.reduce((s, i) => s + BigInt(i.financedMinor), 0n);
    const pendiente = propios.reduce((s, i) => s + BigInt(i.pendingMinor), 0n);
    const aplicadas = aplicaciones
      .map((a) => ({
        ...a,
        monto: a.items
          .filter((i) => ventaDeItem.get(i.saleItemId) === comprobante.saleId)
          .reduce((s, i) => s + BigInt(i.amountMinor), 0n),
      }))
      .filter((a) => a.monto > 0n)
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
    const saldadoEl =
      pendiente === 0n && aplicadas.length
        ? aplicadas[aplicadas.length - 1]!.createdAt
        : null;
    const entra =
      pendiente > 0n ||
      Boolean(
        rango &&
        (rango.inicio || rango.fin) &&
        saldadoEl &&
        (!rango.inicio || saldadoEl >= rango.inicio) &&
        (!rango.fin || saldadoEl <= rango.fin),
      );
    if (!entra) continue;
    filas.push({
      saleId: comprobante.saleId,
      date: comprobante.date?.toISOString() ?? null,
      dueDate: comprobante.dueDate?.toISOString().slice(0, 10) ?? null,
      remitoNumber: comprobante.remitoNumber,
      orderNumber: comprobante.orderNumber,
      debitMinor: debe.toString(),
      pendingMinor: pendiente.toString(),
      settledAt: saldadoEl?.toISOString() ?? null,
      applications: aplicadas.map((a) => ({
        movementId: a.movementId,
        kind: a.kind,
        receiptNumber: a.receiptNumber,
        date: a.createdAt.toISOString(),
        amountMinor: a.monto.toString(),
      })),
    });
  }
  return filas.sort(
    (a, b) =>
      (a.date ?? "").localeCompare(b.date ?? "") ||
      a.saleId.localeCompare(b.saleId),
  );
}
