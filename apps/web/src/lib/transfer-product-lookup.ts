import { opcionDeProducto } from "./inventory-products";
import type { InventoryOption } from "./inventory-search";
import type { CatalogProduct, StockLot } from "./api";

export function findTransferProductsByBarcode(
  products: CatalogProduct[],
  stock: StockLot[],
  barcode: string,
): CatalogProduct[] {
  const code = barcode.trim().toUpperCase();
  if (!code) return [];

  const inStock = new Set(
    stock.filter((lot) => lot.quantity > 0).map((lot) => lot.productId),
  );
  return products.filter(
    (product) =>
      inStock.has(product.id) &&
      product.barcodes.some(
        (candidate) => candidate.code.trim().toUpperCase() === code,
      ),
  );
}

export function singleAvailableTransferLotId(
  stock: StockLot[],
  productId: string,
): string {
  if (!productId) return "";
  const matches = stock.filter(
    (lot) => lot.productId === productId && lot.quantity > 0,
  );
  return matches.length === 1 ? matches[0].id : "";
}

/** El catálogo local puede ser mucho mayor que el stock. Preparar sólo los
 * productos que tienen unidades, sin bloquear el primer dibujo ni cada lectura. */
export async function prepararTransferenciaLocal(
  productos: readonly CatalogProduct[],
  lotes: readonly StockLot[],
  signal: AbortSignal,
) {
  const opciones: InventoryOption[] = [];
  const porCodigo = new Map<string, CatalogProduct[]>();
  const conStock = new Set<string>();
  signal.throwIfAborted();
  for (const lote of lotes) if (lote.quantity > 0) conStock.add(lote.productId);
  let inicio = performance.now();
  if (conStock.size)
    for (let i = 0; i < productos.length; i++) {
      if (i % 1000 === 0 && performance.now() - inicio >= 8) {
        await new Promise<void>((listo) => setTimeout(listo, 0));
        signal.throwIfAborted();
        inicio = performance.now();
      }
      const producto = productos[i]!;
      if (!conStock.has(producto.id)) continue;
      opciones.push(opcionDeProducto(producto));
      for (const { code } of producto.barcodes) {
        const clave = code.trim().toUpperCase();
        if (!clave) continue;
        const coincidencias = porCodigo.get(clave);
        if (!coincidencias) porCodigo.set(clave, [producto]);
        else if (coincidencias.at(-1) !== producto)
          coincidencias.push(producto);
      }
    }
  return { opciones, porCodigo };
}
