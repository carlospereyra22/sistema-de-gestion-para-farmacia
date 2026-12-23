import type { ImportRow } from "./purchase-excel";

/**
 * Los renglones de una factura importada que se tildan solos: los que ya tienen
 * producto y cantidad. Con conexión los productos llegan después de abrir el
 * archivo, así que cada uno se tilda la primera vez que se reconoce; si después
 * la persona lo destilda, no se vuelve a tildar (SISTEMA-194).
 */
export function porTildar(
  renglones: readonly Pick<ImportRow, "rowNumber" | "productId" | "quantity">[],
  yaTildados: ReadonlySet<number>,
): number[] {
  return renglones
    .filter((r) => r.productId && r.quantity && !yaTildados.has(r.rowNumber))
    .map((r) => r.rowNumber);
}
