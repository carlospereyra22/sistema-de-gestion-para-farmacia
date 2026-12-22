import type { StockLot } from "./api";
import {
  buscarProductos,
  preciosEfectivosDe,
  stockDeProductos,
} from "./productos-api";
import { productosDeVenta } from "./productos-de-venta";
import { withStockAvailability } from "./stock-availability";
import { RESULTADOS_DE_VENTA } from "./use-productos-paginados";
import type { MemoriaDePantallas } from "./memoria-de-pantallas";

export function stockDeVenta(
  stock: readonly StockLot[],
  pendientesLocales: ReadonlyMap<string, number>,
) {
  const totals = new Map<string, { available: number; expired: number }>();
  for (const lot of stock) {
    const current = totals.get(lot.productId) ?? { available: 0, expired: 0 };
    const lotStock = withStockAvailability(lot);
    totals.set(lot.productId, {
      available: current.available + lotStock.sellableQuantity,
      expired: current.expired + lotStock.expiredQuantity,
    });
  }
  for (const [productId, cantidad] of pendientesLocales) {
    // Lo recibido sin enviar (compras o transferencias) suma aunque el
    // producto todavía no tenga lotes en la sucursal.
    const current = totals.get(productId) ?? { available: 0, expired: 0 };
    totals.set(productId, {
      ...current,
      available: Math.max(0, current.available - cantidad),
    });
  }
  return totals;
}

// Sólo la primera página del mostrador sin cliente ni lista elegidos. Estas
// filas nunca entran al catálogo de trabajo que habilita agregar al carrito.
export async function prepararMostrador(
  token: string,
  organizationId: string,
  branchId: string,
  memoria: MemoriaDePantallas,
  vigente: () => boolean,
) {
  if (memoria.ventas || memoria.mostrador || !vigente()) return;
  const pagina = await buscarProductos(
    token,
    organizationId,
    branchId,
    { stock: "available" },
    1,
    RESULTADOS_DE_VENTA,
  );
  if (!pagina.items.length || !vigente() || memoria.ventas) return;
  const ids = pagina.items.map((p) => p.id);
  const [lotes, precios] = await Promise.all([
    stockDeProductos(token, organizationId, branchId, ids),
    preciosEfectivosDe(token, organizationId, {
      customerId: "",
      priceListId: "",
      ids,
    }),
  ]);
  if (vigente() && !memoria.ventas)
    memoria.mostrador = {
      productos: productosDeVenta(pagina.items, precios).productos,
      lotes,
    };
}
