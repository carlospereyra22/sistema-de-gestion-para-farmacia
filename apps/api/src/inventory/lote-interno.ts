import { LOTE_INTERNO } from "@gestion/contracts";
import type { Prisma } from "@prisma/client";

// Productos sin lote o sin vencimiento (SISTEMA-183): son dos opciones
// separadas del producto. El stock siempre vive en un ProductLot; los que no
// llevan lote usan uno interno que nadie carga. Hay uno por costo (y por
// vencimiento, si vence): la ganancia de una venta se calcula con el costo
// actual de su lote, así que mezclar costos cambiaría ventas ya hechas.

/** "Sin lote", "Sin lote 2", "Sin lote 3"... */
export const esLoteInterno = (numero: string) =>
  numero === LOTE_INTERNO ||
  (numero.startsWith(`${LOTE_INTERNO} `) &&
    /^[1-9]\d*$/.test(numero.slice(LOTE_INTERNO.length + 1)));

type LoteExistente = {
  number: string;
  expiresAt: Date | null;
  unitCostMinor: bigint;
};

const dia = (fecha: Date | null) => fecha?.toISOString().slice(0, 10) ?? null;

/** El lote interno de ese costo y vencimiento o, si no hay, el próximo libre. */
export function elegirLoteInterno(
  lotes: readonly LoteExistente[],
  costoMinor: bigint,
  vence: Date | null = null,
) {
  const mismo = lotes.find(
    (lote) =>
      esLoteInterno(lote.number) &&
      dia(lote.expiresAt) === dia(vence) &&
      lote.unitCostMinor === costoMinor,
  );
  if (mismo) return mismo.number;
  const usados = new Set(lotes.map((lote) => lote.number));
  if (!usados.has(LOTE_INTERNO)) return LOTE_INTERNO;
  let n = 2;
  while (usados.has(`${LOTE_INTERNO} ${n}`)) n += 1;
  return `${LOTE_INTERNO} ${n}`;
}

/** Qué no lleva el producto. */
export async function reglasDeLote(
  tx: Prisma.TransactionClient,
  organizationId: string,
  productId: string,
) {
  const producto = await tx.product.findFirst({
    where: { id: productId, organizationId },
    select: { sinLote: true, sinVencimiento: true },
  });
  return producto ?? { sinLote: false, sinVencimiento: false };
}

type Ingreso = {
  organizationId: string;
  branchId: string;
  productId: string;
  costoMinor: bigint;
  vence: Date | null;
};

type Destino = { number: string; expiresAt: Date | null };

/**
 * Lote interno al que entran unidades con ese costo y vencimiento, o null si
 * el producto lleva lote. Usa el mismo bloqueo que Compras: dos ingresos a la
 * vez no crean dos lotes. Hay que llamarla antes de bloquear el lote.
 */
export async function loteInternoParaIngreso(
  tx: Prisma.TransactionClient,
  { organizationId, branchId, productId, costoMinor, vence }: Ingreso,
): Promise<Destino | null> {
  const reglas = await reglasDeLote(tx, organizationId, productId);
  if (!reglas.sinLote) return null;
  await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`purchase-lot:${branchId}:${productId}`}, 0))::text`;
  const lotes = await tx.productLot.findMany({
    where: { branchId, productId, number: { startsWith: LOTE_INTERNO } },
    orderBy: { createdAt: "asc" },
    select: { number: true, expiresAt: true, unitCostMinor: true },
  });
  const expiresAt = reglas.sinVencimiento ? null : vence;
  return { number: elegirLoteInterno(lotes, costoMinor, expiresAt), expiresAt };
}

/**
 * Dónde entra la mercadería de un producto que no lleva lote o no vence, o
 * null si lleva las dos cosas. Con lote pero sin vencimiento, un lote que ya
 * tenía fecha la conserva.
 */
export async function loteParaIngreso(
  tx: Prisma.TransactionClient,
  ingreso: Ingreso & { number: string },
): Promise<Destino | null> {
  const { organizationId, branchId, productId, number } = ingreso;
  const reglas = await reglasDeLote(tx, organizationId, productId);
  if (reglas.sinLote) return loteInternoParaIngreso(tx, ingreso);
  if (!reglas.sinVencimiento) return null;
  const existente = await tx.productLot.findUnique({
    where: { branchId_productId_number: { branchId, productId, number } },
    select: { expiresAt: true },
  });
  return { number, expiresAt: existente?.expiresAt ?? null };
}
