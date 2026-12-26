import { purchaseCodeKey, type ImportRow } from "./purchase-excel";
import {
  createCatalogProduct,
  lookupMedicineBarcode,
  type MedicineReference,
} from "./api";
import { importeACentavos } from "./costo-producto";
import { externalGtin } from "./external-product";
import { opcionesDelRubro } from "./opciones-del-rubro";
import { findMedicationCategory } from "./medication-category";
import { precioFraccionado, recargoCombinado } from "./split-boxes";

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
     * Cómo viene armada la caja ("80COMP (X10BLIST)": 10 blísteres de 8):
     * se crea también el blíster con precio fraccionado y la caja se abre en
     * él (SISTEMA-157; armado controlado en SISTEMA-158).
     */
    armado?: ArmadoDeCaja;
    /**
     * Recargo por vender suelto del blíster, en puntos básicos, si se cambió
     * su precio (SISTEMA-158). Sin él, el blíster es la caja ÷ blísteres.
     */
    blisterRecargoBps?: number;
  };

/**
 * Cómo viene armada la caja: blísteres × unidades por blíster = total. Lo
 * interpreta el servidor (reglas e IA, armado-de-caja.ts, SISTEMA-158); acá
 * sólo se muestra y se corrige.
 */
export type ArmadoDeCaja = {
  blisteres: number;
  porBlister: number;
  total: number;
  /** "reglas": leído de la factura; "ia": interpretado con IA. */
  como?: "reglas" | "ia";
};

/**
 * El armado que escribió el usuario (SISTEMA-158): los dos números enteros de
 * 2 en adelante y, si se conoce el total de la caja, que la cuenta dé eso.
 * null si no sirve.
 */
export function armadoEscrito(
  blisteres: string,
  porBlister: string,
  unidades: number | null | undefined,
): ArmadoDeCaja | null {
  const b = Number(blisteres.trim());
  const p = Number(porBlister.trim());
  if (!Number.isInteger(b) || !Number.isInteger(p) || b < 2 || p < 2)
    return null;
  if (b > 100 || p > 1000) return null;
  if (unidades && b * p !== unidades) return null;
  return { blisteres: b, porBlister: p, total: b * p };
}

/** ¿El renglón habla de blísteres? ("(X10BLIST)", "BLISTER X 8", "10 BL"). */
export const mencionaBlisteres = (nombre: string) =>
  /(?<![a-z])bl(?:is(?:t(?:er(?:e?s)?)?)?|t)?\.?(?![a-z])/i.test(
    nombre.normalize("NFD").replace(/[̀-ͯ]/g, ""),
  );

/** "10 blísteres de 8 (80 en total)". */
export const textoDelArmado = (armado: ArmadoDeCaja) =>
  `${armado.blisteres} blísteres de ${armado.porBlister} (${armado.total} en total)`;

/**
 * Lo que sale el blíster (SISTEMA-158): la caja ÷ blísteres más el recargo,
 * con la misma cuenta y redondeo que la API.
 */
export function precioDelBlister(
  cajaMinor: number,
  blisteres: number,
  recargoBps = 0,
) {
  return Number(precioFraccionado(BigInt(cajaMinor), blisteres, recargoBps));
}

/** El recargo máximo que acepta la API (10.000 %). */
const RECARGO_MAXIMO_BPS = 1_000_000;

/**
 * El recargo por vender suelto para que el blíster salga lo que se escribió
 * (SISTEMA-158). Queda como porcentaje, así sigue a la caja cuando cambia su
 * precio (igual que «Abrir caja», BOX_SPLIT.md). null si es menos que la
 * caja ÷ blísteres o un recargo fuera de lo que acepta la API.
 */
export function recargoDelBlister(
  cajaMinor: number,
  blisteres: number,
  blisterMinor: number,
): number | null {
  if (cajaMinor <= 0 || blisteres < 1 || blisterMinor <= 0) return null;
  const sinRecargo = precioDelBlister(cajaMinor, blisteres);
  if (blisterMinor < sinRecargo) return null;
  const bps = Math.max(
    0,
    Math.round((blisterMinor * blisteres * 10000) / cajaMinor) - 10000,
  );
  return bps <= RECARGO_MAXIMO_BPS ? bps : null;
}

const pesos = new Intl.NumberFormat("es-AR", {
  style: "currency",
  currency: "ARS",
});
const porcentaje = new Intl.NumberFormat("es-AR", {
  maximumFractionDigits: 2,
});

/** Centavos a pesos para mostrar: 1014190 → "$ 10.141,90". */
export const pesosDeCentavos = (centavos: number) =>
  pesos.format(centavos / 100);

