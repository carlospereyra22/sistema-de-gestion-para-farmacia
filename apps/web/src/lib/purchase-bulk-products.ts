import { purchaseCodeKey, type ImportRow } from "./purchase-excel";
import {
  createCatalogProduct,
  getCatalogOptions,
  lookupMedicineBarcode,
  type MedicineReference,
} from "./api";
import { importeACentavos } from "./costo-producto";
import { findMedicationCategory } from "./medication-category";
import { unidadesDeLaCaja } from "./split-boxes";

export type BulkProductRow = Pick<ImportRow, "rowNumber" | "code" | "name"> &
  Partial<Pick<ImportRow, "cost">> & {
    /**
     * El medicamento de la base elegido para el renglón (SISTEMA-157): se
     * crea con él sin buscar por el código.
     */
    referencia?: MedicineReference & { priceMinor: number };
    /**
     * El precio de venta elegido: con referencia, si no es el PVP; sin
     * referencia ni código de barras, el producto se crea a mano con él
     * (SISTEMA-157).
     */
    precioMinor?: number;
    /**
     * Blísteres por caja ("80COMP (X10BLIST)": 10): se crea también el
     * blíster con precio fraccionado y la caja se abre en él (SISTEMA-157).
     */
    blisteres?: number;
  };

/** Cuántos blísteres trae la caja según la factura: "(X10BLIST)" → 10. */
export function blisteresDeLaFactura(nombre: string) {
  const n = Number(/\bx\s*(\d{1,3})\s*bl[ií]st/i.exec(nombre)?.[1]);
  return Number.isInteger(n) && n >= 2 ? n : null;
}

/** "blíster x 8" si la caja dice cuántas unidades trae; si no, "blíster". */
export function presentacionDelBlister(
  reference: Pick<MedicineReference, "presentation" | "name">,
  blisteres: number,
) {
  const unidades =
    unidadesDeLaCaja(reference.presentation) ??
    unidadesDeLaCaja(reference.name);
  return unidades && unidades % blisteres === 0
    ? `blíster x ${unidades / blisteres}`
    : "blíster";
}

/** Un código de barras (8 a 14 dígitos), no un código interno del proveedor. */
export const esCodigoDeBarras = (code: string) =>
  /^\d{8,14}$/.test(code.replace(/\s/g, ""));
export type BulkProductResult = {
  created: { rowNumber: number; productId: string }[];
  failed: { rowNumber: number; name: string; reason: string }[];
};
type BulkOptions = {
  categories: { id: string; name: string }[];
  laboratories: { id: string; name: string }[];
};

// Renglones sin producto que se pueden agregar al pedido una vez creados.
export function pendingProductRows(
  rows: ImportRow[],
  assigned: Record<number, string>,
) {
  return rows.filter(
    (row) => row.quantity && !assigned[row.rowNumber] && !row.productId,
  );
}

// Los renglones con el mismo código son un solo producto a crear.
export function productRowGroups<T extends BulkProductRow>(rows: T[]) {
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    const code = row.code.trim();
    const key = code ? purchaseCodeKey(code) : `renglon-${row.rowNumber}`;
    groups.set(key, [...(groups.get(key) ?? []), row]);
  }
  return [...groups.values()];
}

// Solo se crea sin preguntar cuando el código identifica un único medicamento.
export function bulkReference(matches: MedicineReference[]) {
  if (!matches.length) throw new Error("No está en la base de medicamentos.");
  if (matches.length > 1)
    throw new Error("El código coincide con varios medicamentos: elegí uno.");
  const [reference] = matches as [MedicineReference];
  if (reference.priceMinor === null)
    throw new Error("La referencia no informa precio.");
  return reference as MedicineReference & { priceMinor: number };
}

// Mismos datos que guarda Nuevo producto al usar una referencia.
export function bulkProductInput(
  code: string,
  reference: MedicineReference & { priceMinor: number },
  options: BulkOptions,
  /** Costo unitario del renglón ("10830.00"): queda como costo a mano. */
  cost = "",
  /** Precio de venta distinto del PVP: queda como precio a mano. */
  precioMinor?: number,
) {
  const aMano =
    precioMinor !== undefined && precioMinor !== reference.priceMinor;
  const costo = cost ? importeACentavos(cost) : null;
  const key = reference.laboratory.trim().toLocaleLowerCase("es-AR");
  const laboratory = options.laboratories.find(
    (item) => item.name.trim().toLocaleLowerCase("es-AR") === key,
  );
  return {
    name: reference.name,
    barcode: code,
    isMedication: true,
    saleUnit: "BOX" as const,
    priceMinor: aMano ? precioMinor : reference.priceMinor,
    ...(aMano ? { priceManual: true } : {}),
    ...(costo && costo > 0n ? { manualCostMinor: Number(costo) } : {}),
    categoryId: findMedicationCategory(options.categories)?.id,
    laboratoryId: laboratory?.id,
    laboratoryName: laboratory ? undefined : reference.laboratory || undefined,
    activeIngredient: reference.activeIngredient || undefined,
    pharmaceuticalForm: reference.pharmaceuticalForm || undefined,
    concentration: reference.concentration || undefined,
    presentation: reference.presentation || undefined,
    prescriptionRequired: reference.prescriptionRequired ?? false,
    externalReferenceSource: reference.source,
    externalReferenceName: reference.name,
    externalReferencePresentation: reference.presentation,
    externalReferenceBarcode: reference.barcode,
    externalReferencePriceMinor: reference.priceMinor,
  };
}

