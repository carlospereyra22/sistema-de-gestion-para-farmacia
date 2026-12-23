import { BadRequestException } from "@nestjs/common";

export function saleUnitPrice(
  base: bigint,
  requested: number | undefined,
  expected?: string,
): bigint {
  if (requested === undefined) return base;
  if (expected !== base.toString())
    throw new BadRequestException(
      "El precio cambió. Actualizá los precios y revisá el descuento antes de confirmar.",
    );
  // Puede quedar por encima de la lista (SISTEMA-184): lo decide el permiso
  // SALE_PRICE_OVERRIDE, que se revisa antes de registrar la venta.
  if (!Number.isSafeInteger(requested) || requested < 0)
    throw new BadRequestException("El precio especial no es válido.");
  return BigInt(requested);
}

/** Aumento general repartido por unidad (SISTEMA-184), en centavos. */
export function recargoPorUnidad(recargo: number | undefined): bigint {
  if (recargo === undefined) return 0n;
  if (!Number.isSafeInteger(recargo) || recargo < 0)
    throw new BadRequestException("El aumento de la venta no es válido.");
  return BigInt(recargo);
}
