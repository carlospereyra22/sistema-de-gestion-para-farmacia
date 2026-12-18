import { Prisma } from "@prisma/client";

/**
 * Productos que la farmacia saca del catálogo online (SISTEMA-163). De entrada
 * se muestra todo; se ocultan productos sueltos, categorías enteras (con sus
 * subcategorías: `hiddenCategoryIds` llega ya expandido, ver
 * `conSubcategorias`) y laboratorios enteros. `hideOpenedBoxUnits` oculta lo
 * que sale de abrir una caja (el blíster de una caja x100, SISTEMA-103).
 */
export type Ocultos = {
  hiddenProductIds?: readonly string[];
  hiddenCategoryIds?: readonly string[];
  hiddenLaboratoryIds?: readonly string[];
  hideOpenedBoxUnits?: boolean;
};

/**
 * Condición de Prisma. Va en `AND` para no pisar el `id` que agregan los que
 * la combinan (`{ ...productosVisibles(c), id: { in } }`).
 */
export function sinOcultos(ocultos: Ocultos): Prisma.ProductWhereInput[] {
  const condiciones: Prisma.ProductWhereInput[] = [];
  if (ocultos.hiddenProductIds?.length)
    condiciones.push({ id: { notIn: [...ocultos.hiddenProductIds] } });
  // Sin categoría o sin laboratorio, el producto se sigue viendo.
  if (ocultos.hiddenCategoryIds?.length)
    condiciones.push({
      OR: [
        { categoryId: null },
        { categoryId: { notIn: [...ocultos.hiddenCategoryIds] } },
      ],
    });
  if (ocultos.hiddenLaboratoryIds?.length)
    condiciones.push({
      OR: [
        { laboratoryId: null },
        { laboratoryId: { notIn: [...ocultos.hiddenLaboratoryIds] } },
      ],
    });
  if (ocultos.hideOpenedBoxUnits)
    condiciones.push({ splitSources: { none: {} } });
  return condiciones;
}

/** Lo mismo que `sinOcultos`, sobre la tabla `p` del listado en SQL. */
export function sinOcultosSql(ocultos: Ocultos): Prisma.Sql {
  const partes: Prisma.Sql[] = [];
  const conjunto = (ids: readonly string[]) =>
    Prisma.sql`ANY(${[...ids]}::uuid[])`;
  if (ocultos.hiddenProductIds?.length)
    partes.push(
      Prisma.sql`AND NOT p.id = ${conjunto(ocultos.hiddenProductIds)}`,
    );
  if (ocultos.hiddenCategoryIds?.length)
    partes.push(
      Prisma.sql`AND (p."categoryId" IS NULL OR NOT p."categoryId" = ${conjunto(ocultos.hiddenCategoryIds)})`,
    );
  if (ocultos.hiddenLaboratoryIds?.length)
    partes.push(
      Prisma.sql`AND (p."laboratoryId" IS NULL OR NOT p."laboratoryId" = ${conjunto(ocultos.hiddenLaboratoryIds)})`,
    );
  if (ocultos.hideOpenedBoxUnits)
    partes.push(Prisma.sql`AND NOT EXISTS (
      SELECT 1 FROM "Product" caja
      WHERE caja."splitTargetProductId" = p.id
        AND caja."organizationId" = p."organizationId")`);
  return partes.length ? Prisma.join(partes, " ") : Prisma.empty;
}

type Cliente = Pick<Prisma.TransactionClient, "$queryRaw">;

/**
 * Las categorías elegidas más todas sus subcategorías, a cualquier
 * profundidad. Se resuelve en cada pedido para que una subcategoría nueva o
 * movida quede oculta sin volver a guardar la configuración.
 */
export async function conSubcategorias(
  db: Cliente,
  organizationId: string,
  elegidas: readonly string[],
): Promise<string[]> {
  if (!elegidas.length) return [];
  const filas = await db.$queryRaw<{ id: string }[]>(Prisma.sql`
    WITH RECURSIVE arbol AS (
      SELECT c.id FROM "Category" c
      WHERE c."organizationId" = ${organizationId}::uuid
        AND c.id = ANY(${[...elegidas]}::uuid[])
      UNION
      SELECT hija.id FROM "Category" hija
      JOIN arbol ON hija."parentId" = arbol.id
      WHERE hija."organizationId" = ${organizationId}::uuid
    )
    SELECT id::text AS id FROM arbol`);
  return filas.map(({ id }) => id);
}
