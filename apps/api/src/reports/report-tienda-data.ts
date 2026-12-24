import { Prisma } from "@prisma/client";
import type { PrismaService } from "../prisma/prisma.service";
import { LINE, RETURNED } from "./report-sales-data";
import type { ProductoDeTienda, VentaDeFamilia } from "./report-tienda";

const FAMILIA = Prisma.sql`coalesce(c."parentId", c.id)`;

/**
 * Consultas de familias, talles y colores para todos los rubros (SISTEMA-201). Cuelga de
 * `ReportDetalleData.tienda`, como la de farmacia.
 */
export class ReportTiendaData {
  constructor(private readonly prisma: PrismaService) {}

  /** Los productos vendidos, con su familia, talle y color. */
  async productos(organizationId: string, ids: Iterable<string>) {
    const rows = await this.prisma.$queryRaw<ProductoDeTienda[]>`
      SELECT p.id, p.name, p.talle, p.color, c.name AS category,
        f.id AS "familyId", f.name AS family
      FROM "Product" p
      LEFT JOIN "Category" c ON c.id = p."categoryId"
      LEFT JOIN "Category" f ON f.id = ${FAMILIA}
      WHERE p."organizationId" = ${organizationId}::uuid
        AND p.id = ANY(${[...new Set(ids)]}::uuid[])`;
    return new Map(rows.map((row) => [row.id, row]));
  }

  /**
   * Venta neta de cada familia y, de los tickets que la llevan, cuántos suman
   * otra familia y de cuánto son enteros.
   */
  async familias(
    sales: Prisma.Sql,
    returns: Prisma.Sql,
  ): Promise<VentaDeFamilia[]> {
    const clave = Prisma.sql`coalesce(${FAMILIA}::text, 'none')`;
    const [sold, back] = await Promise.all([
      this.prisma.$queryRaw<VentaDeFamilia[]>`
        WITH lineas AS (
          SELECT s.id AS sale, s."totalMinor" AS total, ${clave} AS familia,
            sum(${LINE})::bigint AS amount, sum(si.quantity)::int AS units
          FROM "Sale" s JOIN "SaleItem" si ON si."saleId" = s.id
          JOIN "Product" p ON p.id = si."productId"
          LEFT JOIN "Category" c ON c.id = p."categoryId"
          WHERE ${sales} GROUP BY 1, 2, 3
        ), contadas AS (
          SELECT *, count(*) OVER (PARTITION BY sale) AS familias FROM lineas
        )
        SELECT l.familia AS id, max(f.name) AS name,
          sum(l.amount)::bigint AS amount, sum(l.units)::int AS units,
          count(*)::int AS tickets,
          (count(*) FILTER (WHERE l.familias > 1))::int AS "withOthers",
          sum(l.total)::bigint AS "ticketTotal"
        FROM contadas l LEFT JOIN "Category" f ON f.id::text = l.familia
        GROUP BY 1`,
      this.prisma.$queryRaw<{ id: string; amount: bigint; units: number }[]>`
        SELECT ${clave} AS id, sum(${RETURNED})::bigint AS amount,
          sum(cri.quantity)::int AS units
        FROM "CustomerReturn" cr
        JOIN "CustomerReturnItem" cri ON cri."customerReturnId" = cr.id
        JOIN "SaleItem" si ON si.id = cri."saleItemId"
        JOIN "Product" p ON p.id = si."productId"
        LEFT JOIN "Category" c ON c.id = p."categoryId"
        WHERE ${returns} GROUP BY 1`,
    ]);
    const devuelto = new Map(back.map((row) => [row.id, row]));
    return sold.map((row) => ({
      ...row,
      amount: row.amount - (devuelto.get(row.id)?.amount ?? 0n),
      units: row.units - (devuelto.get(row.id)?.units ?? 0),
    }));
  }
}
