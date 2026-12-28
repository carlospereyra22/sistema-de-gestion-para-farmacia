import { BadRequestException } from "@nestjs/common";
import { Prisma } from "@prisma/client";

import { valeDesde } from "../inventory/stock-availability";
import { minimoDelProducto, unionesDeMinimo } from "../inventory/stock-minimo";

// Búsqueda de productos en la base (SISTEMA-177). Con 500.000 productos por
// farmacia, Productos, Listas y Ventas ya no bajan el catálogo entero: piden
// una página ya filtrada, contada y ordenada. Las reglas son las mismas que
// aplicaba el navegador (`product-catalog-filters.ts`,
// `catalog-additional-filters.ts`, `product-catalog-metrics.ts` y
// `product-lots.ts` de la web).

export const POR_PAGINA_MAXIMO = 100;
export const PALABRAS_MAXIMAS = 8;

export type FiltroStock = "available" | "out" | "low";
export type FiltroVencimiento =
  "expired" | "expiring" | "expiring-60" | "expiring-30" | "undated";

export type FiltrosProductos = {
  /** Cada palabra, en cualquier orden, en nombre, marca, laboratorio, droga, concentración, presentación o códigos. */
  texto?: string;
  categoryIds?: readonly string[];
  laboratoryId?: string;
  /** Sin estado: activos. Sólo con sucursal: activos o inactivos en ella. */
  estado?: "active" | "inactive";
  stock?: FiltroStock;
  vencimiento?: FiltroVencimiento;
  lote?: string;
  marca?: string;
  tipo?: "medicine" | "other";
  referencia?: "linked" | "unlinked";
  imagen?: "with" | "without";
  /**
   * Para imprimir etiquetas: `internal`, con código interno (SISTEMA-184);
   * `package`, con el código de barras del envase (SISTEMA-214).
   */
  codigo?: "with" | "without" | "internal" | "package";
  /** Sólo medicamentos genéricos (Ventas). */
  generico?: boolean;
  /** Productos que entran en alguna oferta activa (condición ya armada). */
  conOferta?: Prisma.Sql;
  /** Sólo los que tienen precio en esta lista (Listas de precios). */
  enLista?: string;
  /** Sólo los que no tienen precio en esta lista (agregar a una lista). */
  fueraDeLista?: string;
};

/** Normalización de la web (NFD sin marcas, minúsculas): la misma que `texto_busqueda` en la base. */
export const normalizarBusqueda = (texto: string) =>
  texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("es");

/** Palabras de la búsqueda, normalizadas y sin repetir (como mucho 8). */
export function palabrasDeBusqueda(texto: string | undefined): string[] {
  if (!texto) return [];
  return [
    ...new Set(normalizarBusqueda(texto.trim()).split(/\s+/).filter(Boolean)),
  ].slice(0, PALABRAS_MAXIMAS);
}

/** Clave del número de lote: sin mayúsculas, espacios, guiones ni barras. */
export const claveDeLote = (texto: string) =>
  texto.toLocaleLowerCase("es").replace(/[^\p{L}\p{N}]/gu, "");

/** Escapa los comodines de LIKE (`\` es el escape por defecto de PostgreSQL). */
export const escaparLike = (texto: string) => texto.replace(/[\\%_]/g, "\\$&");

/**
 * Condiciones de texto, una por palabra: así PostgreSQL usa el índice de
 * trigramas ("organizationId", "textoBusqueda") para todas juntas.
 */
export function condicionesDeTexto(palabras: readonly string[], alias = "p") {
  const columna = Prisma.raw(`${alias}."textoBusqueda"`);
  return palabras.map(
    (palabra) => Prisma.sql`${columna} LIKE ${`%${escaparLike(palabra)}%`}`,
  );
}

/** Un día en milisegundos, para las ventanas de vencimiento. */
const DIA_MS = 86_400_000;
/** Por vencer: los próximos 90 días, como `stockAvailability`. */
export const DIAS_POR_VENCER = 90;

const ventanas: Record<
  Exclude<FiltroVencimiento, "expired" | "undated">,
  number
> = { expiring: DIAS_POR_VENCER, "expiring-60": 60, "expiring-30": 30 };

