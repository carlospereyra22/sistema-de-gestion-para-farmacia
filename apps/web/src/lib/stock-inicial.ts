import { LOTE_INTERNO } from "@gestion/contracts";
import { NO_SUPPLIER } from "./inventory-search";
import type { ReglasDeLote } from "./lote-interno";

// Stock inicial en "Nuevo producto" (SISTEMA-183): las unidades que ya hay
// entran al guardar, con las mismas reglas que Recibir de Inventario.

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
};

/** Lo que se manda, o undefined si no se cargó ninguna cantidad. */
export function armarStockInicial(
  borrador: BorradorStockInicial,
  datos: { branchId: string; costoMinor: number | null; reglas: ReglasDeLote },
): StockInicial | undefined {
  const { sinLote, sinVencimiento } = datos.reglas;
  if (!borrador.cantidad.trim()) {
    if (
      (!sinLote && borrador.lote.trim()) ||
      (!sinVencimiento && borrador.vence)
    )
      throw new Error("Stock inicial: falta la cantidad.");
    return undefined;
  }
  const quantity = Number(borrador.cantidad);
  if (!Number.isSafeInteger(quantity) || quantity < 1)
    throw new Error(
      "Stock inicial: la cantidad tiene que ser entera y mayor a cero.",
    );
  if (!sinLote && !borrador.lote.trim())
    throw new Error("Stock inicial: falta el número de lote.");
  if (!borrador.proveedor)
    throw new Error("Stock inicial: elegí el proveedor o «Sin proveedor».");
  if (datos.costoMinor === null)
    throw new Error("Stock inicial: falta el costo del producto.");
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
export function textoDeGuardar(cantidad: string) {
  const n = Number(cantidad);
  if (!cantidad.trim() || !Number.isSafeInteger(n) || n < 1)
    return "Guardar producto";
  return `Guardar con ${n.toLocaleString("es-AR")} ${n === 1 ? "unidad" : "unidades"}`;
}
