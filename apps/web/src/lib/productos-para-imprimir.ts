import type { CatalogProduct } from "./api";
import {
  buscarProductos,
  type FiltrosDeProductos,
  type PaginaDeProductos,
} from "./productos-api";
import type { RenglonDeCotizacion } from "./pedido-cotizacion";

/**
 * Qué productos se imprimen en el pedido de cotización (SISTEMA-178): los sin
 * stock, los que se están quedando sin stock o lo que se ve con los filtros de
 * la pantalla; en la ventana se prenden varias y se suman (`unirRenglones`). Con conexión los pide el servidor (con 500.000
 * productos no están todos en la PC); sin conexión se toman de la PC.
 */
export type FuenteDeImpresion = "out" | "low" | "vista";

/** Lo que se achica desde la ventana (SISTEMA-184): vale para todas las opciones. */
export type FiltroDeImpresion = {
  categoryId: string;
  /** Vacío: medicamentos y lo demás. */
  tipo: "" | "medicine" | "other";
};
export const SIN_FILTRO: FiltroDeImpresion = { categoryId: "", tipo: "" };

/** Unas 20 hojas A4: más que eso no sirve para pedir cotización. */
export const MAXIMO_A_IMPRIMIR = 500;
const POR_PAGINA = 100;

export function renglonDeProducto(
  producto: CatalogProduct,
  stock: number | null,
): RenglonDeCotizacion {
  const codigo =
    producto.barcodes.find((b) => b.primary)?.code ??
    producto.barcodes[0]?.code ??
    null;
  const detalle =
    producto.presentation?.trim() ||
    [producto.pharmaceuticalForm, producto.concentration]
      .filter(Boolean)
      .join(" ") ||
    null;
  return {
    id: producto.id,
    nombre: producto.name,
    detalle,
    marca: producto.laboratory?.name ?? producto.brand ?? null,
    codigo,
    stock,
    cantidad: null,
  };
}

export type CargaParaImprimir = {
  renglones: RenglonDeCotizacion[];
  /** Cuántos hay en total (puede ser más que los renglones traídos). */
  total: number;
};

type Pedir = (
  filtros: FiltrosDeProductos,
  pagina: number,
) => Promise<PaginaDeProductos>;

/** Hasta `MAXIMO_A_IMPRIMIR` de un filtro, de a 100 por pedido. */
async function todosLosDe(pedir: Pedir, filtros: FiltrosDeProductos) {
  const renglones: RenglonDeCotizacion[] = [];
  let total = 0;
  for (let pagina = 1; renglones.length < MAXIMO_A_IMPRIMIR; pagina++) {
    const respuesta = await pedir(filtros, pagina);
    total = respuesta.total;
    const fisico = new Map(respuesta.stock.map((s) => [s.productId, s.fisico]));
    for (const producto of respuesta.items)
      renglones.push(renglonDeProducto(producto, fisico.get(producto.id) ?? 0));
    if (respuesta.items.length < POR_PAGINA || renglones.length >= total) break;
  }
  return { renglones, total };
}

const filtrosDe = (
  fuente: FuenteDeImpresion,
  vista: FiltrosDeProductos,
  filtro?: FiltroDeImpresion,
): FiltrosDeProductos => ({
  ...(fuente === "vista" ? vista : { stock: fuente }),
  // La ventana arranca con los de la pantalla: acá manda lo que se ve en ella.
  ...(filtro && {
    categoryId: filtro.categoryId || undefined,
    tipo: filtro.tipo || undefined,
  }),
});

/** Cuántos hay de cada opción con el filtro de la ventana. */
export async function contarDelServidor(opciones: {
  token: string;
  organizationId: string;
  branchId: string;
  fuente: FuenteDeImpresion;
  vista: FiltrosDeProductos;
  filtro: FiltroDeImpresion;
}): Promise<number> {
  const { total } = await buscarProductos(
    opciones.token,
    opciones.organizationId,
    opciones.branchId,
    filtrosDe(opciones.fuente, opciones.vista, opciones.filtro),
    1,
    1,
  );
  return total;
}

export async function cargarDelServidor(opciones: {
  token: string;
  organizationId: string;
  branchId: string;
  fuente: FuenteDeImpresion;
  vista: FiltrosDeProductos;
  filtro?: FiltroDeImpresion;
  signal?: AbortSignal;
}): Promise<CargaParaImprimir> {
  const pedir: Pedir = (filtros, pagina) =>
    buscarProductos(
      opciones.token,
      opciones.organizationId,
      opciones.branchId,
      filtros,
      pagina,
      POR_PAGINA,
      opciones.signal,
    );
  return todosLosDe(
    pedir,
    filtrosDe(opciones.fuente, opciones.vista, opciones.filtro),
  );
}

/** Sin conexión: lo que tiene la PC, con el mismo criterio de la pantalla. */
export function cargarDeLaPc(opciones: {
  fuente: FuenteDeImpresion;
  productos: readonly CatalogProduct[];
  vista: readonly CatalogProduct[];
  stockDe: (productId: string) => number;
  tonoDe: (productId: string) => string;
  filtro?: FiltroDeImpresion;
  /** La categoría elegida y las que tiene adentro. */
  categorias?: ReadonlySet<string>;
}): CargaParaImprimir {
  const { fuente, productos, stockDe, tonoDe } = opciones;
  const { filtro = SIN_FILTRO, categorias } = opciones;
  const elegidos = (
    fuente === "vista"
      ? opciones.vista
      : productos.filter((p) => p.active && tonoDe(p.id) === fuente)
  ).filter(
    (p) =>
      (!filtro.categoryId || categorias?.has(p.category?.id ?? "")) &&
      (!filtro.tipo ||
        Boolean(p.isMedication) === (filtro.tipo === "medicine")),
  );
  return {
    renglones: elegidos
      .slice(0, MAXIMO_A_IMPRIMIR)
      .map((p) => renglonDeProducto(p, stockDe(p.id))),
    total: elegidos.length,
  };
}

/** Lo de varias opciones juntas, sin repetir y por nombre, como la pantalla. */
export function unirRenglones(
  listas: readonly (readonly RenglonDeCotizacion[])[],
): RenglonDeCotizacion[] {
  if (listas.length === 1) return [...listas[0]!];
  const vistos = new Set<string>();
  const renglones: RenglonDeCotizacion[] = [];
  for (const lista of listas)
    for (const r of lista)
      if (!vistos.has(r.id)) {
        vistos.add(r.id);
        renglones.push(r);
      }
  return renglones.sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
}
