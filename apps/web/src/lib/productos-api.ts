import { apiFetch as fetch, guardadaEl, SinConexionError } from "./api-fetch";
import type {
  CatalogProduct,
  InventoryCosts,
  PriceList,
  StockLot,
} from "./api";

import type { GrupoDeModelo } from "./modelos";
import { productosDeVenta } from "./productos-de-venta";
import { redondeadorDe } from "./redondeo";
import { getReglasParaVentas } from "./reglas-redondeo-api";

// Productos buscados, filtrados, contados y paginados en el servidor
// (SISTEMA-177). Con 500.000 productos por farmacia la pantalla pide sólo la
// página que muestra y lo de esos productos (lotes, costos, precio de lista).
// Estas respuestas no se guardan en la copia local (`cache-local.ts`): sin
// conexión se busca en lo que ya tiene la PC.

const base = import.meta.env.VITE_API_URL ?? "http://localhost:3000/api/v1";

export type FiltrosDeProductos = {
  texto?: string;
  categoryId?: string;
  laboratoryId?: string;
  estado?: "active" | "inactive";
  stock?: "available" | "out" | "low";
  vencimiento?: string;
  lote?: string;
  conOferta?: boolean;
  marca?: string;
  tipo?: "medicine" | "other";
  referencia?: "linked" | "unlinked";
  imagen?: "with" | "without";
  codigo?: "with" | "without" | "internal" | "package";
  /** Sólo genéricos (Ventas). */
  generico?: boolean;
  /** Alcance y orden de Inventario. */
  inventario?: boolean;
  /** Ventas: un renglón por modelo con talles y colores (SISTEMA-184). */
  agrupar?: boolean;
};

export type StockDeProducto = {
  productId: string;
  fisico: number;
  vendible: number;
};

export type PaginaDeProductos = {
  items: CatalogProduct[];
  stock: StockDeProducto[];
  /** Modelos de los que se encontró más de una combinación. */
  grupos?: GrupoDeModelo[];
  total: number;
  pagina: number;
  porPagina: number;
};

export type MetricasDeProductos = {
  // Activos y archivados de la sucursal (SISTEMA-178); una API anterior no
  // los manda.
  total?: number;
  archivados?: number;
  out: number;
  low: number;
  expiring: number;
  expired: number;
};

async function pedir<T>(
  token: string,
  url: string,
  mensaje: string,
  signal?: AbortSignal,
): Promise<T> {
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
    signal,
  });
  // Al editar sin red se necesita la copia completa, no los nombres
  // que se guardan para los selectores.
  if (
    url.endsWith("/catalog/price-lists?sinPrecios=1") &&
    response.headers instanceof Headers &&
    guardadaEl(response)
  )
    throw new SinConexionError();
  const cuerpo: unknown = await response.json().catch(() => undefined);
  if (!response.ok) {
    const texto =
      cuerpo && typeof cuerpo === "object" && "message" in cuerpo
        ? (cuerpo as { message: unknown }).message
        : undefined;
    throw new Error(typeof texto === "string" ? texto : mensaje);
  }
  return cuerpo as T;
}

/** Parámetros de la búsqueda, sin los vacíos. */
export function parametrosDeBusqueda(
  branchId: string | undefined,
  filtros: FiltrosDeProductos,
  pagina: number,
  porPagina: number,
): URLSearchParams {
  const parametros = new URLSearchParams();
  if (branchId) parametros.set("branchId", branchId);
  const { conOferta, generico, inventario, agrupar, ...resto } = filtros;
  for (const [clave, valor] of Object.entries(resto))
    if (typeof valor === "string" && valor.trim())
      parametros.set(clave, valor.trim());
  if (conOferta) parametros.set("conOferta", "1");
  if (generico) parametros.set("generico", "1");
  if (inventario) parametros.set("orden", "inventario");
  if (agrupar) parametros.set("agrupar", "modelo");
  parametros.set("pagina", String(pagina));
  parametros.set("porPagina", String(porPagina));
  return parametros;
}

const deLaOrganizacion = (org: string) => `${base}/organizations/${org}`;

/** Una ida a la API por página. Sólo la ausencia de la ruta permite
 * recurrir al servidor anterior durante una actualización. */