/**
 * El blíster de una caja (SISTEMA-157), como lo crea «Abrir caja para vender
 * suelto»: mismo medicamento, precio de la caja ÷ blísteres. Con el PVP de la
 * base copia la referencia, así la actualización de las 9 y las 17 le cambia
 * el precio junto con la caja; con precio a mano, la base es ese precio.
 */
export function blisterInput(
  reference: MedicineReference & { priceMinor: number },
  blisteres: number,
  options: BulkOptions,
  precioMinor?: number,
) {
  const caja = bulkProductInput("", reference, options, "", precioMinor);
  const aMano =
    precioMinor !== undefined && precioMinor !== reference.priceMinor;
  return {
    name: caja.name,
    isMedication: true,
    saleUnit: "BLISTER" as const,
    presentation: presentacionDelBlister(reference, blisteres),
    // El servidor calcula el precio con la base y el divisor.
    priceMinor: 0,
    priceDivisor: blisteres,
    priceMarkupBps: 0,
    ...(aMano
      ? { priceBaseMinor: precioMinor }
      : {
          externalReferenceSource: caja.externalReferenceSource,
          externalReferenceName: caja.externalReferenceName,
          externalReferencePresentation: caja.externalReferencePresentation,
          externalReferenceBarcode: caja.externalReferenceBarcode,
          externalReferencePriceMinor: caja.externalReferencePriceMinor,
        }),
    categoryId: caja.categoryId,
    laboratoryId: caja.laboratoryId,
    laboratoryName: caja.laboratoryName,
    activeIngredient: caja.activeIngredient,
    pharmaceuticalForm: caja.pharmaceuticalForm,
    concentration: caja.concentration,
    prescriptionRequired: caja.prescriptionRequired,
  };
}

/**
 * Un renglón sin código de barras ni medicamento de la base, con el precio
 * que se escribió (SISTEMA-157): el nombre de la factura, un código interno y
 * el costo de la factura. Lo demás se completa después en Productos.
 */
export function productoAManoInput(
  row: Pick<BulkProductRow, "name" | "cost">,
  precioMinor: number,
) {
  const costo = row.cost ? importeACentavos(row.cost) : null;
  return {
    name: row.name.trim().replace(/\s+/g, " "),
    generateInternalBarcode: true,
    saleUnit: "BOX" as const,
    priceMinor: precioMinor,
    ...(costo && costo > 0n ? { manualCostMinor: Number(costo) } : {}),
  };
}

// De a uno: un renglón que falla no frena a los demás ni deshace los creados.
export async function createRows(
  rows: BulkProductRow[],
  create: (row: BulkProductRow) => Promise<string>,
  onProgress: (done: number) => void,
): Promise<BulkProductResult> {
  const result: BulkProductResult = { created: [], failed: [] };
  for (const [index, group] of productRowGroups(rows).entries()) {
    const [row] = group as [BulkProductRow];
    try {
      if (!row.referencia && !row.precioMinor && !esCodigoDeBarras(row.code))
        throw new Error(
          "No tiene código de barras ni está en la base de medicamentos: poné el precio de venta para crearlo.",
        );
      const productId = await create(row);
      for (const { rowNumber } of group)
        result.created.push({ rowNumber, productId });
    } catch (cause) {
      const reason =
        cause instanceof Error
          ? cause.message
          : "No se pudo crear el producto.";
      for (const { rowNumber, name, code } of group)
        result.failed.push({ rowNumber, name: name || code, reason });
    }
    onProgress(index + 1);
  }
  return result;
}

export async function createProductsFromBase(
  token: string,
  organizationId: string,
  rows: BulkProductRow[],
  onProgress: (done: number) => void,
  /** Sin conexión, los productos quedan en la PC y se usan enseguida (SISTEMA-81). */
  branchId?: string,
) {
  const options = await getCatalogOptions(token, organizationId);
  return createRows(
    rows,
    async (row) => {
      if (!row.referencia && row.precioMinor && !esCodigoDeBarras(row.code)) {
        const { id } = await createCatalogProduct(
          token,
          organizationId,
          productoAManoInput(row, row.precioMinor),
          branchId,
        );
        if (!id) throw new Error("No se pudo crear el producto.");
        return id;
      }
      const referencia =
        row.referencia ??
        bulkReference(
          (await lookupMedicineBarcode(token, organizationId, row.code.trim()))
            .matches,
        );
      // Primero el blíster: la caja nace vinculada a él.
      const blister =
        row.referencia && row.blisteres
          ? (
              await createCatalogProduct(
                token,
                organizationId,
                blisterInput(
                  referencia,
                  row.blisteres,
                  options,
                  row.precioMinor,
                ),
                branchId,
              )
            ).id
          : undefined;
      const { id } = await createCatalogProduct(
        token,
        organizationId,
        {
          ...bulkProductInput(
            // Con la base elegida va su código; si no, el de la factura.
            row.referencia ? referencia.barcode : row.code.trim(),
            referencia,
            options,
            row.cost,
            row.precioMinor,
          ),
          ...(blister
            ? { splitTargetProductId: blister, splitFactor: row.blisteres }
            : {}),
        },
        branchId,
      );
      if (!id) throw new Error("No se pudo crear el producto.");
      return id;
    },
    onProgress,
  );
}
