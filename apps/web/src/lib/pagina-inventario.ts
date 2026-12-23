import type { CatalogProduct, StockLot } from "./api";
import {
  emptyInventoryFilters,
  type InventoryFilters,
} from "./inventory-products";
import {
  buscarInventario,
  buscarProductos,
  stockDeProductos,
  type FiltrosDeProductos,
} from "./productos-api";
import { enFondo } from "./pedidos-de-pantalla";

export type PaginaInventario = import("@gestion/contracts").PaginaDeInventario<
  CatalogProduct,
  StockLot
>;
export type InicioInventario = {
  ultima?: {
    filtros: InventoryFilters;
    numero: number;
    pagina: PaginaInventario;
    revision: string;
  };
  /**
   * Los filtros y la página que eligió la persona, aunque la API todavía no
   * haya contestado: al ir a otra pantalla y volver siguen (SISTEMA-194).
   */
  elegido?: { filtros: InventoryFilters; numero: number };
};

/** Con qué filtros y página empieza Inventario al volver. */
export function eleccionDeInventario(inicio: InicioInventario) {
  return {
    filtros:
      inicio.elegido?.filtros ??
      inicio.ultima?.filtros ??
      emptyInventoryFilters,
    numero: inicio.elegido?.numero ?? inicio.ultima?.numero ?? 1,
  };
}

/** Distingue una página de otra: sus filtros y su número. */
export const claveDePagina = (filtros: InventoryFilters, numero: number) =>
  JSON.stringify([filtros, numero]);

/** Sólo se recuerda una página confirmada. Una consulta pendiente no puede
 * asociar los filtros recién escritos con las filas anteriores. */
export function recordarInventario(
  inicio: InicioInventario,
  filtros: InventoryFilters,
  numero: number,
  pagina: PaginaInventario,
  revision: string,
) {
  inicio.ultima = { filtros: { ...filtros }, numero, pagina, revision };
}

export function demoraInventario(
  antes: InventoryFilters | undefined,
  ahora: InventoryFilters,
) {
  return antes && (antes.query !== ahora.query || antes.lot !== ahora.lot)
    ? 200
    : 0;
}

/** Una sola página de diez productos por sesión y sucursal. No se reutiliza
 * como autoridad para el movimiento, que siempre valida la API. */
export async function pedirPaginaInventario(
  token: string,
  org: string,
  sucursal: string,
  filtros: InventoryFilters,
  pagina: number,
  signal: AbortSignal,
  fondo = false,
): Promise<PaginaInventario> {
  const pedir = <T>(tarea: () => Promise<T>) =>
    fondo
      ? enFondo(
          () => {
            signal.throwIfAborted();
            return tarea();
          },
          "inicial",
          "Inventario",
        )
      : tarea();
  const consulta: FiltrosDeProductos = {
    texto: filtros.query,
    lote: filtros.lot,
    vencimiento: filtros.expiry,
    stock:
      filtros.stock === "available" ||
      filtros.stock === "out" ||
      filtros.stock === "low"
        ? filtros.stock
        : undefined,
  };
  const completa = await pedir(() =>
    buscarInventario(token, org, sucursal, consulta, pagina, signal),
  );
  signal.throwIfAborted();
  if (completa) return completa;
  const resultado = await pedir(() =>
    buscarProductos(
      token,
      org,
      sucursal,
      { ...consulta, inventario: true },
      pagina,
      10,
      signal,
    ),
  );
  signal.throwIfAborted();
  const lotes = await pedir(() =>
    stockDeProductos(
      token,
      org,
      sucursal,
      resultado.items.map((p) => p.id),
      signal,
    ),
  );
  return { productos: resultado.items, lotes, total: resultado.total };
}
