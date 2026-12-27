import type { CatalogProduct } from "./api";
import type { GrupoDeModelo } from "./modelos";
import type { ProductoPreventa } from "./preventa-api";

/** Un dato de la ficha: etiqueta y valor ya listos para mostrar. */
export type DatoFicha = { etiqueta: string; valor: string };

/** Va aparte de los demás datos: es un texto largo, con sus renglones. */
export const DESCRIPCION = "Descripción";

const UNIDAD: Record<CatalogProduct["saleUnit"], string> = {
  BOX: "Caja",
  BLISTER: "Blíster",
  UNIT: "Unidad",
};

const texto = (valor: string | null | undefined) => valor?.trim() || "";

/** Sólo los datos cargados, con su etiqueta. */
const conDatos = (datos: [string, string][]): DatoFicha[] =>
  datos
    .filter(([, valor]) => valor)
    .map(([etiqueta, valor]) => ({ etiqueta, valor }));

const pesos = (minor: string) =>
  new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS" }).format(
    Number(minor) / 100,
  );

/**
 * Ficha completa de un producto (SISTEMA-127): lo que se ve al tocar su foto
 * en cualquier lista. Sólo los datos cargados; el orden es el de la góndola:
 * qué es, de quién, cómo viene, cómo se cobra y la descripción que escribió el
 * negocio (SISTEMA-207). El nombre ya es el título del visor; la nota interna
 * («Indicaciones de la farmacia») no se muestra.
 */
export function fichaDeProducto(
  producto: Pick<
    CatalogProduct,
    | "presentation"
    | "concentration"
    | "pharmaceuticalForm"
    | "activeIngredient"
    | "laboratory"
    | "category"
    | "barcodes"
    | "saleUnit"
    | "prescriptionRequired"
  > &
    Partial<
      Pick<
        CatalogProduct,
        | "brand"
        | "isMedication"
        | "isGeneric"
        | "prices"
        | "descripcionCatalogo"
      >
    >,
  extra: { stock?: number } = {},
): DatoFicha[] {
  const codigos = producto.barcodes
    .filter(
      (codigo) => codigo.kind !== "INTERNAL" || producto.barcodes.length === 1,
    )
    .map((codigo) => codigo.code);
  return conDatos([
    ["Marca", texto(producto.brand)],
    ["Presentación", texto(producto.presentation)],
    ["Concentración", texto(producto.concentration)],
    ["Forma farmacéutica", texto(producto.pharmaceuticalForm)],
    ["Principio activo", texto(producto.activeIngredient)],
    ["Laboratorio", texto(producto.laboratory?.name)],
    ["Categoría", texto(producto.category?.path ?? producto.category?.name)],
    [
      codigos.length > 1 ? "Códigos de barras" : "Código de barras",
      codigos.join(" · "),
    ],
    [
      "Precio",
      producto.prices?.[0] ? pesos(producto.prices[0].amountMinor) : "",
    ],
    ["Se vende por", UNIDAD[producto.saleUnit] ?? ""],
    ["Stock", extra.stock === undefined ? "" : `${extra.stock} disponibles`],
    [
      "Receta",
      producto.isMedication
        ? producto.prescriptionRequired
          ? "Requiere receta"
          : "Venta libre"
        : "",
    ],
    ["Genérico", producto.isMedication && producto.isGeneric ? "Sí" : ""],
    [DESCRIPCION, texto(producto.descripcionCatalogo)],
  ]);
}

/**
 * Un modelo con talles y colores: lo que vale para todas las combinaciones,
 * sin el código ni el precio de una sola.
 */
export const fichaDeModelo = (
  producto: CatalogProduct,
  grupo: Pick<GrupoDeModelo, "disponible" | "variosPrecios">,
): DatoFicha[] =>
  fichaDeProducto(
    {
      ...producto,
      barcodes: [],
      prices: grupo.variosPrecios ? [] : producto.prices,
    },
    { stock: grupo.disponible },
  );

/** La ficha en el pedido de un preventista, con el precio de su cliente. */
export const fichaDePreventa = (
  producto: Pick<
    ProductoPreventa,
    "brand" | "presentation" | "priceMinor" | "stock" | "descripcion"
  >,
): DatoFicha[] =>
  conDatos([
    ["Marca", texto(producto.brand)],
    ["Presentación", texto(producto.presentation)],
    ["Precio", producto.priceMinor ? pesos(producto.priceMinor) : ""],
    ["Stock", producto.stock === null ? "" : `${producto.stock} disponibles`],
    [DESCRIPCION, texto(producto.descripcion)],
  ]);
