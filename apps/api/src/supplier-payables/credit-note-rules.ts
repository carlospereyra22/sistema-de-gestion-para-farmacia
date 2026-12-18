/**
 * Notas de crédito de proveedores (SISTEMA-163). El proveedor suele facturar
 * el pedido completo y después manda una nota de crédito por lo que no llegó;
 * también por devoluciones, bonificaciones o diferencias de precio.
 */
export const creditReasons = [
  "MISSING",
  "RETURN",
  "DISCOUNT",
  "PRICE",
  "OTHER",
] as const;
export type CreditReason = (typeof creditReasons)[number];
export const creditStatuses = ["EXPECTED", "RECEIVED"] as const;

export type CreditNoteInput = {
  operationId: string;
  status: (typeof creditStatuses)[number];
  reason: CreditReason;
  appliesToBalance: boolean;
  amountMinor: string;
  /** Saldo que vio la pantalla: si cambió, no se carga (como en los pagos). */
  expectedBalanceMinor: string;
  pointOfSale?: string;
  documentNumber?: string;
  issuedOn?: string;
  notes?: string;
  items?: {
    productId?: string;
    productName: string;
    quantity: number;
    unitCostMinor: string;
  }[];
};

type NotaParaSaldo = {
  status: string;
  voidedAt: Date | null;
  appliesToBalance: boolean;
  amountMinor: bigint;
};

/** Lo que bajan del saldo las notas: sólo las recibidas, vigentes y que descuentan. */
export function creditoAplicado(notas: readonly NotaParaSaldo[]): bigint {
  return notas
    .filter((n) => n.status === "RECEIVED" && !n.voidedAt && n.appliesToBalance)
    .reduce((total, n) => total + n.amountMinor, 0n);
}

/** Lo que todavía se espera que acrediten (las que no llegaron). */
export function creditoEsperado(notas: readonly NotaParaSaldo[]): bigint {
  return notas
    .filter((n) => n.status === "EXPECTED" && !n.voidedAt && n.appliesToBalance)
    .reduce((total, n) => total + n.amountMinor, 0n);
}

/**
 * Descuenta el crédito de los vencimientos que quedan después de los pagos,
 * del más viejo al más nuevo (como un pago): baja primero lo vencido. Nunca
 * deja un vencimiento negativo; lo que sobra se ignora (no debería pasar,
 * porque cargar la nota exige que no supere el saldo).
 */
export function vencimientosConCredito<
  T extends { sequence: number; dueOn: Date | null; balanceMinor: bigint },
>(dues: readonly T[], credito: bigint): T[] {
  let resta = credito;
  const orden = [...dues].sort(
    (a, b) =>
      (a.dueOn?.getTime() ?? Infinity) - (b.dueOn?.getTime() ?? Infinity) ||
      a.sequence - b.sequence,
  );
  const descuento = new Map<T, bigint>();
  for (const due of orden) {
    const parte = resta < due.balanceMinor ? resta : due.balanceMinor;
    if (parte > 0n) {
      descuento.set(due, parte);
      resta -= parte;
    }
  }
  return dues.map((due) => ({
    ...due,
    balanceMinor: due.balanceMinor - (descuento.get(due) ?? 0n),
  }));
}

export type RenglonDeCompra = {
  productId: string;
  orderedQuantity: number;
  receivedQuantity: number;
  cancelledQuantity: number;
  unitCostMinor: bigint;
};

/** Lo que faltó de una compra (lo cancelado), con su valor a costo. */
export function faltantesDeCompra(
  items: readonly RenglonDeCompra[],
  nombre: (productId: string) => string,
) {
  const renglones = items
    .filter((i) => i.cancelledQuantity > 0)
    .map((i) => ({
      productId: i.productId,
      productName: nombre(i.productId),
      quantity: i.cancelledQuantity,
      unitCostMinor: i.unitCostMinor,
      totalMinor: BigInt(i.cancelledQuantity) * i.unitCostMinor,
    }));
  return {
    items: renglones,
    totalMinor: renglones.reduce((total, r) => total + r.totalMinor, 0n),
  };
}

/**
 * ¿La deuda se cargó con los faltantes adentro (el proveedor facturó todo)?
 * Si el importe alcanza lo recibido más lo que faltó, la nota de crédito
 * tiene que bajar el saldo; si se cargó sólo por lo recibido, la nota queda
 * para el control y no lo baja (si no, se descontaría dos veces).
 */
export function deudaIncluyeFaltantes(
  importeDeuda: bigint,
  valorRecibido: bigint,
  faltantes: bigint,
): boolean {
  return faltantes > 0n && importeDeuda >= valorRecibido + faltantes;
}
