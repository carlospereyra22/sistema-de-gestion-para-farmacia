/**
 * Cómo se muestra un renglón vendido en el ticket y la factura (SISTEMA-184).
 * Una rebaja de la cajera se ve como descuento sobre el precio de lista; un
 * aumento nunca se informa: sólo el precio final. Lo cobrado es el mismo.
 */
export function renglonImpreso(item: {
  quantity: number;
  unitPriceMinor: bigint;
  discountMinor: bigint;
  listUnitPriceMinor?: bigint | null;
}): { unitPriceMinor: bigint; discountMinor: bigint } {
  const lista = item.listUnitPriceMinor;
  if (lista == null || lista <= item.unitPriceMinor)
    return {
      unitPriceMinor: item.unitPriceMinor,
      discountMinor: item.discountMinor,
    };
  return {
    unitPriceMinor: lista,
    discountMinor:
      item.discountMinor +
      (lista - item.unitPriceMinor) * BigInt(item.quantity),
  };
}
