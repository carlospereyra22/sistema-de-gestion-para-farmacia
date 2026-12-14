export type CashMovementCategory =
  | "SALE_CHANGE"
  | "SALE_CHANGE_REVERSAL"
  | "ACCOUNT_COLLECTION"
  | "PENDING_ASSIGNMENT"
  | "PENDING_REVERSAL"
  | "CREDIT_NOTE"
  | "SUPPLIER_PAYMENT"
  | "SUPPLIER_PAYMENT_REVERSAL"
  | "TREASURY"
  | "MANUAL";

const uuid = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";

// El origen sólo queda en el concepto. Se exige el UUID del comprobante para que
// un motivo manual parecido no se confunda con un movimiento automático.
const patterns: [Exclude<CashMovementCategory, "MANUAL">, RegExp][] = [
  ["SALE_CHANGE", new RegExp(`^(Vuelto de venta|Change for sale) ${uuid}$`)],
  [
    "SALE_CHANGE_REVERSAL",
    new RegExp(`^Anulación de vuelto · Venta ${uuid}: `),
  ],
  [
    "ACCOUNT_COLLECTION",
    new RegExp(`^Cobro cuenta corriente · .* · Recibo ${uuid}$`),
  ],
  [
    "PENDING_ASSIGNMENT",
    new RegExp(`^Asignación de cobro sin caja · (Venta|Recibo) ${uuid} · `),
  ],
  [
    "PENDING_REVERSAL",
    new RegExp(`^Anulación de cobro asignado · Venta ${uuid}: `),
  ],
  ["CREDIT_NOTE", new RegExp(`^Nota de crédito ${uuid}: `)],
  // Finanzas (SISTEMA-151): pagos a proveedores desde una caja y operaciones de
  // Tesorería (transferencias, ingresos y egresos) sobre una caja abierta.
  ["SUPPLIER_PAYMENT", new RegExp(`^Pago a proveedor · .* · Pago ${uuid}$`)],
  [
    "SUPPLIER_PAYMENT_REVERSAL",
    new RegExp(`^Anulación de pago a proveedor · Pago ${uuid}: `),
  ],
  ["TREASURY", new RegExp(`^Tesorería · .* · Operación ${uuid}$`)],
];

/** Concepto del egreso de caja de un pago a proveedor. */
export const conceptoPagoProveedor = (proveedor: string, pagoId: string) =>
  `Pago a proveedor · ${proveedor.slice(0, 120)} · Pago ${pagoId}`;

/** Concepto del reingreso a caja al anular un pago a proveedor. */
export const conceptoAnulacionPagoProveedor = (
  pagoId: string,
  motivo: string,
) => `Anulación de pago a proveedor · Pago ${pagoId}: ${motivo}`;

/** Concepto de una operación de Tesorería sobre una caja abierta. */
export const conceptoTesoreria = (descripcion: string, operacionId: string) =>
  `Tesorería · ${descripcion.slice(0, 160)} · Operación ${operacionId}`;

export function cashMovementCategory(reason: string): CashMovementCategory {
  return patterns.find(([, pattern]) => pattern.test(reason))?.[0] ?? "MANUAL";
}

/** Vuelto entregado y no revertido: lo que hay que descontar de lo cobrado. */
export function saleChangeMinor(
  movements: { reason: string; amountMinor: bigint }[],
): bigint {
  return movements.reduce((sum, movement) => {
    const category = cashMovementCategory(movement.reason);
    if (category === "SALE_CHANGE") return sum + movement.amountMinor;
    if (category === "SALE_CHANGE_REVERSAL") return sum - movement.amountMinor;
    return sum;
  }, 0n);
}

export function formatCashMinor(value: bigint): string {
  const amount = value < 0n ? -value : value;
  const cents = String(amount % 100n).padStart(2, "0");
  const pesos = String(amount / 100n).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${value < 0n ? "-" : ""}$ ${pesos},${cents}`;
}
