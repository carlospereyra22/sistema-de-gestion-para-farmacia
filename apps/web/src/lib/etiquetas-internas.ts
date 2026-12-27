import type { CatalogProduct } from "./api";
import { buscarProductos } from "./productos-api";

// Etiquetas de códigos internos de varios productos (SISTEMA-184). Con conexión
// los pide el servidor (sólo los que tienen código interno); sin conexión salen
// de lo guardado en la PC.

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

export function productoConEtiqueta(
  producto: CatalogProduct,
  unidades: number,
): ProductoConEtiqueta | undefined {
  const codigo = producto.barcodes.find(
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
) =>
  productos.flatMap(
    (producto) => productoConEtiqueta(producto, unidadesDe(producto.id)) ?? [],
  );

export async function etiquetasDelServidor(opciones: {
  token: string;
  organizationId: string;
  branchId: string;
  /** Sólo los que tienen stock: los filtra la base. */
  conStock?: boolean;
  /** La categoría y las que tiene adentro: también las filtra la base. */
  categoryId?: string;
}): Promise<CargaDeEtiquetas> {
  const productos: ProductoConEtiqueta[] = [];
  for (let pagina = 1; ; pagina++) {
    const { items, stock, total } = await buscarProductos(
      opciones.token,
      opciones.organizationId,
      opciones.branchId,
      {
        codigo: "internal",
        estado: "active",
        ...(opciones.conStock ? { stock: "available" as const } : {}),
        ...(opciones.categoryId ? { categoryId: opciones.categoryId } : {}),
      },
      pagina,
      POR_PAGINA,
    );
    const fisico = new Map(stock.map((s) => [s.productId, s.fisico]));
    productos.push(...conEtiqueta(items, (id) => fisico.get(id) ?? 0));
    const pedidos = pagina * POR_PAGINA;
    if (
      items.length < POR_PAGINA ||
      pedidos >= total ||
      pedidos >= MAXIMO_DE_PRODUCTOS
    )
      return { productos, total };
  }
}

export function etiquetasDeLaPc(
  catalogo: readonly CatalogProduct[],
  unidadesDe: (id: string) => number,
  filtro: {
    conStock?: boolean;
    /** La categoría elegida y las que tiene adentro. */
    categorias?: ReadonlySet<string>;
  } = {},
): CargaDeEtiquetas {
  const todos = conEtiqueta(
    catalogo.filter(({ active }) => active),
    unidadesDe,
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