export async function buscarInventario(
  token: string,
  org: string,
  sucursal: string,
  filtros: Pick<FiltrosDeProductos, "texto" | "stock" | "lote" | "vencimiento">,
  pagina: number,
  signal: AbortSignal,
) {
  const params = new URLSearchParams({ pagina: String(pagina) });
  for (const [nombre, valor] of Object.entries(filtros))
    if (valor?.trim()) params.set(nombre, valor.trim());
  const respuesta = await fetch(
    `${deLaOrganizacion(org)}/branches/${sucursal}/inventory/pagina?${params}`,
    { headers: { Authorization: `Bearer ${token}` }, signal },
  );
  if (respuesta.status === 404) return undefined;
  if (!respuesta.ok) throw new Error("No se pudo consultar el inventario.");
  return (await respuesta.json()) as import("./pagina-inventario").PaginaInventario;
}

export function buscarProductos(
  token: string,
  organizationId: string,
  branchId: string | undefined,
  filtros: FiltrosDeProductos,
  pagina: number,
  porPagina: number,
  signal?: AbortSignal,
) {
  return pedir<PaginaDeProductos>(
    token,
    `${deLaOrganizacion(organizationId)}/catalog/products/buscar?${parametrosDeBusqueda(branchId, filtros, pagina, porPagina)}`,
    "No se pudieron buscar los productos.",
    signal,
  );
}

export function metricasDeProductos(
  token: string,
  organizationId: string,
  branchId: string,
  signal?: AbortSignal,
) {
  return pedir<MetricasDeProductos>(
    token,
    `${deLaOrganizacion(organizationId)}/catalog/products/metricas?${new URLSearchParams({ branchId })}`,
    "No se pudieron contar los productos.",
    signal,
  );
}

export function productosPorIds(
  token: string,
  organizationId: string,
  branchId: string | undefined,
  ids: readonly string[],
  signal?: AbortSignal,
) {
  if (!ids.length) return Promise.resolve([] as CatalogProduct[]);
  const parametros = new URLSearchParams({ ids: ids.join(",") });
  if (branchId) parametros.set("branchId", branchId);
  return pedir<CatalogProduct[]>(
    token,
    `${deLaOrganizacion(organizationId)}/catalog/products/por-ids?${parametros}`,
    "No se pudieron cargar los productos.",
    signal,
  );
}

export async function productoPorCodigo(
  token: string,
  organizationId: string,
  branchId: string | undefined,
  codigo: string,
  signal?: AbortSignal,
) {
  const parametros = new URLSearchParams({ codigo: codigo.trim() });
  if (branchId) parametros.set("branchId", branchId);
  const { producto } = await pedir<{ producto: CatalogProduct | null }>(
    token,
    `${deLaOrganizacion(organizationId)}/catalog/products/por-codigo?${parametros}`,
    "No se pudo buscar el código.",
    signal,
  );
  return producto;
}

/** Lotes con stock de esos productos en la sucursal. */
export function stockDeProductos(
  token: string,
  organizationId: string,
  branchId: string,
  ids: readonly string[],
  signal?: AbortSignal,
) {
  if (!ids.length) return Promise.resolve([] as StockLot[]);
  return pedir<StockLot[]>(
    token,
    `${deLaOrganizacion(organizationId)}/branches/${branchId}/inventory/stock?${new URLSearchParams({ productIds: ids.join(",") })}`,
    "No se pudo cargar el stock.",
    signal,
  );
}

/** Costos de esos productos en la sucursal (sólo con permiso de costos). */
export function costosDeProductos(
  token: string,
  organizationId: string,
  branchId: string,
  ids: readonly string[],
  signal?: AbortSignal,
) {
  return pedir<InventoryCosts>(
    token,
    `${deLaOrganizacion(organizationId)}/branches/${branchId}/inventory/costs?${new URLSearchParams({ productIds: ids.join(",") })}`,
    "No se pudieron cargar los costos.",
    signal,
  );
}

/** Precio con el que se cobra cada uno de esos productos en la lista. */
export async function preciosDeProductos(
  token: string,
  organizationId: string,
  priceListId: string,
  ids: readonly string[],
  signal?: AbortSignal,
) {
  if (!ids.length) return new Map<string, string | null>();
  const { prices } = await pedir<{
    prices: { productId: string; amountMinor: string | null }[];
  }>(
    token,
    `${deLaOrganizacion(organizationId)}/catalog/effective-prices?${new URLSearchParams({ priceListId, productIds: ids.join(",") })}`,
    "No se pudieron cargar los precios de la lista.",
    signal,
  );
  return new Map(prices.map((p) => [p.productId, p.amountMinor]));
}

// --- Listas de precios (SISTEMA-177) ---

export type PaginaDeLista = PaginaDeProductos & {
  /** Precio de cada producto de la página en la lista. */
  precios: { productId: string; amountMinor: string }[];
};

/** Las listas con la cantidad de productos, sin el arreglo de precios. */
export function listasResumidas(token: string, organizationId: string) {
  return pedir<PriceList[]>(
    token,
    `${deLaOrganizacion(organizationId)}/catalog/price-lists?sinPrecios=1`,
    "No se pudieron cargar las listas.",
  );
}

