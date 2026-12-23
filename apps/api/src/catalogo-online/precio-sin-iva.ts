import type { AlicuotaIva } from "@prisma/client";

/** Por cuánto se divide: 100 más la alícuota, en milésimos para no usar decimales. */
const CON_IVA: Record<AlicuotaIva, bigint> = {
  IVA_21: 1210n,
  IVA_10_5: 1105n,
  EXENTO: 1000n,
};

/**
 * "Precio sin impuestos nacionales" (SISTEMA-189): el precio que se muestra sin
 * el IVA que ya trae adentro, redondeado al centavo. Null si el producto no
 * tiene cargada su alícuota: no se adivina.
 */
export function precioSinIva(
  precioMinor: bigint,
  alicuota: AlicuotaIva | null,
): bigint | null {
  if (!alicuota) return null;
  const divisor = CON_IVA[alicuota];
  return (precioMinor * 1000n + divisor / 2n) / divisor;
}
