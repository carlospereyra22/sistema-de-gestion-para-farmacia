import type { Prisma } from "@prisma/client";

import { SALDO_A_FAVOR } from "../accounts/item-allocations";

/**
 * Qué es cada movimiento de la cuenta corriente para "Mi cuenta" del catálogo
 * (SISTEMA-124, viene de DRO-18 de la droguería): compra, pago, devolución o
 * ajuste. Los importes y el saldo no cambian: es sólo la etiqueta. Farmacias
 * no emite remitos, así que una deuda con venta es siempre una compra.
 */
export type TipoDeMovimiento = "VENTA" | "COBRO" | "DEVOLUCION" | "AJUSTE";

/** Ajustes de la cuenta que hace la farmacia (no son pagos del cliente). */
const AJUSTES = new Set(["MANUAL_DEBT_ADJUSTMENT", "PRICE_ADJUSTMENT"]);

const tipoDeImputacion = (allocations: Prisma.JsonValue | null) =>
  allocations &&
  typeof allocations === "object" &&
  !Array.isArray(allocations) &&
  typeof allocations.kind === "string"
    ? allocations.kind
    : null;

/** El movimiento es un ajuste de la farmacia (aumento de deuda o de precio). */
export function esAjusteDeCuenta(allocations: Prisma.JsonValue | null) {
  const tipo = tipoDeImputacion(allocations);
  return tipo !== null && AJUSTES.has(tipo);
}

export function tipoDeMovimiento(movimiento: {
  type: "DEBIT" | "CREDIT";
  saleId: string | null;
  allocations: Prisma.JsonValue | null;
}): TipoDeMovimiento {
  if (esAjusteDeCuenta(movimiento.allocations)) return "AJUSTE";
  if (tipoDeImputacion(movimiento.allocations) === SALDO_A_FAVOR)
    return "DEVOLUCION";
  if (movimiento.type === "DEBIT")
    return movimiento.saleId ? "VENTA" : "AJUSTE";
  return movimiento.saleId ? "DEVOLUCION" : "COBRO";
}
