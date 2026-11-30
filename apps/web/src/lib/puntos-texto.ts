import type { MovimientoPuntos } from "./puntos-api";

/** Textos de los puntos en Ventas, cobros y la ficha del cliente (SISTEMA-129). */

/** "Sumó 120 puntos · Usó 50 · Saldo: 1.250 puntos" (SISTEMA-129). */
export function textoPuntosVenta(points: {
  earned: number;
  redeemed?: number;
  balance: number;
}): string {
  const partes: string[] = [];
  if (points.earned > 0)
    partes.push(
      `Sumó ${points.earned.toLocaleString("es-AR")} ${points.earned === 1 ? "punto" : "puntos"}`,
    );
  if (points.redeemed)
    partes.push(`Usó ${points.redeemed.toLocaleString("es-AR")}`);
  partes.push(
    `Saldo: ${points.balance.toLocaleString("es-AR")} ${Math.abs(points.balance) === 1 ? "punto" : "puntos"}`,
  );
  return partes.join(" · ");
}

/** Detalle de un movimiento en pocas palabras. */
export function detalleMovimiento(movimiento: MovimientoPuntos): string {
  const partes: string[] = [];
  if (movimiento.saleId)
    partes.push(`Venta #${movimiento.saleId.slice(0, 8).toUpperCase()}`);
  else if (movimiento.accountMovementId)
    partes.push("Cobro de cuenta corriente");
  if (movimiento.channel === "CATALOG") partes.push("Catálogo online");
  if (movimiento.branchName) partes.push(movimiento.branchName);
  if (movimiento.type === "ADJUSTMENT" && movimiento.note)
    partes.push(movimiento.note);
  return partes.join(" · ");
}