/** Condición sobre un lote con stock (alias `l`) para el filtro de vencimiento. */
export function condicionDeVencimiento(
  filtro: FiltroVencimiento,
  ahora: Date,
): Prisma.Sql {
  const hoy = valeDesde(ahora);
  if (filtro === "expired") return Prisma.sql`l."expiresAt" < ${hoy}`;
  if (filtro === "undated") return Prisma.sql`l."expiresAt" IS NULL`;
  const hasta = new Date(hoy.getTime() + ventanas[filtro] * DIA_MS);
  return Prisma.sql`l."expiresAt" >= ${hoy} AND l."expiresAt" <= ${hasta}`;
}

/**
 * Condición del filtro de stock sobre los totales de la sucursal (`fisico`,
 * `vendible`): sin stock mira lo físico (los vencidos siguen siendo stock);
 * stock bajo mira lo vendible, igual que Ventas y la campanita, contra el
 * mínimo de cada producto en la sucursal (SISTEMA-178; necesita
 * `unionesDeMinimo` en el FROM).
 */
export function condicionDeStock(
  filtro: FiltroStock,
  branchId: string,
): Prisma.Sql {
  if (filtro === "available") return Prisma.sql`s.fisico > 0`;
  if (filtro === "out") return Prisma.sql`s.fisico <= 0`;
  return Prisma.sql`s.fisico > 0 AND s.vendible <= ${minimoDelProducto(branchId)}`;
}

/**
 * Condiciones de producto (alias `p`, estado en la sucursal `e`) que no
 * dependen del stock. El texto va aparte (`condicionesDeTexto`).
 */
export function condicionesDeProducto(
  filtros: FiltrosProductos,
  conSucursal: boolean,
  /** Inventario: también lo archivado o borrado que todavía tiene unidades. */
  inventario = false,
): Prisma.Sql[] {
  const condiciones: Prisma.Sql[] = [];
  if (conSucursal && inventario)
    condiciones.push(
      Prisma.sql`((p.active AND (e.status IS NULL OR e.status = 'ACTIVE')) OR s.fisico > 0)`,
    );
  else if (conSucursal) {
    // Lo borrado de la sucursal no se lista; activo = activo en la
    // organización y sin estado o ACTIVE en la sucursal (`armarCatalogo`).
    condiciones.push(Prisma.sql`(e.status IS NULL OR e.status <> 'DELETED')`);
    condiciones.push(
      filtros.estado === "inactive"
        ? Prisma.sql`NOT (p.active AND (e.status IS NULL OR e.status = 'ACTIVE'))`
        : Prisma.sql`p.active AND (e.status IS NULL OR e.status = 'ACTIVE')`,
    );
  } else condiciones.push(Prisma.sql`p.active`);
  if (filtros.categoryIds)
    condiciones.push(
      filtros.categoryIds.length
        ? Prisma.sql`p."categoryId" = ANY(${[...filtros.categoryIds]}::uuid[])`
        : Prisma.sql`FALSE`,
    );
  if (filtros.laboratoryId)
    condiciones.push(
      Prisma.sql`p."laboratoryId" = ${filtros.laboratoryId}::uuid`,
    );
  if (filtros.marca)
    condiciones.push(
      Prisma.sql`lower(coalesce(p.brand, '')) = ${filtros.marca.toLocaleLowerCase("es")}`,
    );
  if (filtros.tipo)
    condiciones.push(
      filtros.tipo === "medicine"
        ? Prisma.sql`p."isMedication"`
        : Prisma.sql`NOT p."isMedication"`,
    );
  if (filtros.referencia) {
    const vinculado = Prisma.sql`(coalesce(p."externalReferenceSource", '') <> '' AND coalesce(p."externalReferenceName", '') <> '')`;
    condiciones.push(
      filtros.referencia === "linked"
        ? vinculado
        : Prisma.sql`NOT ${vinculado}`,
    );
  }
  if (filtros.imagen) {
    const conFoto = Prisma.sql`EXISTS (SELECT 1 FROM "ProductImage" i WHERE i."productId" = p.id)`;
    condiciones.push(
      filtros.imagen === "with" ? conFoto : Prisma.sql`NOT ${conFoto}`,
    );
  }
  if (filtros.codigo === "internal" || filtros.codigo === "package") {
    const clase =
      filtros.codigo === "internal"
        ? Prisma.sql`'INTERNAL'`
        : Prisma.sql`'PACKAGE'`;
    condiciones.push(
      Prisma.sql`EXISTS (SELECT 1 FROM "ProductBarcode" b WHERE b."productId" = p.id AND b.kind = ${clase})`,
    );
  } else if (filtros.codigo) {
    const conCodigo = Prisma.sql`EXISTS (SELECT 1 FROM "ProductBarcode" b WHERE b."productId" = p.id)`;
    condiciones.push(
      filtros.codigo === "with" ? conCodigo : Prisma.sql`NOT ${conCodigo}`,
    );
  }
  if (filtros.generico) condiciones.push(Prisma.sql`p."isGeneric"`);
  if (filtros.conOferta) condiciones.push(filtros.conOferta);
  if (filtros.enLista)
    condiciones.push(
      Prisma.sql`EXISTS (SELECT 1 FROM "ProductPrice" pp WHERE pp."priceListId" = ${filtros.enLista}::uuid AND pp."productId" = p.id)`,
    );
  if (filtros.fueraDeLista)
    condiciones.push(
      Prisma.sql`NOT EXISTS (SELECT 1 FROM "ProductPrice" pp WHERE pp."priceListId" = ${filtros.fueraDeLista}::uuid AND pp."productId" = p.id)`,
    );
  return condiciones;
}

