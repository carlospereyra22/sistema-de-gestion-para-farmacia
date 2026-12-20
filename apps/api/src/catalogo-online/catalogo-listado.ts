import { Prisma } from "@prisma/client";

import { consultaDeBusqueda } from "./catalogo-busqueda";
import { sinOcultosSql, type Ocultos } from "./catalogo-ocultos";

/**
 * Listado del catálogo resuelto en la base (SISTEMA-138). Antes se traían los
 * ids de todos los productos con stock y se mandaban de vuelta en cada
 * consulta: con más de 32.767 (tope de Prisma) el catálogo no abría, y con
 * menos igual era lo más caro de cada pantalla. Los ids que hagan falta viajan
 * en arreglos, que cuentan como un solo valor.
 */

export type CatalogoDelListado = {
  organizationId: string;
  branchId: string;
  /**
   * Sucursales de las que sale lo que se ve (SISTEMA-173): una, o todas las
   * del catálogo con el stock sumado. Sin el campo, la de `branchId`.
   */
  sucursales?: readonly string[];
  showPrescription: boolean;
} & Ocultos;

function sucursalesDe(catalogo: CatalogoDelListado): string[] {
  return catalogo.sucursales?.length
    ? [...catalogo.sucursales]
    : [catalogo.branchId];
}

export type FiltroDelListado = {
  q?: string;
  categorias?: string[];
  laboratorios?: string[];
  /** Cada grupo acota: los del carrito, los de un banner, los de una oferta. */
  grupos?: string[][];
  /** Con precio en alguna de estas listas. */
  listas?: string[];
  conStock: boolean;
  /** Favoritos de este usuario del portal. */
  favoritosDe?: string;
};

const conjunto = (ids: readonly string[]) =>
  Prisma.sql`ANY(${[...ids]}::uuid[])`;

/**
 * Lo mismo que `productosVisibles` (catalogo-publico.service.ts) sobre la tabla
 * `p`: activos, vendibles en la sucursal y, según el interruptor, con receta.
 * Un test de integración comprueba que las dos digan lo mismo.
 */
function visibles(catalogo: CatalogoDelListado): Prisma.Sql {
  const sucursales = sucursalesDe(catalogo);
  // Con una sucursal, como siempre; con varias, que no esté archivado en
  // alguna de ellas (SISTEMA-173).
  const enLaSucursal =
    sucursales.length === 1
      ? Prisma.sql`AND NOT EXISTS (
      SELECT 1 FROM "ProductBranchState" s
      WHERE s."productId" = p.id AND s."branchId" = ${sucursales[0]}::uuid
        AND s.status <> 'ACTIVE')`
      : Prisma.sql`AND EXISTS (
      SELECT 1 FROM unnest(${sucursales}::uuid[]) AS suc(id)
      WHERE NOT EXISTS (
        SELECT 1 FROM "ProductBranchState" s
        WHERE s."productId" = p.id AND s."branchId" = suc.id
          AND s.status <> 'ACTIVE'))`;
  return Prisma.sql`
    p."organizationId" = ${catalogo.organizationId}::uuid
    AND p.active
    ${catalogo.showPrescription ? Prisma.empty : Prisma.sql`AND NOT p."prescriptionRequired"`}
    ${enLaSucursal}
    ${sinOcultosSql(catalogo)}`;
}

function conStockEn(catalogo: CatalogoDelListado): Prisma.Sql {
  return Prisma.sql`AND EXISTS (
    SELECT 1 FROM "ProductLot" lote
    WHERE lote."branchId" = ${conjunto(sucursalesDe(catalogo))}
      AND lote."productId" = p.id
      AND lote."organizationId" = p."organizationId"
      AND lote.quantity > 0)`;
}

