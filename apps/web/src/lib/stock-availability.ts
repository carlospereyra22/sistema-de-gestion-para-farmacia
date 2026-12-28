type Lot = {
  quantity: number;
  expiresAt: string | null;
  sellableQuantity?: number;
  expiredQuantity?: number;
  expiryStatus?: "EXPIRED" | "EXPIRING_SOON" | "AVAILABLE";
};

/**
 * Hoy en Argentina, como viaja `expiresAt`. Igual que `valeDesde` de la API
 * (SISTEMA-215): un lote vale hasta terminar el día que dice el envase.
 */
export const hoyParaVencer = (ahora = Date.now()) =>
  new Date(ahora - 3 * 3_600_000).toISOString().slice(0, 10);

// Older responses and state retained during hot reload may lack availability fields.
export function withStockAvailability<T extends Lot>(lot: T, now = Date.now()) {
  const hoy = Date.parse(hoyParaVencer(now));
  const expires = lot.expiresAt ? new Date(lot.expiresAt).getTime() : null;
  const expired = expires !== null && expires < hoy;
  const status = expired
    ? "EXPIRED"
    : expires !== null && expires <= hoy + 90 * 86400000
      ? "EXPIRING_SOON"
      : "AVAILABLE";
  return {
    ...lot,
    sellableQuantity: lot.sellableQuantity ?? (expired ? 0 : lot.quantity),
    expiredQuantity: lot.expiredQuantity ?? (expired ? lot.quantity : 0),
    expiryStatus: lot.expiryStatus ?? status,
  };
}