/** Si los filtros necesitan los lotes de la sucursal. */
export const usaStock = (filtros: FiltrosProductos) =>
  Boolean(filtros.stock || filtros.vencimiento || filtros.lote);

/** Página pedida, entre 1 y lo que haya; tamaño entre 1 y 100 (10 por defecto). */
export function paginaPedida(pagina?: number, porPagina?: number) {
  const tamano = Math.min(
    POR_PAGINA_MAXIMO,
    Math.max(1, Math.trunc(porPagina ?? 10) || 10),
  );
  const numero = Math.max(1, Math.trunc(pagina ?? 1) || 1);
  return { numero, tamano, desde: (numero - 1) * tamano };
}

/** Destino de una oferta, como lo arma el motor (`ofertas-motor.ts`). */
type Destino = {
  kind: "PRODUCT" | "CATEGORY" | "LABORATORY";
  id: string;
  exclude: boolean;
  categoryIds?: readonly string[];
};

/**
 * Condición SQL (alias `p`) de "entra en alguna de estas ofertas", con la
 * regla de `productoEntra`: tipo de producto, todos o alguno de los destinos
 * incluidos, y ninguno de los excluidos. Las ofertas son pocas; los productos
 * no se recorren en Node.
 */
export function condicionDeOfertas(
  ofertas: readonly {
    productKind: string;
    allProducts?: boolean;
    targets: readonly Destino[];
  }[],
): Prisma.Sql {
  if (!ofertas.length) return Prisma.sql`FALSE`;
  const coincide = (destinos: readonly Destino[]) => {
    const productos = destinos
      .filter((d) => d.kind === "PRODUCT")
      .map((d) => d.id);
    const laboratorios = destinos
      .filter((d) => d.kind === "LABORATORY")
      .map((d) => d.id);
    const categorias = destinos
      .filter((d) => d.kind === "CATEGORY")
      .flatMap((d) => [...(d.categoryIds ?? [d.id])]);
    const partes: Prisma.Sql[] = [];
    if (productos.length)
      partes.push(Prisma.sql`p.id = ANY(${productos}::uuid[])`);
    if (laboratorios.length)
      partes.push(Prisma.sql`p."laboratoryId" = ANY(${laboratorios}::uuid[])`);
    if (categorias.length)
      partes.push(Prisma.sql`p."categoryId" = ANY(${categorias}::uuid[])`);
    return partes.length
      ? Prisma.sql`(${Prisma.join(partes, " OR ")})`
      : Prisma.sql`FALSE`;
  };
  return Prisma.sql`(${Prisma.join(
    ofertas.map((oferta) => {
      const tipo =
        oferta.productKind === "MEDICATION"
          ? Prisma.sql`p."isMedication"`
          : oferta.productKind === "NON_MEDICATION"
            ? Prisma.sql`NOT p."isMedication"`
            : Prisma.sql`TRUE`;
      const incluidos = oferta.allProducts
        ? Prisma.sql`TRUE`
        : coincide(oferta.targets.filter((d) => !d.exclude));
      const excluidos = coincide(oferta.targets.filter((d) => d.exclude));
      return Prisma.sql`(${tipo} AND ${incluidos} AND NOT ${excluidos})`;
    }),
    " OR ",
  )})`;
}

export type ConsultaDeBusqueda = {
  organizationId: string;
  branchId?: string;
  /** Orden y alcance de la pantalla Inventario (con sucursal). */
  inventario?: boolean;
  filtros: FiltrosProductos;
  ahora: Date;
  pagina: ReturnType<typeof paginaPedida>;
  /** Un renglón por modelo con talles y colores (SISTEMA-184). */
  agrupar?: boolean;
};