/**
 * La cuenta del blíster junto a su precio (SISTEMA-158): "Caja ÷ 10", con el
 * recargo si lo hay y lo que queda si el redondeo lo cambia.
 */
export function textoDelBlister(blister: {
  blisteres: number;
  texto: string;
  recargo: number | null;
  queda: number | null;
}) {
  const cuenta = `Caja ÷ ${blister.blisteres}`;
  if (!blister.recargo || blister.queda === null) return cuenta;
  const conRecargo = `${cuenta} + ${porcentaje.format(blister.recargo / 100)} % por vender suelto`;
  const escrito = importeACentavos(blister.texto);
  return escrito !== null && Number(escrito) !== blister.queda
    ? `${conRecargo} · queda ${pesosDeCentavos(blister.queda)}`
    : conRecargo;
}

/** La presentación del blíster: "blíster x 8" (SISTEMA-158). */
export const presentacionDelBlister = (
  armado: Pick<ArmadoDeCaja, "porBlister">,
) => `blíster x ${armado.porBlister}`;

/**
 * Qué es el código del renglón (SISTEMA-158): el de barras del producto si es
 * un EAN/GTIN válido (con su dígito verificador); si no, el código interno
 * de la droguería ("0101418").
 */
export function etiquetaDelCodigo(code: string, deFactura: boolean) {
  const limpio = code.trim();
  if (externalGtin(limpio)) return `Cód. de barras: ${limpio}`;
  return deFactura ? `Cód. droguería: ${limpio}` : `Código: ${limpio}`;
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
  /** Precio distinto del PVP: lo acompaña con ese aumento (SISTEMA-205). */
  precioMinor?: number,
) {
  const distinto =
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
    priceMinor: distinto ? precioMinor : reference.priceMinor,
    ...(!distinto
      ? {}
      : reference.source === "preciosderemedios"
        ? { priceManual: true }
        : { aumentoPvpMinor: reference.priceMinor }),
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
 * el precio junto con la caja. Si la caja lleva aumento sobre el PVP, el
 * blíster también (SISTEMA-205); más barata que el PVP o de una fuente que no
 * se actualiza, la base es el precio de la caja.
 */
export function blisterInput(
  reference: MedicineReference & { priceMinor: number },
  armado: ArmadoDeCaja,
  options: BulkOptions,
  precioMinor?: number,
  /** Recargo por vender suelto (SISTEMA-158). */
  recargoBps = 0,
) {
  const caja = bulkProductInput("", reference, options, "", precioMinor);
  const elegido = precioMinor ?? reference.priceMinor;
  const aumento =
    reference.source === "preciosderemedios" || elegido < reference.priceMinor
      ? null
      : Math.round((elegido / reference.priceMinor) * 10000) - 10000;
  const aMano = elegido !== reference.priceMinor && aumento === null;
  return {
    name: caja.name,
    isMedication: true,
    saleUnit: "BLISTER" as const,
    presentation: presentacionDelBlister(armado),
    // El servidor calcula el precio con la base y el divisor.
    priceMinor: 0,
    priceDivisor: armado.blisteres,
    priceMarkupBps: aMano
      ? recargoBps
      : recargoCombinado(aumento ?? 0, recargoBps),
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

/**
 * Fuera de la farmacia lo de la base se vende por unidad y no va a la categoría
 * Medicamentos, igual que en Nuevo producto (SISTEMA-193). La caja que se abre
 * en blísteres sigue siendo caja.
 */
export const comoSeVendeAfuera = <
  T extends { saleUnit: "BOX"; categoryId?: string },
>(
  producto: T,
  conBlister = false,
) => ({
  ...producto,
  saleUnit: conBlister ? ("BOX" as const) : ("UNIT" as const),
  categoryId: undefined,
});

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
  fueraDeFarmacia = false,
) {
  const options = await opcionesDelRubro(token, organizationId, true);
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
        row.referencia && row.armado
          ? (
              await createCatalogProduct(
                token,
                organizationId,
                blisterInput(
                  referencia,
                  row.armado,
                  options,
                  row.precioMinor,
                  row.blisterRecargoBps,
                ),
                branchId,
              )
            ).id
          : undefined;
      const producto = bulkProductInput(
        // Con la base elegida va su código; si no, el de la factura.
        row.referencia ? referencia.barcode : row.code.trim(),
        referencia,
        options,
        row.cost,
        row.precioMinor,
      );
      const { id } = await createCatalogProduct(
        token,
        organizationId,
        {
          ...(fueraDeFarmacia
            ? comoSeVendeAfuera(producto, Boolean(blister))
            : producto),
          ...(blister
            ? {
                splitTargetProductId: blister,
                splitFactor: row.armado!.blisteres,
              }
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