/**
 * Una página de los productos de la lista con su precio; con `fuera`, de
 * los que todavía no están (para agregarlos).
 */
export function productosDeLista(
  token: string,
  organizationId: string,
  priceListId: string,
  filtros: FiltrosDeProductos,
  pagina: number,
  porPagina: number,
  fuera = false,
  signal?: AbortSignal,
) {
  const parametros = parametrosDeBusqueda(
    undefined,
    filtros,
    pagina,
    porPagina,
  );
  if (fuera) parametros.set("fuera", "1");
  return pedir<PaginaDeLista>(
    token,
    `${deLaOrganizacion(organizationId)}/catalog/price-lists/${priceListId}/productos?${parametros}`,
    "No se pudieron cargar los productos de la lista.",
    signal,
  );
}

export type RenglonDelPdf = {
  name: string;
  category: string;
  amountMinor: string;
  generalMinor: string | null;
};

/** Renglones del PDF de la lista, armados por el servidor. */
export function renglonesDelPdf(
  token: string,
  organizationId: string,
  priceListId: string,
) {
  return pedir<RenglonDelPdf[]>(
    token,
    `${deLaOrganizacion(organizationId)}/catalog/price-lists/${priceListId}/exportar`,
    "No se pudo preparar el PDF de la lista.",
  );
}

/** Avisos de stock de la campanita (SISTEMA-177). Se guarda copia para sin conexión. */
export function alertasDeStock(
  token: string,
  organizationId: string,
  branchId: string,
  /** Sin él, cada producto con su mínimo para volver a pedir (SISTEMA-178). */
  minimo?: number,
) {
  const parametros = new URLSearchParams({ branchId });
  if (minimo !== undefined) parametros.set("minimo", String(minimo));
  return pedir<import("./workspace-alerts").AlertasDeStock>(
    token,
    `${deLaOrganizacion(organizationId)}/catalog/products/alertas?${parametros}`,
    "No se pudieron cargar los avisos de stock.",
  );
}

/**
 * Precios con los que se cobra (lista elegida, la del cliente o Precio
 * general) sólo para estos productos (SISTEMA-177): Ventas ya no pide los de
 * todo el catálogo.
 */
export function preciosEfectivosDe(
  token: string,
  organizationId: string,
  consulta: { customerId: string; priceListId: string; ids: readonly string[] },
  signal?: AbortSignal,
) {
  const parametros = new URLSearchParams({
    productIds: consulta.ids.join(","),
  });
  if (consulta.customerId) parametros.set("customerId", consulta.customerId);
  if (consulta.priceListId) parametros.set("priceListId", consulta.priceListId);
  return pedir<{
    listName: string;
    prices: { productId: string; amountMinor: string | null; source: string }[];
  }>(
    token,
    `${deLaOrganizacion(organizationId)}/catalog/effective-prices?${parametros}`,
    "No se pudieron cargar precios.",
    signal,
  );
}

/**
 * Lo mismo, ya redondeado como en Ventas (SISTEMA-184): para encargar un trabajo
 * al precio con el que después se cobra. Sin precio, null.
 */
export async function preciosParaEncargar(
  token: string,
  organizationId: string,
  customerId: string,
  productos: CatalogProduct[],
): Promise<ReadonlyMap<string, string | null>> {
  if (!productos.length) return new Map();
  const [precios, reglas] = await Promise.all([
    preciosEfectivosDe(token, organizationId, {
      customerId,
      priceListId: "",
      ids: productos.map(({ id }) => id),
    }),
    getReglasParaVentas(token, organizationId),
  ]);
  return productosDeVenta(productos, precios, redondeadorDe(reglas)).importes!;
}

/**
 * Candidatos para reconocer los renglones de una factura (SISTEMA-177): por
 * código (también con o sin ceros adelante) y por nombre. Devuelve de más; la
 * importación aplica sobre ellos la regla exacta de siempre.
 */
export async function candidatosParaReconocer(
  token: string,
  organizationId: string,
  branchId: string,
  codigos: readonly string[],
  nombres: readonly string[],
) {
  const response = await fetch(
    `${deLaOrganizacion(organizationId)}/catalog/products/reconocer`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        branchId,
        codigos: codigos.slice(0, 1000),
        nombres: nombres.slice(0, 300),
      }),
    },
  );
  const cuerpo: unknown = await response.json().catch(() => undefined);
  if (!response.ok) throw new Error("No se pudieron reconocer los productos.");
  return cuerpo as CatalogProduct[];
}
