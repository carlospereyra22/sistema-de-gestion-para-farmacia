import type { Prisma } from "@prisma/client";

/**
 * Costo de la última compra de cada producto, como lo muestra Productos: lo
 * que se pagó en la última entrada con costo, sea del lote que sea; sin
 * ninguna, el costo del lote más nuevo (SISTEMA-135, de la droguería): lo
 * usa el asistente para comparar la lista de precios de un proveedor.
 */
export async function ultimosCostos(
  db: Pick<Prisma.TransactionClient, "$queryRaw">,
  organizationId: string,
  productIds: string[],
): Promise<Map<string, bigint>> {
  if (!productIds.length) return new Map();
  const entradas = await db.$queryRaw<
    { productId: string; unitCostMinor: bigint }[]
  >`SELECT DISTINCT ON ("productId") "productId", "unitCostMinor"
    FROM "InventoryMovement"
    WHERE "organizationId" = ${organizationId}::uuid
      AND "productId" = ANY(${productIds}::uuid[])
      AND "unitCostMinor" IS NOT NULL
      AND quantity > 0
    ORDER BY "productId", "occurredAt" DESC, id DESC`;
  const costos = new Map(
    entradas.map((f) => [f.productId, BigInt(f.unitCostMinor)]),
  );
  const faltan = productIds.filter((id) => !costos.has(id));
  if (faltan.length) {
    const lotes = await db.$queryRaw<
      { productId: string; unitCostMinor: bigint }[]
    >`SELECT DISTINCT ON ("productId") "productId", "unitCostMinor"
      FROM "ProductLot"
      WHERE "organizationId" = ${organizationId}::uuid
        AND "productId" = ANY(${faltan}::uuid[])
      ORDER BY "productId", "createdAt" DESC, id DESC`;
    for (const f of lotes) costos.set(f.productId, BigInt(f.unitCostMinor));
  }
  return costos;
}
