import type { CatalogProduct, StockLot } from "./api";
import { stockDeVenta } from "./primera-venta";
import { buscarProductos, preciosEfectivosDe } from "./productos-api";
import { filtrarVentaPorTandas } from "./sale-catalog";

// Buscador de Inicio para empresas sin el módulo Medicamentos (SISTEMA-184):
// busca en los productos propios, con el precio y el stock de la sucursal.

export const RESULTADOS_DE_INICIO = 8;
export const MINIMO_PARA_BUSCAR = 2;

export type ProductoDeInicio = {
  producto: CatalogProduct;
  /** Con lo que se cobra sin cliente ni lista elegidos; null: sin precio. */
  precioMinor: string | null;
  /** Lo que se puede vender: sin lo vencido. */
  disponible: number;
};

export type ResultadoDeInicio = { filas: ProductoDeInicio[]; total: number };

/** Con conexión: una página buscada por el servidor y sus precios. */
export async function buscarParaInicio(
  token: string,
  organizationId: string,
  branchId: string,
  texto: string,
  signal: AbortSignal,
): Promise<ResultadoDeInicio> {
  const pagina = await buscarProductos(
    token,
    organizationId,
    branchId,
    { texto, estado: "active" },
    1,
    RESULTADOS_DE_INICIO,
    signal,
  );
  const ids = pagina.items.map(({ id }) => id);
  if (!ids.length) return { filas: [], total: pagina.total };
  const { prices } = await preciosEfectivosDe(
    token,
    organizationId,
    { customerId: "", priceListId: "", ids },
    signal,
  );
  const precios = new Map(prices.map((p) => [p.productId, p.amountMinor]));
  const stock = new Map(pagina.stock.map((s) => [s.productId, s.vendible]));
  return {
    filas: pagina.items.map((producto) => {
      const precioMinor = precios.get(producto.id) ?? null;
      return {
        // La ficha muestra el mismo precio que la fila.
        producto: {
          ...producto,
          prices: precioMinor === null ? [] : [{ amountMinor: precioMinor }],
        },
        precioMinor,
        disponible: stock.get(producto.id) ?? 0,
      };
    }),
    total: pagina.total,
  };
}

/** Sin conexión: el catálogo y el stock guardados en la PC, precio general. */
export async function buscarParaInicioEnLaPc(
  productos: readonly CatalogProduct[],
  stock: readonly StockLot[],
  texto: string,
  signal: AbortSignal,
): Promise<ResultadoDeInicio> {
  const encontrados = await filtrarVentaPorTandas(
    productos,
    () => ({ available: 0, expired: 0 }),
    { query: texto, categoryId: "", inStockOnly: false, genericOnly: false },
    signal,
  );
  const visibles = encontrados.slice(0, RESULTADOS_DE_INICIO);
  const ids = new Set(visibles.map(({ id }) => id));
  const disponible = stockDeVenta(
    stock.filter((lote) => ids.has(lote.productId)),
    new Map(),
  );
  return {
    filas: visibles.map((producto) => ({
      producto,
      precioMinor: producto.prices[0]?.amountMinor ?? null,
      disponible: disponible.get(producto.id)?.available ?? 0,
    })),
    total: encontrados.length,
  };
}
