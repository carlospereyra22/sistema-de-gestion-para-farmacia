import { LOTE_INTERNO } from "@gestion/contracts";
import { NO_SUPPLIER } from "./inventory-search";
import type { ReglasDeLote } from "./lote-interno";

// Stock inicial en "Nuevo producto" (SISTEMA-183): las unidades que ya hay
// entran al guardar, con las mismas reglas que Recibir de Inventario. Desde
// SISTEMA-205 también al editar, mientras el producto no tenga stock.

export type BorradorStockInicial = {
  cantidad: string;
  lote: string;
  vence: string;
  proveedor: string;
  /** Sólo para quien no ve costos: el resto usa el Costo del producto. */
  costo: string;
};

export const STOCK_INICIAL_VACIO: BorradorStockInicial = {
  cantidad: "",
  lote: "",
  vence: "",
  proveedor: NO_SUPPLIER,
  costo: "",
};

export type StockInicial = {
  branchId: string;
  supplierId: string | null;
  lotNumber: string;
  quantity: number;
  unitCostMinor: number;
  expiresAt?: string;
  /** Clave del ingreso (SISTEMA-216): la pone `createCatalogProduct`. */
  requestId?: string;
};

/** Lo que se manda, o undefined si no se cargó ninguna cantidad. */
export function armarStockInicial(
  borrador: BorradorStockInicial,
  datos: { branchId: string; costoMinor: number | null; reglas: ReglasDeLote },
  /** Cómo se llama la sección en pantalla, para los avisos. */
  titulo = "Stock inicial",
): StockInicial | undefined {
  const { sinLote, sinVencimiento } = datos.reglas;
  if (!borrador.cantidad.trim()) {
    if (
      (!sinLote && borrador.lote.trim()) ||
      (!sinVencimiento && borrador.vence)
    )
      throw new Error(`${titulo}: falta la cantidad.`);
    return undefined;
  }
  const quantity = Number(borrador.cantidad);
  if (!Number.isSafeInteger(quantity) || quantity < 1)
    throw new Error(
      `${titulo}: la cantidad tiene que ser entera y mayor a cero.`,
    );
  if (!sinLote && !borrador.lote.trim())
    throw new Error(`${titulo}: falta el número de lote.`);
  if (!borrador.proveedor)
    throw new Error(`${titulo}: elegí el proveedor o «Sin proveedor».`);
  if (datos.costoMinor === null)
    throw new Error(`${titulo}: falta el costo del producto.`);
  return {
    branchId: datos.branchId,
    supplierId: borrador.proveedor === NO_SUPPLIER ? null : borrador.proveedor,
    lotNumber: sinLote ? LOTE_INTERNO : borrador.lote.trim(),
    quantity,
    unitCostMinor: datos.costoMinor,
    ...(!sinVencimiento && borrador.vence ? { expiresAt: borrador.vence } : {}),
  };
}

/** Texto del botón: que se vea que también se cargan unidades. */
export function textoDeGuardar(cantidad: string, sinUnidades?: string) {
  const n = Number(cantidad);
  if (!cantidad.trim() || !Number.isSafeInteger(n) || n < 1)
    return sinUnidades ?? "Guardar producto";
  return `Guardar con ${enUnidades(n)}`;
}

const enUnidades = (n: number) =>
  `${n.toLocaleString("es-AR")} ${n === 1 ? "unidad" : "unidades"}`;

/** Al editar, lo primero ya quedó y el ingreso falló: se puede reintentar. */
export const FALTARON_LAS_UNIDADES =
  "Los cambios del producto se guardaron, pero las unidades no se cargaron.";

/** Unidades físicas de los lotes: los vencidos también son stock. */
export const unidadesDeLotes = (lotes: readonly { quantity: number }[]) =>
  lotes.reduce((suma, { quantity }) => suma + quantity, 0);

/**
 * Al editar, si mientras tanto el producto ya tiene stock (otra PC, o un
 * intento anterior que sí llegó), no se cargan otra vez.
 */
export const avisoYaTieneStock = (unidades: number, sucursal: string) =>
  `Este producto ya tiene ${enUnidades(unidades)} en ${sucursal}: no se cargaron las que pusiste. Tocá «Guardar cambios» para guardar lo demás; para sumar unidades, usá Inventario.`;
