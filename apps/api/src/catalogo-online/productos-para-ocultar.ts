import { Prisma } from "@prisma/client";

import {
  condicionesDeTexto,
  palabrasDeBusqueda,
} from "../catalog/busqueda-productos";

// Elegir qué productos sacar del catálogo online (SISTEMA-180). El diálogo
// bajaba el catálogo entero y buscaba, filtraba y contaba en el navegador: con
// 60.000 productos tardaba segundos en abrir y en cada letra. Ahora pide al
// servidor una página y los conteos; lo elegido y todavía no guardado viaja
// en el pedido, así "sólo ocultos" refleja lo que se está por guardar.

/** Lo elegido en el diálogo (sin guardar todavía). */
export type OcultosElegidos = {
  productIds: readonly string[];
  /** Ya con sus subcategorías. */
  categoryIds: readonly string[];
  laboratoryIds: readonly string[];
  hideOpenedBoxUnits: boolean;
};

export type ConsultaParaOcultar = {
  texto?: string;
  /** Ya con sus subcategorías. */
  categoryIds?: readonly string[];
  laboratoryId?: string;
  soloOcultos?: boolean;
  ocultos: OcultosElegidos;
  limite: number;
};

/** Máximo de productos por pedido (la lista muestra 60). */
export const LIMITE_PARA_OCULTAR = 60;

const conjunto = (ids: readonly string[]) =>
  Prisma.sql`ANY(${[...ids]}::uuid[])`;

/**
 * Condición sobre `p`: los activos y los inactivos que igual quedaron ocultos
 * a mano (como antes en el navegador), más lo que se busca.
 */
export function condicionParaOcultar(
  organizationId: string,
  consulta: ConsultaParaOcultar,
): Prisma.Sql {
  const { ocultos } = consulta;
  const partes: Prisma.Sql[] = [
    Prisma.sql`p."organizationId" = ${organizationId}::uuid`,
    ocultos.productIds.length
      ? Prisma.sql`(p.active OR p.id = ${conjunto(ocultos.productIds)})`
      : Prisma.sql`p.active`,
    ...condicionesDeTexto(palabrasDeBusqueda(consulta.texto)),
  ];
  if (consulta.categoryIds)
    partes.push(
      consulta.categoryIds.length
        ? Prisma.sql`p."categoryId" = ${conjunto(consulta.categoryIds)}`
        : Prisma.sql`FALSE`,
    );
  if (consulta.laboratoryId)
    partes.push(Prisma.sql`p."laboratoryId" = ${consulta.laboratoryId}::uuid`);
  if (consulta.soloOcultos) {
    const motivos: Prisma.Sql[] = [];
    if (ocultos.productIds.length)
      motivos.push(Prisma.sql`p.id = ${conjunto(ocultos.productIds)}`);
    if (ocultos.categoryIds.length)
      motivos.push(
        Prisma.sql`p."categoryId" = ${conjunto(ocultos.categoryIds)}`,
      );
    if (ocultos.laboratoryIds.length)
      motivos.push(
        Prisma.sql`p."laboratoryId" = ${conjunto(ocultos.laboratoryIds)}`,
      );
    if (ocultos.hideOpenedBoxUnits) motivos.push(esBlister(organizationId));
    partes.push(
      motivos.length
        ? Prisma.sql`(${Prisma.join(motivos, " OR ")})`
        : Prisma.sql`FALSE`,
    );
  }
  return Prisma.join(partes, " AND ");
}

/**
 * Sale de abrir una caja: alguna caja de la farmacia se abre en él. Sin
 * correlación, PostgreSQL arma el conjunto una vez y lo consulta por hash (no
 * hay índice por `splitTargetProductId`: correlacionado recorrería todos los
 * productos por cada fila).
 */
const esBlister = (organizationId: string) => Prisma.sql`p.id IN (
  SELECT caja."splitTargetProductId" FROM "Product" caja
  WHERE caja."organizationId" = ${organizationId}::uuid
    AND caja."splitTargetProductId" IS NOT NULL)`;

export type FilaParaOcultar = {
  id: string;
  name: string;
  presentation: string | null;
  brand: string | null;
  categoryId: string | null;
  categoryName: string | null;
  laboratoryId: string | null;
  laboratoryName: string | null;
  imagenEn: Date | null;
  esBlister: boolean;
  codigos: string[] | null;
};

export function consultaDePagina(
  organizationId: string,
  condicion: Prisma.Sql,
  limite: number,
) {
  return Prisma.sql`
    SELECT p.id::text AS id, p.name, p.presentation, p.brand,
      c.id::text AS "categoryId", c.name AS "categoryName",
      l.id::text AS "laboratoryId", l.name AS "laboratoryName",
      i."updatedAt" AS "imagenEn",
      ${esBlister(organizationId)} AS "esBlister",
      (SELECT array_agg(b.code ORDER BY b."primary" DESC, b.code)
         FROM "ProductBarcode" b WHERE b."productId" = p.id) AS codigos
    FROM "Product" p
    LEFT JOIN "Category" c ON c.id = p."categoryId"
    LEFT JOIN "Laboratory" l ON l.id = p."laboratoryId"
    LEFT JOIN "ProductImage" i ON i."productId" = p.id
    WHERE ${condicion}
    ORDER BY p.name, p.id
    LIMIT ${limite}`;
}

export const consultaDeTotal = (condicion: Prisma.Sql) =>
  Prisma.sql`SELECT count(*)::int AS total FROM "Product" p WHERE ${condicion}`;

/** La fila como la usa la web (la forma de un producto del catálogo). */
export function productoParaOcultar(fila: FilaParaOcultar) {
  return {
    id: fila.id,
    name: fila.name,
    presentation: fila.presentation,
    brand: fila.brand,
    barcodes: (fila.codigos ?? []).map((code) => ({ code })),
    category:
      fila.categoryId && fila.categoryName
        ? { id: fila.categoryId, name: fila.categoryName }
        : null,
    laboratory:
      fila.laboratoryId && fila.laboratoryName
        ? { id: fila.laboratoryId, name: fila.laboratoryName }
        : null,
    image: fila.imagenEn ? { updatedAt: fila.imagenEn.toISOString() } : null,
    esBlister: fila.esBlister,
  };
}

/**
 * Productos activos por categoría y por laboratorio (sin sumar las
 * subcategorías: eso lo hace la web con el árbol). Más los inactivos
 * ocultos a mano, como antes.
 */
export function consultaDeConteos(
  organizationId: string,
  productIds: readonly string[],
) {
  const visibles = productIds.length
    ? Prisma.sql`(p.active OR p.id = ${conjunto(productIds)})`
    : Prisma.sql`p.active`;
  return Prisma.sql`
    SELECT 'categoria' AS tipo, p."categoryId"::text AS id, count(*)::int AS cantidad
    FROM "Product" p
    WHERE p."organizationId" = ${organizationId}::uuid AND ${visibles}
      AND p."categoryId" IS NOT NULL
    GROUP BY p."categoryId"
    UNION ALL
    SELECT 'laboratorio', p."laboratoryId"::text, count(*)::int
    FROM "Product" p
    WHERE p."organizationId" = ${organizationId}::uuid AND ${visibles}
      AND p."laboratoryId" IS NOT NULL
    GROUP BY p."laboratoryId"`;
}