function condicion(
  catalogo: CatalogoDelListado,
  filtro: FiltroDelListado,
): Prisma.Sql {
  const busqueda = filtro.q?.trim()
    ? consultaDeBusqueda(catalogo.organizationId, filtro.q)
    : null;
  const partes = [visibles(catalogo)];
  if (filtro.conStock) partes.push(conStockEn(catalogo));
  if (filtro.listas)
    partes.push(Prisma.sql`AND EXISTS (
      SELECT 1 FROM "ProductPrice" precio
      WHERE precio."productId" = p.id AND precio."priceListId" = ${conjunto(filtro.listas)})`);
  if (filtro.categorias?.length)
    partes.push(
      Prisma.sql`AND p."categoryId" = ${conjunto(filtro.categorias)}`,
    );
  if (filtro.laboratorios?.length)
    partes.push(
      Prisma.sql`AND p."laboratoryId" = ${conjunto(filtro.laboratorios)}`,
    );
  for (const ids of filtro.grupos ?? [])
    partes.push(Prisma.sql`AND p.id = ${conjunto(ids)}`);
  if (filtro.favoritosDe)
    partes.push(Prisma.sql`AND EXISTS (
      SELECT 1 FROM "CatalogFavorite" favorito
      WHERE favorito."portalUserId" = ${filtro.favoritosDe}::uuid
        AND favorito."productId" = p.id)`);
  if (busqueda) partes.push(Prisma.sql`AND p.id IN (${busqueda})`);
  return Prisma.join(partes, " ");
}

type Cliente = Pick<Prisma.TransactionClient, "$queryRaw">;

/** Ids de una página, en orden, y cuántos productos hay en total. */
export async function paginaDelListado(
  db: Cliente,
  catalogo: CatalogoDelListado,
  filtro: FiltroDelListado,
  pagina: { desde: number; cantidad: number },
): Promise<{ ids: string[]; total: number }> {
  const donde = condicion(catalogo, filtro);
  const filas = await db.$queryRaw<{ id: string; total: number }[]>(Prisma.sql`
    SELECT p.id, count(*) OVER ()::int AS total
    FROM "Product" p WHERE ${donde}
    ORDER BY p.name, p.id
    OFFSET ${pagina.desde}::int LIMIT ${pagina.cantidad}::int`);
  if (filas.length || !pagina.desde)
    return { ids: filas.map(({ id }) => id), total: filas[0]?.total ?? 0 };
  // Una página más allá de la última no trae filas, pero el total existe.
  const [cuenta] = await db.$queryRaw<{ total: number }[]>(Prisma.sql`
    SELECT count(*)::int AS total FROM "Product" p WHERE ${donde}`);
  return { ids: [], total: cuenta?.total ?? 0 };
}

/** Lo que hace falta de cada producto para saber qué ofertas lo tocan. */
export function productosParaOfertas(
  db: Cliente,
  catalogo: CatalogoDelListado,
  filtro: FiltroDelListado,
) {
  return db.$queryRaw<
    {
      id: string;
      categoryId: string | null;
      laboratoryId: string | null;
      isMedication: boolean;
    }[]
  >(Prisma.sql`
    SELECT p.id, p."categoryId", p."laboratoryId", p."isMedication"
    FROM "Product" p WHERE ${condicion(catalogo, filtro)}`);
}

/** Categorías con algún producto a la vista. */
export async function categoriasDelListado(
  db: Cliente,
  catalogo: CatalogoDelListado,
  conStock: boolean,
): Promise<Set<string>> {
  const filas = await db.$queryRaw<{ id: string }[]>(Prisma.sql`
    SELECT DISTINCT p."categoryId" AS id FROM "Product" p
    WHERE p."categoryId" IS NOT NULL AND ${condicion(catalogo, { conStock })}`);
  return new Set(filas.map(({ id }) => id));
}

/** Laboratorios con productos a la vista y cuántos tiene cada uno. */
export async function laboratoriosDelListado(
  db: Cliente,
  catalogo: CatalogoDelListado,
  conStock: boolean,
): Promise<Map<string, number>> {
  const filas = await db.$queryRaw<{ id: string; productos: number }[]>(
    Prisma.sql`
    SELECT p."laboratoryId" AS id, count(*)::int AS productos FROM "Product" p
    WHERE p."laboratoryId" IS NOT NULL AND ${condicion(catalogo, { conStock })}
    GROUP BY 1`,
  );
  return new Map(filas.map(({ id, productos }) => [id, productos]));
}
