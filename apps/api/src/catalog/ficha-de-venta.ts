import { Prisma } from "@prisma/client";

import { valeDesde } from "../inventory/stock-availability";
import {
  AMBITO_PRODUCTO,
  ambitoDeLista,
  ambitoDeSucursal,
  TODAS_LAS_PARTES,
  type VersionesPorAmbito,
} from "./catalogo-cambios";
import { rangoDeParte } from "./catalogo-por-partes";

// Ficha liviana de venta (SISTEMA-177): lo necesario para buscar y vender un
// producto sin conexión, de todo el catálogo de la sucursal. La PC la guarda
// en IndexedDB por partes y busca ahí (por código y por palabra) sin cargarla
// entera en memoria. Con 500.000 productos el catálogo completo pesaba
// ~425 MB; la ficha, una cuarta parte, y se baja una vez y después sólo las
// partes que cambian.

/** Partes por pedido: con 500.000 productos, ~2.000 por parte. */
export const PARTES_DE_FICHA_POR_PEDIDO = 8;

export type FichaDeVenta = {
  id: string;
  nombre: string;
  presentacion: string | null;
  concentracion: string | null;
  droga: string | null;
  marca: string | null;
  laboratorioId: string | null;
  categoriaId: string | null;
  codigos: string[];
  medicamento: boolean;
  generico: boolean;
  receta: boolean;
  unidad: string;
  divisor: number | null;
  abreEn: string | null;
  factor: number | null;
  /** Activo en la organización y en la sucursal. */
  activo: boolean;
  /** Precio general en centavos, o null. */
  precio: string | null;
  /** Unidades vendibles (sin vencidas) en la sucursal. */
  disponible: number;
  /** Precio en cada lista que no es el Precio general (sólo donde tiene). */
  listas: Record<string, string> | null;
};

/** Listas de la organización, para calcular el precio sin conexión. */
export type ListaDeFicha = {
  id: string;
  name: string;
  fallbackPriceListId: string | null;
};

/**
 * Versión de cada parte: el último cambio del producto, del Precio general y
 * del stock o estado en la sucursal (`CatalogoCambio`). Sin recorrer el
 * catálogo: ~20 ms aunque lo pidan muchas PCs de muchas farmacias.
 */
export function versionesDeFicha(
  cambios: VersionesPorAmbito,
  generalId: string | null,
  branchId: string,
  /** Las demás listas activas: un ajuste en una cambia sus partes. */
  listas: readonly string[] = [],
): Record<string, string> {
  const producto = cambios.get(AMBITO_PRODUCTO);
  const general = generalId ? cambios.get(ambitoDeLista(generalId)) : undefined;
  const sucursal = cambios.get(ambitoDeSucursal(branchId));
  return Object.fromEntries(
    TODAS_LAS_PARTES.map((parte) => [
      parte,
      `${generalId ?? "sin-general"}:${producto?.[parte] ?? "0"}.${general?.[parte] ?? "0"}.${sucursal?.[parte] ?? "0"}${listas.map((id) => `.${id.slice(0, 8)}=${cambios.get(ambitoDeLista(id))?.[parte] ?? "0"}`).join("")}`,
    ]),
  );
}

/** Ámbitos que forman la versión de la ficha. */
export const ambitosDeFicha = (
  generalId: string | null,
  branchId: string,
  listas: readonly string[] = [],
) => [
  AMBITO_PRODUCTO,
  ...(generalId ? [ambitoDeLista(generalId)] : []),
  ambitoDeSucursal(branchId),
  ...listas.map(ambitoDeLista),
];

/** Consulta de las fichas de esas partes (sin lo borrado de la sucursal). */
export function consultaDeFicha(
  organizationId: string,
  branchId: string,
  generalId: string | null,
  partes: readonly string[],
  ahora: Date,
  listas: readonly string[] = [],
) {
  const rangos = Prisma.join(
    partes.map((parte) => {
      const { gte, lte } = rangoDeParte(parte);
      return Prisma.sql`(p.id BETWEEN ${gte}::uuid AND ${lte}::uuid)`;
    }),
    " OR ",
  );
  return Prisma.sql`
    SELECT p.id, p.name AS nombre, p.presentation AS presentacion,
      p.concentration AS concentracion, p."activeIngredient" AS droga,
      p.brand AS marca, p."laboratoryId" AS "laboratorioId",
      p."categoryId" AS "categoriaId",
      coalesce((SELECT array_agg(b.code ORDER BY b.code) FROM "ProductBarcode" b
        WHERE b."productId" = p.id), '{}') AS codigos,
      p."isMedication" AS medicamento, p."isGeneric" AS generico,
      p."prescriptionRequired" AS receta, p."saleUnit"::text AS unidad,
      p."priceDivisor" AS divisor, p."splitTargetProductId" AS "abreEn",
      p."splitFactor" AS factor,
      (p.active AND (e.status IS NULL OR e.status = 'ACTIVE')) AS activo,
      pp."amountMinor"::text AS precio,
      (SELECT jsonb_object_agg(pl."priceListId", pl."amountMinor"::text)
        FROM "ProductPrice" pl
        WHERE pl."productId" = p.id AND pl."priceListId" = ANY(${[...listas]}::uuid[])) AS listas,
      coalesce((SELECT sum(l.quantity) FROM "ProductLot" l
        WHERE l."branchId" = ${branchId}::uuid AND l."productId" = p.id
          AND (l."expiresAt" IS NULL OR l."expiresAt" >= ${valeDesde(ahora)})), 0)::int AS disponible
    FROM "Product" p
    LEFT JOIN "ProductBranchState" e
      ON e."branchId" = ${branchId}::uuid AND e."productId" = p.id
    LEFT JOIN "ProductPrice" pp
      ON pp."productId" = p.id AND pp."priceListId" = ${generalId}::uuid
    WHERE p."organizationId" = ${organizationId}::uuid AND (${rangos})
      AND (e.status IS NULL OR e.status <> 'DELETED')
    ORDER BY p.id`;
}
