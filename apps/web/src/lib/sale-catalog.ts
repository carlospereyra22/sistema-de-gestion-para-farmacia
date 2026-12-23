import type { CatalogProduct } from "./api";
import { textoEnCache } from "./indice-productos";

export type SaleCatalogStock = { available: number; expired: number };
export type SaleCatalogFilters = {
  query: string;
  categoryId: string;
  inStockOnly: boolean;
  /** Sólo medicamentos genéricos (SISTEMA-127). */
  genericOnly?: boolean;
};

type SaleCatalogProduct = Pick<
  CatalogProduct,
  | "id"
  | "name"
  | "isMedication"
  | "isGeneric"
  | "activeIngredient"
  | "concentration"
  | "pharmaceuticalForm"
  | "presentation"
  | "barcodes"
  | "category"
> &
  Partial<Pick<CatalogProduct, "laboratory">>;

/** Minúsculas y sin tildes: "Losartán" se encuentra escribiendo "losartan". */
export const textoBuscable = (texto: string) =>
  texto
    .toLocaleLowerCase("es-AR")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

export const saleCatalogRowId = (idPrefix: string, productId: string) =>
  `${idPrefix}-${productId}`;

// Los medicamentos muestran sólo concentración y presentación, que es lo que
// distingue dos de igual nombre; el resto conserva su detalle completo. Sin marca
// explícita, la droga indica que es medicamento.
export function saleProductDetail(product: SaleCatalogProduct): string {
  const medication = product.isMedication ?? Boolean(product.activeIngredient);
  return (
    medication
      ? [product.concentration, product.presentation]
      : [
          product.activeIngredient,
          product.concentration,
          product.pharmaceuticalForm,
          product.presentation,
        ]
  )
    .filter((detail): detail is string => Boolean(detail?.trim()))
    .join(" · ");
}

// El lector entra por el mismo buscador: el codigo de barras tambien es texto buscable.
export function filterSaleCatalog<T extends SaleCatalogProduct>(
  products: readonly T[],
  stockOf: (productId: string) => SaleCatalogStock,
  filters: SaleCatalogFilters,
): T[] {
  // Cada palabra en cualquier orden, como el servidor: «body rosa».
  const palabras = textoBuscable(filters.query.trim())
    .split(/\s+/)
    .filter(Boolean);
  return products.filter(
    (product) =>
      (!filters.categoryId || product.category?.id === filters.categoryId) &&
      (!filters.inStockOnly || stockOf(product.id).available > 0) &&
      (!filters.genericOnly || product.isGeneric === true) &&
      (!palabras.length ||
        palabras.every((palabra) => textoDeVenta(product).includes(palabra))),
  );
}

/** En la primera búsqueda sin red todavía hay que normalizar miles de
 * nombres. Se puede cancelar entre tandas sin publicar resultados parciales. */
export async function filtrarVentaPorTandas<T extends SaleCatalogProduct>(
  products: readonly T[],
  stockOf: (productId: string) => SaleCatalogStock,
  filters: SaleCatalogFilters,
  signal: AbortSignal,
) {
  const filas: T[] = [];
  let inicio = performance.now();
  for (let i = 0; i < products.length; i += 2000) {
    signal.throwIfAborted();
    filas.push(
      ...filterSaleCatalog(products.slice(i, i + 2000), stockOf, filters),
    );
    if (performance.now() - inicio >= 10 && i + 2000 < products.length) {
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
      inicio = performance.now();
    }
  }
  return filas;
}

/** Texto buscable de cada producto, armado una vez (SISTEMA-74). */
const textosDeVenta = new WeakMap<SaleCatalogProduct, string>();
const textoDeVenta = (product: SaleCatalogProduct) =>
  textoEnCache(textosDeVenta, product, (p) =>
    textoBuscable(
      [
        p.name,
        p.activeIngredient ?? "",
        // Laboratorio: la cajera también busca "Bagó" o "Roemmers".
        p.laboratory?.name ?? "",
        ...p.barcodes.map((barcode) => barcode.code),
      ].join(" "),
    ),
  );

export function saleCategoryOptions(
  products: readonly Pick<SaleCatalogProduct, "category">[],
): { value: string; label: string }[] {
  const categories = new Map<string, string>();
  for (const product of products)
    if (product.category)
      categories.set(product.category.id, product.category.name);
  return [
    { value: "", label: "Todas las categorías" },
    ...[...categories]
      .map(([value, label]) => ({ value, label }))
      .sort((a, b) => a.label.localeCompare(b.label, "es-AR")),
  ];
}

export function nextSaleCatalogSelection(
  rows: readonly { id: string }[],
  currentId: string | undefined,
  direction: 1 | -1,
): string | undefined {
  if (!rows.length) return undefined;
  const index = rows.findIndex((row) => row.id === currentId);
  if (index < 0) return rows[direction === 1 ? 0 : rows.length - 1]!.id;
  return rows[Math.max(0, Math.min(rows.length - 1, index + direction))]!.id;
}
