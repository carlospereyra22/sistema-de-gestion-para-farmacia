/**
 * El primer vencimiento que todavía vale: hoy en Argentina, como se guarda
 * `expiresAt` (el día, a medianoche UTC). Un lote vale hasta terminar el día
 * que dice el envase. Compararlo con la hora lo vencía a las 21 del día anterior
 * en Ventas y no en Preventa ni en Reportes (SISTEMA-215): todos usan ésta.
 */
export const valeDesde = (ahora = new Date()) =>
  new Date(
    new Date(ahora.getTime() - 3 * 3_600_000).toISOString().slice(0, 10),
  );

export function stockAvailability(
  lot: { quantity: number; expiresAt: Date | null },
  now = new Date(),
) {
  const hoy = valeDesde(now);
  const expired = lot.expiresAt !== null && lot.expiresAt < hoy;
  const expiringSoon =
    !expired &&
    lot.expiresAt !== null &&
    lot.expiresAt.getTime() <= hoy.getTime() + 90 * 86400000;
  return {
    sellableQuantity: expired ? 0 : lot.quantity,
    expiredQuantity: expired ? lot.quantity : 0,
    expiryStatus: expired
      ? ("EXPIRED" as const)
      : expiringSoon
        ? ("EXPIRING_SOON" as const)
        : ("AVAILABLE" as const),
  };
}
