import type { CatalogProduct } from "./api";
import { codigoImprimible } from "./barcode-labels";
import { buscarProductos } from "./productos-api";

// Etiquetas de varios productos (SISTEMA-184), con su código interno o con el
// código de barras del envase (SISTEMA-214). Con conexión los pide el servidor
// (sólo los que tienen ese código); sin conexión salen de lo guardado en la PC.

export type TipoDeCodigo = "envase" | "interno";

export type ProductoConEtiqueta = {
  id: string;
  nombre: string;
  detalle: string;
  codigo: string;
  /** Tiene unidades en la sucursal, como el filtro «Con stock» de Productos. */
  conStock: boolean;
  categoriaId: string | null;
  presentacion: string;
  marca: string;
  /** Precio general en centavos; null si no tiene. */
  precioMinor: string | null;
};
/** Lo que se achica desde la ventana. */
export type FiltroDeEtiquetas = {
  tipo: TipoDeCodigo;
  /** Lo buscado, si en la lista no entraron todos. */
  texto?: string;
  conStock: boolean;
  /** Vacío: todas. Incluye las subcategorías (SISTEMA-208). */
  categoryId: string;
};
export type CargaDeEtiquetas = {
  productos: ProductoConEtiqueta[];
  /** Cuántos hay en total: puede ser más que los traídos. */
  total: number;
};

/** Los que se listan para elegir; no entran más en una impresión. */
export const MAXIMO_DE_PRODUCTOS = 2000;
const POR_PAGINA = 100;
/** Páginas que se piden juntas: de a una, un catálogo grande tardaba. */
const JUNTAS = 4;

/** El código de barras del envase: el principal, si se puede imprimir. */
export const codigoDelEnvase = (
  codigos: CatalogProduct["barcodes"] | undefined,
) => {
  const propios = (codigos ?? []).filter(
    ({ kind, code }) =>
      kind !== "INTERNAL" && kind !== "EQUIVALENT" && codigoImprimible(code),
  );
  return (propios.find(({ primary }) => primary) ?? propios[0])?.code;
};

export function productoConEtiqueta(
  producto: CatalogProduct,
  unidades: number,
  tipo: TipoDeCodigo,
): ProductoConEtiqueta | undefined {
  const codigo =
    tipo === "envase"
      ? codigoDelEnvase(producto.barcodes)
      : producto.barcodes.find(
          ({ kind, code }) => kind === "INTERNAL" && /^SG\d{12}$/.test(code),
        )?.code;
  if (!codigo) return undefined;
  return {
    id: producto.id,
    nombre: producto.name,
    detalle: [producto.presentation, producto.laboratory?.name]
      .filter(Boolean)
      .join(" · "),
    codigo,
    conStock: unidades > 0,
    categoriaId: producto.category?.id ?? null,
    presentacion: producto.presentation ?? "",
    marca: producto.laboratory?.name ?? producto.brand ?? "",
    precioMinor: producto.prices?.[0]?.amountMinor ?? null,
  };
}

const conEtiqueta = (
  productos: readonly CatalogProduct[],
  unidadesDe: (id: string) => number,
  tipo: TipoDeCodigo,
) =>
  productos.flatMap(
    (producto) =>
      productoConEtiqueta(producto, unidadesDe(producto.id), tipo) ?? [],
  );

export async function etiquetasDelServidor(opciones: {
  token: string;
  organizationId: string;
  branchId: string;
  tipo: TipoDeCodigo;
  /** Nombre, marca o código: lo busca la base en todo el catálogo. */
  texto?: string;
  /** Sólo los que tienen stock: los filtra la base. */
  conStock?: boolean;
  /** La categoría y las que tiene adentro: también las filtra la base. */
  categoryId?: string;
}): Promise<CargaDeEtiquetas> {
  const traer = async (pagina: number) => {
    const { items, stock, total } = await buscarProductos(
      opciones.token,
      opciones.organizationId,
      opciones.branchId,
      {
        codigo: opciones.tipo === "envase" ? "package" : "internal",
        estado: "active",
        ...(opciones.texto ? { texto: opciones.texto } : {}),
        ...(opciones.conStock ? { stock: "available" as const } : {}),
        ...(opciones.categoryId ? { categoryId: opciones.categoryId } : {}),
      },
      pagina,
      POR_PAGINA,
    );
    const fisico = new Map(stock.map((s) => [s.productId, s.fisico]));
    const listos = conEtiqueta(
      items,
      (id) => fisico.get(id) ?? 0,
      opciones.tipo,
    );
    return { listos, afuera: items.length - listos.length, total };
  };
  const primera = await traer(1);
  const paginas = Math.ceil(
    Math.min(primera.total, MAXIMO_DE_PRODUCTOS) / POR_PAGINA,
  );
  const todas = [primera];
  for (let desde = 2; desde <= paginas; desde += JUNTAS)
    todas.push(
      ...(await Promise.all(
        Array.from({ length: Math.min(JUNTAS, paginas - desde + 1) }, (_, i) =>
          traer(desde + i),
        ),
      )),
    );
  return {
    productos: todas.flatMap(({ listos }) => listos),
    // Los que tienen un código que no se puede dibujar no cuentan.
    total: todas.reduce((n, { afuera }) => n - afuera, primera.total),
  };
}

export function etiquetasDeLaPc(
  catalogo: readonly CatalogProduct[],
  unidadesDe: (id: string) => number,
  filtro: {
    tipo: TipoDeCodigo;
    texto?: string;
    conStock?: boolean;
    /** La categoría elegida y las que tiene adentro. */
    categorias?: ReadonlySet<string>;
  },
): CargaDeEtiquetas {
  const todos = filtrarEtiquetas(
    conEtiqueta(
      catalogo.filter(({ active }) => active),
      unidadesDe,
      filtro.tipo,
    ),
    filtro.texto ?? "",
  )
    .filter(
      (p) =>
        (!filtro.conStock || p.conStock) &&
        (!filtro.categorias || filtro.categorias.has(p.categoriaId ?? "")),
    )
    .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
  return {
    productos: todos.slice(0, MAXIMO_DE_PRODUCTOS),
    total: todos.length,
  };
}

const normal = (texto: string) =>
  texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("es");

/** Todas las palabras, en cualquier orden, en el nombre, detalle o código. */
export function filtrarEtiquetas(
  productos: readonly ProductoConEtiqueta[],
  texto: string,
) {
  const palabras = normal(texto).split(/\s+/).filter(Boolean);
  if (!palabras.length) return [...productos];
  return productos.filter((p) => {
    const donde = normal(`${p.nombre} ${p.detalle} ${p.codigo}`);
    return palabras.every((palabra) => donde.includes(palabra));
  });
}
