import type { CatalogProduct, StockLot } from "./api";
import { minimoFijo, type MinimoDe } from "./stock-minimos";
import {
  filterInventoryOptions,
  inventoryProductOption,
  type InventoryOption,
} from "./inventory-search";
import {
  catalogStockTone,
  catalogStockTotals,
} from "./product-catalog-metrics";
import {
  byLotOrder,
  leadingLot,
  productStockStatus,
  visibleProductLots,
  type ProductStockStatus,
} from "./product-lots";

const PAGE_SIZE = 10;

export type InventoryFilters = {
  query: string;
  lot: string;
  stock: string;
  expiry: string;
};

export const emptyInventoryFilters: InventoryFilters = {
  query: "",
  lot: "",
  stock: "",
  expiry: "",
};

export type InventoryRow = {
  productId: string;
  name: string;
  product?: CatalogProduct;
  // Lotes que dejan ver los filtros, en el orden acordado (byLotOrder).
  lots: StockLot[];
  // Lotes con unidades que los filtros dejan afuera.
  hiddenLots: number;
  physical: number;
  sellable: number;
  leading?: StockLot;
  status: ProductStockStatus;
};

type InventoryEntry = { id: string; name: string; product?: CatalogProduct };

function lotsByProduct(stock: StockLot[]) {
  const groups = new Map<string, StockLot[]>();
  for (const lot of stock) {
    if (lot.quantity <= 0) continue;
    const lista = groups.get(lot.productId);
    if (lista) lista.push(lot);
    else groups.set(lot.productId, [lot]);
  }
  return groups;
}

// Inventario muestra los productos activos y cualquier producto que todavía
// tenga unidades, aunque esté archivado o ya no figure en el catálogo cargado:
// esas unidades existen en la sucursal y no se pueden perder de vista.
function inventoryEntries(
  products: CatalogProduct[],
  lots: Map<string, StockLot[]>,
): InventoryEntry[] {
  return [...recorrerEntradas(products, lots)];
}

function* recorrerEntradas(
  products: CatalogProduct[],
  lots: Map<string, StockLot[]>,
): Generator<InventoryEntry> {
  // Sólo hay que recordar los lotes que todavía no encontramos en el catálogo.
  const pendientes = new Set(lots.keys());
  for (const product of products) {
    const conLotes = pendientes.delete(product.id);
    if (product.active || conLotes)
      yield { id: product.id, name: product.name, product };
  }
  for (const id of pendientes)
    yield { id, name: lots.get(id)![0]!.productName };
}

// Una opción por producto mientras el producto no cambie (SISTEMA-180): con
// 60.000 productos armarlas era la parte más cara de abrir Inventario, y al
// recargar el stock se rehacían todas. La copia del catálogo conserva el mismo
// objeto de los productos que no cambiaron.
const opcionesPorProducto = new WeakMap<CatalogProduct, InventoryOption>();

/** La opción del producto para los selectores de Inventario, armada una vez. */
export function opcionDeProducto(product: CatalogProduct): InventoryOption {
  let opcion = opcionesPorProducto.get(product);
  if (!opcion) {
    opcion = inventoryProductOption(product);
    opcionesPorProducto.set(product, opcion);
  }
  return opcion;
}

function entryOption({ id, name, product }: InventoryEntry): InventoryOption {
  return product
    ? opcionDeProducto(product)
    : { value: id, label: name, detail: "", searchText: name };
}

// Productos para Ajustar y Devolver: sólo los que tienen lotes para elegir.
export function inventoryStockProductOptions(
  products: CatalogProduct[],
  stock: StockLot[],
) {
  const lots = lotsByProduct(stock);
  return inventoryEntries(products, lots)
    .filter(({ id }) => lots.has(id))
    .map(entryOption);
}

function matchesStock(
  filter: string,
  physical: number,
  sellable: number,
  minimo: number,
) {
  if (!filter) return true;
  if (filter === "available") return physical > 0;
  return catalogStockTone(physical, sellable, minimo) === filter;
}

// Mismo orden que localeCompare("es"), pero varias veces más rápido para
// ordenar decenas de miles de filas (SISTEMA-177).
const porNombre = new Intl.Collator("es");

/**
 * Posición de cada producto ordenado por nombre (SISTEMA-180). Ordenar 60.000
 * filas comparando nombres son un millón de comparaciones de texto; así se
 * comparan una vez. El catálogo ya llega ordenado por nombre: basta revisarlo
 * en una pasada. Los nombres iguales quedan en el orden en que llegaron, como
 * con el orden estable de antes.
 */
