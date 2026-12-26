// Aumento propio sobre el PVP (SISTEMA-205): el precio de venta de un producto
// vinculado se mueve en la misma proporción que su PVP. Se guardan el precio y
// el PVP que se vieron al ponerlo, no un porcentaje redondeado; el % que se
// muestra sale siempre de esos dos importes. Todo en centavos.

import { formatearPorcentaje } from "./costo-producto";

const MAXIMO_BPS = 999_999;

/** "12,5" → 1250 y "-5" → -500; null si no es un % o deja el precio en cero. */
export function aumentoABps(texto: string): number | null {
  const limpio = texto.trim().replace(",", ".");
  if (!/^[+-]?\d{1,4}(\.\d{0,2})?$/.test(limpio)) return null;
  const bps = Math.round(Number(limpio) * 100);
  return bps <= -10_000 || bps > MAXIMO_BPS ? null : bps;
}

/** El PVP con ese aumento, redondeado al centavo. */
export function precioDesdeAumento(pvpMinor: bigint, bps: number): bigint {
  return (pvpMinor * BigInt(10_000 + bps) + 5_000n) / 10_000n;
}

/** Cuánto más (o menos) que el PVP es ese precio, como "6,29" o "-5". */
export function aumentoSobrePvp(
  precioMinor: bigint | null,
  pvpMinor: bigint | null,
): string | null {
  if (precioMinor === null || pvpMinor === null || pvpMinor <= 0n) return null;
  return formatearPorcentaje(
    Math.round((Number(precioMinor - pvpMinor) / Number(pvpMinor)) * 10_000),
  );
}

type PrecioGuardado = {
  priceManual?: boolean;
  aumentoPvpMinor?: string | null;
  prices: readonly { amountMinor: string }[];
};

/**
 * Lo que se manda al guardar un producto que sigue al PVP. Sin cambios de
 * precio no se manda nada: el PVP pudo moverse mientras la ficha estaba
 * abierta y no hay que volver al precio de antes.
 */
export function precioQueSigueAlPvp({
  precioMinor,
  pvpMinor,
  antes,
  cambioLaReferencia,
}: {
  precioMinor: bigint | null;
  pvpMinor: bigint;
  /** El producto como estaba; null si es nuevo. */
  antes: PrecioGuardado | null;
  cambioLaReferencia: boolean;
}): { priceMinor?: number; aumentoPvpMinor?: number | null } {
  if (precioMinor === null) return {};
  const guardado = antes?.prices[0]?.amountMinor;
  const sinCambios =
    antes !== null &&
    !antes.priceManual &&
    !cambioLaReferencia &&
    guardado === String(precioMinor) &&
    // Sin aumento guardado, un precio distinto del PVP no lo seguiría.
    (antes.aumentoPvpMinor != null || precioMinor === pvpMinor);
  if (sinCambios) return {};
  return {
    priceMinor: Number(precioMinor),
    aumentoPvpMinor: precioMinor === pvpMinor ? null : Number(pvpMinor),
  };
}

/** Listas de precios: cuántos van a seguir al PVP con su % nuevo. */
export const textoSiguenAlPvp = (cantidad: number) =>
  cantidad === 1
    ? "1 producto con PVP lo sigue acompañando: cuando el PVP cambie, su precio cambia en la misma proporción."
    : `${cantidad.toLocaleString("es-AR")} productos con PVP lo siguen acompañando: cuando el PVP cambie, su precio cambia en la misma proporción.`;

export const textoQuedanAMano = (cantidad: number) =>
  cantidad === 1
    ? "1 producto queda con precio a mano: deja de actualizarse solo."
    : `${cantidad.toLocaleString("es-AR")} productos quedan con precio a mano: dejan de actualizarse solos.`;
