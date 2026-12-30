import type { Prisma } from "@prisma/client";

// Qué costo vale hoy para un producto (SISTEMA-222). Es la única regla del
// servidor: la usan Para revisar y el asistente. La web tiene la misma en
// `lib/costo-producto.ts` (`costoVigente`), porque también anda sin internet.
//
// Vale el más nuevo entre la última compra de la sucursal y el costo escrito en
// Productos. Una entrada en $0 no es un costo. Sin ninguna entrada con costo, el
// del lote más nuevo (llegó de otra sucursal). El costo a mano sin fecha, de
// antes de SISTEMA-222, vale sólo si no hay otro.

export type CostoVigente = {
  costoMinor: bigint;
  origen: "COMPRA" | "A_MANO";
};

export function cualCostoVale(datos: {
  compra: { costoMinor: bigint; fecha: Date } | null;
  /** Lote más nuevo, sin ninguna entrada con costo. */
  loteMinor: bigint | null;
  aMano: { costoMinor: bigint; fecha: Date | null } | null;
}): CostoVigente | null {
  const { compra, loteMinor, aMano } = datos;
  const escrito = aMano && {
    costoMinor: aMano.costoMinor,
    origen: "A_MANO" as const,
  };
  if (compra && !(aMano?.fecha && aMano.fecha > compra.fecha))
    return { costoMinor: compra.costoMinor, origen: "COMPRA" };
  if (!compra && loteMinor !== null && !aMano?.fecha)
    return { costoMinor: loteMinor, origen: "COMPRA" };
  return escrito;
}

/** El costo vigente de cada producto; sin sucursal, contando todas. */
export async function costosVigentes(
  db: Pick<Prisma.TransactionClient, "$queryRaw">,
  datos: {
    organizationId: string;
    branchId?: string | null;
    productIds: readonly string[];
  },
): Promise<Map<string, CostoVigente>> {
  if (!datos.productIds.length) return new Map();
  const sucursal = datos.branchId ?? null;
  const filas = await db.$queryRaw<
    {
      id: string;
      compra: bigint | null;
      fecha: Date | null;
      lote: bigint | null;
      mano: bigint | null;
      desde: Date | null;
    }[]
  >`
    SELECT p.id::text AS id, m.costo AS compra, m.fecha, l.costo AS lote,
      p."manualCostMinor" AS mano, p."manualCostAt" AS desde
    FROM "Product" p
    LEFT JOIN LATERAL (
      SELECT "unitCostMinor" AS costo, "occurredAt" AS fecha
      FROM "InventoryMovement"
      WHERE "organizationId" = p."organizationId" AND "productId" = p.id
        AND (${sucursal}::uuid IS NULL OR "branchId" = ${sucursal}::uuid)
        AND "lotId" IS NOT NULL AND "unitCostMinor" > 0
        AND type IN ('PURCHASE_RECEIPT', 'ADJUSTMENT_IN', 'TRANSFER_IN')
      ORDER BY "occurredAt" DESC, id DESC LIMIT 1
    ) m ON true
    LEFT JOIN LATERAL (
      SELECT "unitCostMinor" AS costo FROM "ProductLot"
      WHERE "organizationId" = p."organizationId" AND "productId" = p.id
        AND (${sucursal}::uuid IS NULL OR "branchId" = ${sucursal}::uuid)
        AND "unitCostMinor" > 0
      ORDER BY "createdAt" DESC, id DESC LIMIT 1
    ) l ON true
    WHERE p."organizationId" = ${datos.organizationId}::uuid
      AND p.id = ANY(${[...datos.productIds]}::uuid[])`;
  return new Map(
    filas.flatMap((f) => {
      const vale = cualCostoVale({
        compra:
          f.compra !== null && f.fecha
            ? { costoMinor: BigInt(f.compra), fecha: f.fecha }
            : null,
        loteMinor: f.lote === null ? null : BigInt(f.lote),
        aMano:
          f.mano === null
            ? null
            : { costoMinor: BigInt(f.mano), fecha: f.desde },
      });
      return vale ? [[f.id, vale] as const] : [];
    }),
  );
}
