import { BadRequestException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { fractionalPrice } from "./fractional-price";
import { FUENTE_SIN_ACTUALIZACION } from "./fuente-sin-actualizacion";
import { costosVigentes } from "../inventory/costo-vigente";

// Precios para revisar (SISTEMA-161, traído de DRO-8 y DRO-17 de la
// droguería; decisiones del usuario del 16/12/2026):
// - los medicamentos vinculados con precio automático siguen al PVP de las 9
//   y 17 como siempre: no entran;
// - el resto (sin vínculo, vinculados con precio a mano, blíster o unidad sin
//   fraccionar) entra cuando una compra o un ingreso de stock trae un costo
//   MAYOR al último de la sucursal (sin compras, el costo a mano);
// - el precio no cambia solo: se mantiene el margen (el precio sube el mismo
//   % que el costo), se deja el precio (baja el margen) o se carga a mano.

const MAXIMO = 999_999_999_999n;

type ProductoConPrecio = {
  externalReferenceSource: string | null;
  externalReferenceName: string | null;
  priceManual: boolean;
  priceDivisor: number | null;
  aumentoPvpMinor: bigint | null;
  saleUnit: string;
};

/**
 * El precio lo escribe la actualización del PVP: vinculado, sin precio a
 * mano y con un precio que sale de la referencia (caja, o fraccionado). La
 * misma cuenta que `expectedSalePrice` y `propagar-precios.ts`. Los de una
 * fuente que ya no se actualiza no lo son (SISTEMA-165): avisan cuando sube
 * el costo, como cualquier otro producto.
 */
export function precioAutomatico(p: ProductoConPrecio) {
  return (
    Boolean(p.externalReferenceSource && p.externalReferenceName) &&
    p.externalReferenceSource !== FUENTE_SIN_ACTUALIZACION &&
    !p.priceManual &&
    (p.priceDivisor != null ||
      p.aumentoPvpMinor !== null ||
      p.saleUnit === "BOX")
  );
}

/** Lo mismo que `precioAutomatico`, como filtro de Prisma (los que NO lo son). */
export const sinPrecioAutomatico: Prisma.ProductWhereInput = {
  NOT: {
    AND: [
      { externalReferenceSource: { not: null } },
      { externalReferenceSource: { not: FUENTE_SIN_ACTUALIZACION } },
    ],
    externalReferenceName: { not: null },
    priceManual: false,
    OR: [
      { priceDivisor: { not: null } },
      { aumentoPvpMinor: { not: null } },
      { saleUnit: "BOX" },
    ],
  },
};

/** `valor` movido en la misma proporción que `desde` → `hasta`, al centavo. */
export function proporcional(valor: bigint, desde: bigint, hasta: bigint) {
  if (desde <= 0n) return valor;
  const resultado = (valor * hasta + desde / 2n) / desde;
  if (resultado > MAXIMO)
    throw new BadRequestException("El precio supera el máximo permitido.");
  return resultado;
}

/**
 * Precio que queda al mantener el margen. Un fraccionado sin vínculo (o
 * vinculado a mano sin precio propio) se calcula desde la base: se mueve la
 * base y se recalcula. Devuelve null si no hay de dónde calcularlo.
 */
export function precioAlMantenerMargen(
  producto: {
    priceDivisor: number | null;
    priceMarkupBps: number;
    priceBaseMinor: bigint | null;
    priceManual: boolean;
    externalReferenceSource?: string | null;
  },
  precioActual: bigint | null,
  costoAntes: bigint,
  costoNuevo: bigint,
): { precio: bigint; base: bigint | null } | null {
  if (seCalculaDesdeLaBase(producto)) {
    if (producto.priceBaseMinor == null) return null;
    const base = proporcional(producto.priceBaseMinor, costoAntes, costoNuevo);
    return {
      base,
      precio: fractionalPrice(
        base,
        producto.priceDivisor!,
        producto.priceMarkupBps,
      ),
    };
  }
  if (precioActual == null) return null;
  return {
    precio: proporcional(precioActual, costoAntes, costoNuevo),
    base: null,
  };
}

/** Fraccionado sin precio a mano: el precio sale de la base, no se escribe. */
export const seCalculaDesdeLaBase = (p: {
  priceDivisor: number | null;
  priceManual: boolean;
  externalReferenceSource?: string | null;
}) =>
  p.priceDivisor != null &&
  !p.priceManual &&
  // La caja de referencia quedó vieja: se mueve el precio y queda a mano.
  p.externalReferenceSource !== FUENTE_SIN_ACTUALIZACION;

/**
 * El aviso abierto de que subió el costo pasa a decir el costo nuevo; si volvió
 * a lo de antes o bajó, se cierra solo, sin usuario. Devuelve si había uno.
 */
export async function seguirCostoDelAviso(
  tx: Pick<Prisma.TransactionClient, "$queryRaw" | "$executeRaw">,
  datos: { organizationId: string; productId: string; costoMinor: bigint },
): Promise<boolean> {
  const abiertos = await tx.$queryRaw<{ id: string }[]>`
    UPDATE "PrecioParaRevisar" SET "nuevoMinor" = ${datos.costoMinor}, "updatedAt" = now()
    WHERE "organizationId" = ${datos.organizationId}::uuid
      AND "productId" = ${datos.productId}::uuid
      AND motivo = 'COSTO'::"MotivoPrecioRevisar"
      AND "resueltoAt" IS NULL
    RETURNING id::text`;
  if (!abiertos.length) return false;
  await tx.$executeRaw`UPDATE "PrecioParaRevisar"
    SET resolucion = 'SIN_CAMBIO', "resueltoAt" = now(), "updatedAt" = now()
    WHERE "organizationId" = ${datos.organizationId}::uuid
      AND "productId" = ${datos.productId}::uuid
      AND motivo = 'COSTO'::"MotivoPrecioRevisar"
      AND "resueltoAt" IS NULL
      AND "nuevoMinor" <= "anteriorMinor"`;
  return true;
}

/**
 * Anota un costo que entra por una compra o un ingreso de stock. Se llama
 * ANTES de crear el lote y el movimiento, así el "último costo" es el de
 * antes. Un renglón abierto por producto: un costo nuevo conserva el "antes"
 * y cambia el "después"; si el costo vuelve a lo de antes (o baja), se
 * cierra solo, sin usuario.
 */
export async function anotarCosto(
  tx: Pick<Prisma.TransactionClient, "$queryRaw" | "$executeRaw" | "product">,
  datos: {
    organizationId: string;
    branchId: string;
    productId: string;
    costoMinor: bigint;
  },
) {
  const producto = await tx.product.findFirst({
    where: { id: datos.productId, organizationId: datos.organizationId },
    select: {
      externalReferenceSource: true,
      externalReferenceName: true,
      priceManual: true,
      priceDivisor: true,
      aumentoPvpMinor: true,
      saleUnit: true,
    },
  });
  if (!producto || precioAutomatico(producto)) return;
  const nuevo = datos.costoMinor;
  // Si ya hay uno abierto, el "antes" es el suyo.
  if (await seguirCostoDelAviso(tx, datos)) return;
  const antes = (
    await costosVigentes(tx, { ...datos, productIds: [datos.productId] })
  ).get(datos.productId)?.costoMinor;
  // Sólo avisan los aumentos; sin costo anterior (o en cero) no hay margen que
  // mantener.
  if (antes === undefined || antes <= 0n || nuevo <= antes) return;
  await tx.$executeRaw`INSERT INTO "PrecioParaRevisar"
      (id, "organizationId", "productId", motivo, "anteriorMinor", "nuevoMinor", "updatedAt")
    VALUES (gen_random_uuid(), ${datos.organizationId}::uuid, ${datos.productId}::uuid,
      'COSTO'::"MotivoPrecioRevisar", ${antes}, ${nuevo}, now())
    ON CONFLICT ("organizationId", "productId", motivo) WHERE "resueltoAt" IS NULL
    DO UPDATE SET "nuevoMinor" = EXCLUDED."nuevoMinor", "updatedAt" = now()`;
}