export type ResumenDeModelo = {
  modeloId: string;
  nombre: string;
  combinaciones: number;
  /** Unidades vendibles de todas en la sucursal. */
  disponible: number;
  /** No todas valen lo mismo: se muestra «desde». */
  variosPrecios: boolean;
};

/** Totales de cada modelo, de lo que está activo en la sucursal. */
export const consultaDeModelos = (
  modelos: readonly string[],
  branchId: string | undefined,
  ahora: Date,
) => Prisma.sql`
  SELECT m.id AS "modeloId", m.nombre, count(*)::int AS combinaciones,
    coalesce(sum(s.vendible), 0)::int AS disponible,
    count(DISTINCT pp."amountMinor") > 1 AS "variosPrecios"
  FROM "ProductoModelo" m
  JOIN "Product" p ON p."modeloId" = m.id AND p.active
  LEFT JOIN "ProductBranchState" e
    ON e."branchId" = ${branchId ?? null}::uuid AND e."productId" = p.id
  LEFT JOIN "PriceList" g
    ON g."organizationId" = m."organizationId" AND g.name = 'Precio general'
  LEFT JOIN "ProductPrice" pp ON pp."priceListId" = g.id AND pp."productId" = p.id
  LEFT JOIN LATERAL (
    SELECT sum(l.quantity) AS vendible FROM "ProductLot" l
    WHERE l."branchId" = ${branchId ?? null}::uuid AND l."productId" = p.id
      AND (l."expiresAt" IS NULL OR l."expiresAt" >= ${valeDesde(ahora)})
  ) s ON TRUE
  WHERE m.id = ANY(${[...modelos]}::uuid[])
    AND (e.status IS NULL OR e.status = 'ACTIVE')
  GROUP BY m.id`;

/**
 * Las dos consultas de una búsqueda: los ids de la página (ordenados por
 * nombre) y el total. Medido con 500.000 productos (RENDIMIENTO.md):
 *
 * - Con texto, los candidatos salen primero del índice de trigramas en una CTE
 *   materializada y después se ordenan. Con `ORDER BY name LIMIT` directo,
 *   PostgreSQL recorría el índice por nombre filtrando: 6–7 s con una palabra
 *   común; así, 15–140 ms.
 * - Sin texto se recorre por nombre con el índice ("organizationId", name).
 * - Los totales de stock de la sucursal se agrupan una vez por consulta.
 */
