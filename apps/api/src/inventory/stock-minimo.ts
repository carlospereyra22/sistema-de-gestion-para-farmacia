import { Prisma } from "@prisma/client";

import { LOW_STOCK_UNITS } from "./stock-level";

/**
 * Mínimo para volver a pedir (SISTEMA-178): stock bajo es tener hasta el
 * mínimo del producto en unidades vendibles. Cada sucursal tiene el suyo:
 *
 * 1. el del producto,
 * 2. si no, el de su laboratorio,
 * 3. si no, el de su categoría o la más cercana hacia arriba (las
 *    subcategorías heredan),
 * 4. si no, el general de la sucursal (`Branch.stockMinimo`),
 * 5. si no, 5 unidades, el de siempre.
 *
 * Con 0 el producto no se marca nunca como stock bajo. Se resuelve en SQL
 * con uniones (no una función por fila): con 500.000 productos los conteos
 * siguen siendo una sola consulta.
 */
export const MINIMO_PREDETERMINADO = LOW_STOCK_UNITS;
export const MINIMO_MAXIMO = 100_000;

/**
 * Cada categoría con mínimo, propio o heredado de la más cercana hacia arriba
 * (columnas `id`, `minimo`).
 */
export function minimosDeCategorias(branchId: string): Prisma.Sql {
  return Prisma.sql`
      WITH RECURSIVE heredado AS (
        SELECT m."categoryId" AS id, m.minimo
        FROM "StockMinimo" m
        WHERE m."branchId" = ${branchId}::uuid AND m."categoryId" IS NOT NULL
        UNION
        SELECT hija.id, heredado.minimo
        FROM "Category" hija JOIN heredado ON hija."parentId" = heredado.id
        WHERE NOT EXISTS (
          SELECT 1 FROM "StockMinimo" propia
          WHERE propia."branchId" = ${branchId}::uuid AND propia."categoryId" = hija.id)
      )
      SELECT id, minimo FROM heredado`;
}

/**
 * LEFT JOIN de las reglas para el producto con alias `p`. Deja `smp`
 * (producto), `sml` (laboratorio) y `smc` (categoría, ya heredada).
 */
export function unionesDeMinimo(branchId: string): Prisma.Sql {
  return Prisma.sql`
    LEFT JOIN "StockMinimo" smp
      ON smp."branchId" = ${branchId}::uuid AND smp."productId" = p.id
    LEFT JOIN "StockMinimo" sml
      ON sml."branchId" = ${branchId}::uuid AND sml."laboratoryId" = p."laboratoryId"
    LEFT JOIN (${minimosDeCategorias(branchId)}) smc ON smc.id = p."categoryId"`;
}

/** El mínimo del producto `p` (usar con `unionesDeMinimo`). */
export function minimoDelProducto(branchId: string): Prisma.Sql {
  return Prisma.sql`coalesce(smp.minimo, sml.minimo, smc.minimo,
    (SELECT b."stockMinimo" FROM "Branch" b WHERE b.id = ${branchId}::uuid),
    ${MINIMO_PREDETERMINADO}::int)`;
}