function* rangoPorNombre(filas: readonly { id: string; name: string }[]) {
  let ordenadas = true;
  for (let i = 1; i < filas.length && ordenadas; i++) {
    if (porNombre.compare(filas[i - 1]!.name, filas[i]!.name) > 0)
      ordenadas = false;
    if (i % 8000 === 0) yield;
  }
  const enOrden = ordenadas
    ? filas
    : [...filas].sort((a, b) => porNombre.compare(a.name, b.name));
  const resultado = new Map<string, number>();
  for (let i = 0; i < enOrden.length; i++) {
    resultado.set(enOrden[i]!.id, i);
    if (i % 8000 === 0) yield;
  }
  return resultado;
}

/**
 * Filas en el orden de la tabla (SISTEMA-180): sólo se ordenan las que tienen
 * lotes; las demás van al final por nombre y casi siempre ya llegan así.
 */
function enOrden(
  filas: InventoryRow[],
  rango: ReadonlyMap<string, number>,
  orden: (left: InventoryRow, right: InventoryRow) => number,
) {
  const conLotes: InventoryRow[] = [];
  const sinLotes: InventoryRow[] = [];
  for (const fila of filas) (fila.leading ? conLotes : sinLotes).push(fila);
  const posicion = (fila: InventoryRow) => rango.get(fila.productId) ?? 0;
  for (let i = 1; i < sinLotes.length; i++)
    if (posicion(sinLotes[i - 1]!) > posicion(sinLotes[i]!)) {
      sinLotes.sort(orden);
      break;
    }
  return [...conLotes.sort(orden), ...sinLotes];
}

/** Orden de la tabla, con el nombre ya resuelto en `rango`. */
function porOrdenDeInventario(rango: ReadonlyMap<string, number>) {
  const porNombreYa = (left: InventoryRow, right: InventoryRow) =>
    (rango.get(left.productId) ?? 0) - (rango.get(right.productId) ?? 0);
  return (left: InventoryRow, right: InventoryRow) => {
    // Sin lotes no hay nada que atender: los productos sin stock van al final.
    if (!left.leading || !right.leading) {
      if (left.leading) return -1;
      if (right.leading) return 1;
      return porNombreYa(left, right);
    }
    return byLotOrder(left.leading, right.leading) || porNombreYa(left, right);
  };
}

/**
 * Lo que no depende de los filtros, armado una vez por cambio de catálogo o de
 * stock (SISTEMA-177): opciones con su texto (la caché de texto normalizado
 * es por opción, así que tienen que ser siempre las mismas), lotes por
 * producto, totales y las filas sin filtrar ya ordenadas. Antes se rehacía
 * todo en cada letra: con 60.000 productos, 350–450 ms por letra.
 */
export type InventarioPreparado = {
  entries: (InventoryEntry & { option: InventoryOption })[];
  options: InventoryOption[];
  groups: Map<string, StockLot[]>;
  totals: ReturnType<typeof catalogStockTotals>;
  /** Filas sin filtros, en el orden de la tabla. */
  base: InventoryRow[];
  now: Date;
  /** Orden de la tabla (nombre resuelto una vez, SISTEMA-180). */
  orden: (left: InventoryRow, right: InventoryRow) => number;
  /** Mínimo de cada producto en la sucursal (SISTEMA-178). */
  minimoDe: MinimoDe;
};

export function prepararInventario(
  products: CatalogProduct[],
  stock: StockLot[],
  now = new Date(),
  minimoDe: MinimoDe = minimoFijo,
): InventarioPreparado {
  const pasos = etapasInventario(products, stock, now, minimoDe);
  let paso = pasos.next();
  while (!paso.done) paso = pasos.next();
  return paso.value;
}

/** Misma preparación para una página del servidor y para la copia completa.
 * Sin red se cede el hilo al navegador entre etapas costosas. */
