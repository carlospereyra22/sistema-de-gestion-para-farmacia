import type { CatalogProduct } from "./api";

/** Un dato de la ficha: etiqueta y valor ya listos para mostrar. */
export type DatoFicha = { etiqueta: string; valor: string };

const UNIDAD: Record<CatalogProduct["saleUnit"], string> = {
  BOX: "Caja",
  BLISTER: "Blíster",
  UNIT: "Unidad",
};

const pesos = (minor: string) =>
  new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS" }).format(
    Number(minor) / 100,
  );

/**
 * Ficha completa de un producto (SISTEMA-127): lo que se ve al tocar su foto
 * en cualquier lista. Sólo los datos cargados; el orden es el de la góndola:
 * qué es, de quién, cómo viene y cómo se cobra. El nombre ya es el título del
 * visor y las notas internas (descripción) no se muestran.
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
      Pick<CatalogProduct, "brand" | "isMedication" | "isGeneric" | "prices">
    >,
  extra: { stock?: number } = {},
): DatoFicha[] {
  const texto = (valor: string | null | undefined) => valor?.trim() || "";
  const codigos = producto.barcodes
    .filter(
      (codigo) => codigo.kind !== "INTERNAL" || producto.barcodes.length === 1,
    )
    .map((codigo) => codigo.code);
  const datos: [string, string][] = [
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
  ];
  return datos
    .filter(([, valor]) => valor)
    .map(([etiqueta, valor]) => ({ etiqueta, valor }));
}