export function consultasDeBusqueda({
  organizationId,
  branchId,
  filtros,
  ahora,
  pagina,
  inventario = false,
  agrupar = false,
}: ConsultaDeBusqueda) {
  const palabras = palabrasDeBusqueda(filtros.texto);
  const conSucursal = Boolean(branchId);
  const enInventario = conSucursal && inventario;
  const stock = conSucursal && (usaStock(filtros) || enInventario);
  const condiciones = [
    Prisma.sql`p."organizationId" = ${organizationId}::uuid`,
    ...condicionesDeTexto(palabras),
    ...condicionesDeProducto(filtros, conSucursal, enInventario),
  ];
  if (stock && filtros.stock)
    condiciones.push(condicionDeStock(filtros.stock, branchId!));
  const lotes: Prisma.Sql[] = [];
  if (stock && filtros.vencimiento)
    lotes.push(condicionDeVencimiento(filtros.vencimiento, ahora));
  const clave = filtros.lote ? claveDeLote(filtros.lote) : "";
  if (stock && clave)
    lotes.push(
      Prisma.sql`lower(regexp_replace(l.number, '[^[:alnum:]]', '', 'g')) LIKE ${`%${escaparLike(clave)}%`}`,
    );
  if (lotes.length)
    condiciones.push(Prisma.sql`EXISTS (
      SELECT 1 FROM "ProductLot" l
      WHERE l."branchId" = ${branchId}::uuid AND l."productId" = p.id
        AND l.quantity > 0 AND ${Prisma.join(lotes, " AND ")})`);
  const estado = conSucursal
    ? Prisma.sql`LEFT JOIN "ProductBranchState" e
        ON e."branchId" = ${branchId}::uuid AND e."productId" = p.id`
    : Prisma.empty;
  const totales = stock
    ? Prisma.sql`LEFT JOIN (
        SELECT "productId",
          sum(quantity) AS fisico,
          sum(quantity) FILTER (WHERE "expiresAt" IS NULL OR "expiresAt" >= ${valeDesde(ahora)}) AS vendible
        FROM "ProductLot" WHERE "branchId" = ${branchId}::uuid
        GROUP BY "productId"
      ) s0 ON s0."productId" = p.id
      CROSS JOIN LATERAL (
        SELECT coalesce(s0.fisico, 0) AS fisico, coalesce(s0.vendible, 0) AS vendible
      ) s`
    : Prisma.empty;
  // Inventario: el lote que manda en cada producto (como `leadingLot` de la
  // web): primero los que vencen dentro de 90 días, después los normales (los
  // sin fecha al final) y por último los vencidos.
  const hasta = new Date(valeDesde(ahora).getTime() + DIAS_POR_VENCER * DIA_MS);
  const lider = enInventario
    ? Prisma.sql`LEFT JOIN (
        SELECT DISTINCT ON ("productId") "productId",
          CASE WHEN "expiresAt" IS NULL THEN 1 WHEN "expiresAt" < ${valeDesde(ahora)} THEN 2
            WHEN "expiresAt" <= ${hasta} THEN 0 ELSE 1 END AS grupo,
          "expiresAt" AS venc
        FROM "ProductLot" WHERE "branchId" = ${branchId}::uuid AND quantity > 0
        ORDER BY "productId", 2, "expiresAt" NULLS LAST
      ) li ON li."productId" = p.id`
    : Prisma.empty;
  const donde = Prisma.join(condiciones, " AND ");
  // Mínimos de la sucursal: sólo hacen falta para "stock bajo" (SISTEMA-178).
  const minimos =
    stock && filtros.stock === "low"
      ? unionesDeMinimo(branchId!)
      : Prisma.empty;
  const desde = Prisma.sql`FROM "Product" p ${estado} ${totales} ${minimos} ${lider} WHERE ${donde}`;
  if (agrupar && !enInventario) {
    const c = Prisma.sql`WITH c AS MATERIALIZED (SELECT p.id, p.name, p."modeloId" ${desde})`;
    return {
      pagina: Prisma.sql`${c}
        SELECT id, "modeloId", encontradas FROM (
          SELECT DISTINCT ON (coalesce("modeloId", id)) id, name, "modeloId",
            count(*) OVER (PARTITION BY coalesce("modeloId", id))::int AS encontradas
          FROM c ORDER BY coalesce("modeloId", id), name, id
        ) g ORDER BY name, id
        LIMIT ${pagina.tamano} OFFSET ${pagina.desde}`,
      total: Prisma.sql`${c} SELECT count(DISTINCT coalesce("modeloId", id))::int AS total FROM c`,
    };
  }
  if (palabras.length) {
    const candidatos = enInventario
      ? Prisma.sql`WITH c AS MATERIALIZED (SELECT p.id, p.name, li.grupo, li.venc ${desde})`
      : Prisma.sql`WITH c AS MATERIALIZED (SELECT p.id, p.name ${desde})`;
    const orden = enInventario
      ? Prisma.sql`(grupo IS NULL), grupo, venc NULLS LAST, name, id`
      : Prisma.sql`name, id`;
    return {
      pagina: Prisma.sql`${candidatos}
        SELECT id FROM c ORDER BY ${orden}
        LIMIT ${pagina.tamano} OFFSET ${pagina.desde}`,
      total: Prisma.sql`${candidatos} SELECT count(*)::int AS total FROM c`,
    };
  }
  const orden = enInventario
    ? Prisma.sql`(li.grupo IS NULL), li.grupo, li.venc NULLS LAST, p.name, p.id`
    : Prisma.sql`p.name, p.id`;
  return {
    pagina: Prisma.sql`SELECT p.id ${desde}
      ORDER BY ${orden} LIMIT ${pagina.tamano} OFFSET ${pagina.desde}`,
    total: Prisma.sql`SELECT count(*)::int AS total ${desde}`,
  };
}

/** Ids de producto pedidos por la web: "id,id,..." (hasta 200), o nada. */
export function idsDeProductos(
  texto: string | undefined,
): string[] | undefined {
  if (texto === undefined) return undefined;
  const ids = [
    ...new Set(
      texto
        .toLowerCase()
        .split(",")
        .map((id) => id.trim()),
    ),
  ].filter(Boolean);
  if (
    ids.length > 200 ||
    ids.some(
      (id) =>
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(
          id,
        ),
    )
  )
    throw new BadRequestException("Pedí hasta 200 productos válidos.");
  return ids;
}