function* etapasInventario(
  products: CatalogProduct[],
  stock: StockLot[],
  now: Date,
  minimoDe: MinimoDe,
): Generator<void, InventarioPreparado> {
  const groups = lotsByProduct(stock);
  const catalogo = recorrerEntradas(products, groups);
  yield;
  const entries: InventarioPreparado["entries"] = [];
  for (const entry of catalogo) {
    entries.push({ ...entry, option: entryOption(entry) });
    if (entries.length % 4000 === 0) yield;
  }
  yield;
  const totals = catalogStockTotals(stock);
  const rango = yield* rangoPorNombre(entries);
  const orden = porOrdenDeInventario(rango);
  yield;
  const filas: InventoryRow[] = [];
  for (const { id, name, product } of entries) {
    filas.push(
      fila(
        id,
        name,
        product,
        groups,
        totals,
        "",
        "",
        "",
        now,
        minimoDe(product),
      ),
    );
    if (filas.length % 8000 === 0) yield;
  }
  yield;
  const base = enOrden(filas, rango, orden);
  return {
    entries,
    options: entries.map((entry) => entry.option),
    groups,
    totals,
    base,
    now,
    orden,
    minimoDe,
  };
}

export async function prepararInventarioLocal(
  products: CatalogProduct[],
  stock: StockLot[],
  minimoDe: MinimoDe,
  signal: AbortSignal,
  now = new Date(),
) {
  const pasos = etapasInventario(products, stock, now, minimoDe);
  let inicio = performance.now();
  while (true) {
    signal.throwIfAborted();
    const paso = pasos.next();
    if (paso.done) return paso.value;
    if (performance.now() - inicio >= 12) {
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
      inicio = performance.now();
    }
  }
}

const SIN_LOTES: StockLot[] = [];

function fila(
  id: string,
  name: string,
  product: CatalogProduct | undefined,
  groups: Map<string, StockLot[]>,
  totals: ReturnType<typeof catalogStockTotals>,
  stockFilter: string,
  expiry: string,
  lot: string,
  now: Date,
  minimo: number,
): InventoryRow {
  const physical = totals.physical.get(id) ?? 0;
  const sellable = totals.sellable.get(id) ?? 0;
  const allLots = groups.get(id) ?? SIN_LOTES;
  // Dos de cada tres productos no tienen lotes: nada que filtrar ni ordenar.
  const lots = allLots.length
    ? visibleProductLots(allLots, id, expiry, lot, now)
    : SIN_LOTES;
  return {
    productId: id,
    name,
    product,
    lots,
    hiddenLots: allLots.length - lots.length,
    physical,
    sellable,
    leading: lots.length ? leadingLot(lots) : undefined,
    status: productStockStatus(
      product?.active ?? true,
      lots,
      sellable,
      stockFilter,
      minimo,
    ),
  };
}

// Una fila por producto. Sigue los mismos criterios de Productos: Stock mira el
// total del producto; Vencimiento y la búsqueda por lote eligen qué lotes se ven
// y dejan afuera los productos sin ningún lote que los cumpla.
export function filasDeInventario(
  preparado: InventarioPreparado,
  filters: InventoryFilters,
): InventoryRow[] {
  const { base, groups, totals, now, orden, minimoDe } = preparado;
  const filteringLots = Boolean(filters.expiry || filters.lot.trim());
  if (!filters.query.trim() && !filters.stock && !filteringLots) return base;
  const matches = filters.query.trim()
    ? new Set(
        filterInventoryOptions(preparado.options, filters.query).map(
          (option) => option.value,
        ),
      )
    : undefined;
  const candidatas = base.filter(
    (row) =>
      (!matches || matches.has(row.productId)) &&
      matchesStock(
        filters.stock,
        row.physical,
        row.sellable,
        minimoDe(row.product),
      ),
  );
  // Sólo texto: el orden ya es el de la tabla.
  if (!filters.stock && !filteringLots) return candidatas;
  return candidatas
    .flatMap((row) => {
      const nueva = fila(
        row.productId,
        row.name,
        row.product,
        groups,
        totals,
        filters.stock,
        filters.expiry,
        filters.lot,
        now,
        minimoDe(row.product),
      );
      return filteringLots && !nueva.lots.length ? [] : [nueva];
    })
    .sort(orden);
}

export function inventoryRows(
  products: CatalogProduct[],
  stock: StockLot[],
  filters: InventoryFilters,
  now = new Date(),
  minimoDe: MinimoDe = minimoFijo,
): InventoryRow[] {
  return filasDeInventario(
    prepararInventario(products, stock, now, minimoDe),
    filters,
  );
}

// Filtra primero y pagina después; si una actualización deja menos resultados,
// se queda en la última página disponible.
export function inventoryPage(rows: InventoryRow[], page: number) {
  const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const currentPage = Math.max(1, Math.min(page, totalPages));
  return {
    total: rows.length,
    lots: rows.reduce((total, row) => total + row.lots.length, 0),
    totalPages,
    currentPage,
    rows: rows.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE),
  };
}
