// Costo, margen e IVA del producto (SISTEMA-132, traído de DRO-17 y DRO-31 de
// la droguería). Vale el más nuevo entre la última compra de la sucursal y el
// escrito a mano (SISTEMA-222). Todo en centavos.

import type { AlicuotaIva } from "@gestion/fiscal";

/** Hasta 9999,99 % de margen. */
export const MARGEN_MAXIMO_BPS = 999999;

/**
 * "12,5" o "12.5" -> 1250 centésimos de punto; null si no es un % válido o
 * pasa del máximo.
 */
export function porcentajeABps(
  texto: string,
  maximoBps = MARGEN_MAXIMO_BPS,
): number | null {
  const limpio = texto.trim().replace(",", ".");
  if (!/^\d{1,4}(\.\d{0,2})?$/.test(limpio)) return null;
  const bps = Math.round(Number(limpio) * 100);
  return bps > maximoBps ? null : bps;
}

/** Costo + X % de margen, redondeado al centavo (la mitad hacia arriba). */
export function precioDesdeMargen(
  costoMinor: bigint,
  margenBps: number,
): bigint {
  const numerador = costoMinor * BigInt(10000 + margenBps);
  return (numerador * 2n + 10000n) / 20000n;
}

/** Margen sobre el costo: (precio − costo) / costo, como "25,5". Null sin costo. */
export function margenSobreCosto(
  precioMinor: bigint,
  costoMinor: bigint | null,
): string | null {
  if (costoMinor === null || costoMinor <= 0n) return null;
  const bps = Number(((precioMinor - costoMinor) * 10000n) / costoMinor);
  return formatearPorcentaje(bps);
}

/** 1250 -> "12,5"; 1000 -> "10"; -333 -> "-3,33". */
export function formatearPorcentaje(bps: number): string {
  return (bps / 100)
    .toLocaleString("es-AR", { maximumFractionDigits: 2, useGrouping: false })
    .replace("−", "-");
}

/** Importe tipeado ("8440", "8440,50") a centavos; null si está vacío o mal. */
export function importeACentavos(texto: string): bigint | null {
  const limpio = texto.trim().replace(",", ".");
  if (!/^\d+(\.\d{0,2})?$/.test(limpio)) return null;
  return BigInt(Math.round(Number(limpio) * 100));
}

/** Centavos a lo que va en el campo de importe: 844050 -> "8440.5". */
export function centavosATexto(minor: bigint): string {
  return String(Number(minor) / 100);
}

/** La última compra como la manda la API (`inventory/costs`). */
export type CostoDeCompra = {
  unitCostMinor: string;
  receivedAt: string;
  /** No hubo compra: es el costo del lote, que llegó de otra sucursal. */
  sinCompra?: boolean;
};

export type CostoVigente = { minor: string; origen: "COMPRA" | "A_MANO" };

/**
 * Qué costo vale hoy (SISTEMA-222): la única regla de la web, para la ficha, el
 * listado y Ofertas. Es la misma del servidor (`inventory/costo-vigente.ts`).
 * Una compra en $0 no es un costo; el escrito a mano sin fecha, de antes, vale
 * sólo si no hay compras.
 */
export function costoVigente(
  producto:
    | { manualCostMinor?: string | null; manualCostAt?: string | null }
    | undefined,
  compra: CostoDeCompra | undefined,
): CostoVigente | null {
  const escrito =
    producto?.manualCostMinor != null
      ? { minor: producto.manualCostMinor, origen: "A_MANO" as const }
      : null;
  if (!compra || BigInt(compra.unitCostMinor) <= 0n) return escrito;
  const desde = escrito && producto?.manualCostAt;
  if (
    desde &&
    (compra.sinCompra || new Date(desde) > new Date(compra.receivedAt))
  )
    return escrito;
  return { minor: compra.unitCostMinor, origen: "COMPRA" };
}

/**
 * Costo a proponer al recibir un producto: el cargado a mano en Productos,
 * sólo si el producto todavía no tiene ningún lote en la sucursal (ni vacío).
 */
export function costoManualParaRecibir(
  product: { id: string; manualCostMinor?: string | null } | undefined,
  lotes: readonly { productId: string }[],
): string | null {
  if (!product?.manualCostMinor) return null;
  if (lotes.some((lote) => lote.productId === product.id)) return null;
  return product.manualCostMinor;
}

/** Alícuotas para un producto Con IVA. */
export const ALICUOTAS_CON_IVA: {
  value: Exclude<AlicuotaIva, "EXENTO">;
  label: string;
}[] = [
  { value: "IVA_21", label: "21 %" },
  { value: "IVA_10_5", label: "10,5 %" },
];

/** Ayuda debajo del IVA. El precio del producto ya lo tiene adentro. */
export function ayudaDelIva(iva: AlicuotaIva) {
  return iva === "EXENTO"
    ? "Producto exento de IVA."
    : "Ya está incluido en el precio.";
}
