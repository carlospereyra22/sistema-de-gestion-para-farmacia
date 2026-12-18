import type { CreditReason, Invoice } from "./api";

/**
 * Notas de crédito de proveedores (SISTEMA-163): con qué arranca el
 * formulario. El servidor vuelve a validar todo (saldo, fechas, permisos).
 */
export type BorradorNota = {
  reason: CreditReason;
  amountMinor: string;
  appliesToBalance: boolean;
  items: {
    productId?: string;
    productName: string;
    quantity: number;
    unitCostMinor: string;
  }[];
};

/** Si hay faltantes sin nota, arranca por ellos; si no, una nota cualquiera. */
export function notaInicial(invoice: Invoice): BorradorNota {
  const faltantes = invoice.faltantes;
  if (faltantes && !faltantes.nota)
    return {
      reason: "MISSING",
      amountMinor: faltantes.totalMinor,
      appliesToBalance: faltantes.incluidosEnLaDeuda,
      items: faltantes.items.map((item) => ({
        productId: item.productId,
        productName: [item.name, item.presentation].filter(Boolean).join(" "),
        quantity: item.quantity,
        unitCostMinor: item.unitCostMinor,
      })),
    };
  return {
    reason: "RETURN",
    amountMinor: "",
    appliesToBalance: true,
    items: [],
  };
}

/**
 * Por qué la nota baja (o no) el saldo, en palabras de la farmacia. Si la
 * deuda se cargó sólo por lo recibido, descontar los faltantes los restaría
 * dos veces.
 */
export function explicacionDelDescuento(
  invoice: Invoice,
  reason: CreditReason,
  descuenta: boolean,
): string {
  const faltantes = invoice.faltantes;
  if (reason === "MISSING" && faltantes && !faltantes.incluidosEnLaDeuda)
    return descuenta
      ? "Ojo: la deuda se cargó por lo recibido, sin los faltantes. Si la nota descuenta, se restarían dos veces."
      : "La deuda ya está por lo recibido: la nota queda registrada para el control y no cambia el saldo.";
  return descuenta
    ? "Cuando la tengas cargada, baja el saldo de esta deuda."
    : "Queda registrada para el control y no cambia el saldo.";
}

/** Lo que falta para pagar: el saldo menos las notas que todavía se esperan. */
export function saldoDescontandoEsperadas(invoice: Invoice): bigint {
  const saldo = BigInt(invoice.balanceMinor);
  const esperado = BigInt(invoice.expectedCreditMinor ?? "0");
  return saldo > esperado ? saldo - esperado : 0n;
}
