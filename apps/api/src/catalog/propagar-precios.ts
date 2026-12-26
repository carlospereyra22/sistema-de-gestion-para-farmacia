import { Prisma } from "@prisma/client";
import { FUENTE_SIN_ACTUALIZACION } from "./fuente-sin-actualizacion";

/**
 * Aplica los PVP a los productos de todas las farmacias desde la base de datos
 * (SISTEMA-138). Muchos productos apuntan al mismo remedio: la referencia se
 * busca una vez por vínculo distinto y PostgreSQL la cruza con los productos.
 * Nunca se manda la lista de productos en una consulta: los valores viajan en
 * arreglos, que cuentan como un solo parámetro (Prisma admite 32.767).
 */

/** Lo que identifica al remedio en un producto. Vacío equivale a sin dato. */
export type Vinculo = {
  fuente: string;
  nombre: string;
  presentacion: string;
  codigo: string;
};
export type VinculoConProductos = Vinculo & { productos: number };

/** PVP encontrado para un vínculo, en centavos. */
export type PrecioDeVinculo = {
  vinculo: Vinculo;
  montoMinor: bigint;
  /** Fecha que informa la fuente, si es válida. */
  fecha: Date | null;
  fuente: string;
  presentacion: string;
};

export type ProductoPorCambiar = {
  id: string;
  organizationId: string;
  /** Posición en la lista de precios. */
  precio: number;
  /** El precio fraccionado no se puede calcular con su configuración. */
  invalido: boolean;
};

type Cliente = Pick<Prisma.TransactionClient, "$queryRaw" | "$executeRaw">;
type Base = Cliente & {
  $transaction<T>(
    operacion: (tx: Prisma.TransactionClient) => Promise<T>,
    opciones?: { maxWait?: number; timeout?: number },
  ): Promise<T>;
};

const FUENTES = ["official", "preciosderemedios", "alfabeta", "listas"];
export const PRODUCTOS_POR_TANDA = 500;
const MAXIMO_MINOR = 999_999_999_999n;

const deLaFarmacia = (organizationId?: string) =>
  organizationId
    ? Prisma.sql`AND p."organizationId" = ${organizationId}::uuid`
    : Prisma.empty;

const mismoVinculo = Prisma.sql`
  p."externalReferenceSource" = r.fuente
  AND p."externalReferenceName" = r.nombre
  AND COALESCE(p."externalReferencePresentation", '') = r.presentacion
  AND COALESCE(p."externalReferenceBarcode", '') = r.codigo`;

/**
 * La misma cuenta que `expectedSalePrice` (fractional-price.ts): NULL si el
 * precio no es automático y -1 si la configuración no permite calcularlo. Los
 * tests de integración comparan las dos.
 */
const precioDeVenta = Prisma.sql`
  CASE
    WHEN p."priceManual" THEN NULL
    WHEN p."priceDivisor" IS NOT NULL THEN
      CASE
        WHEN r.monto > ${MAXIMO_MINOR}::bigint
          OR p."priceDivisor" NOT BETWEEN 1 AND 1000000
          OR p."priceMarkupBps" NOT BETWEEN 0 AND 1000000 THEN -1
        WHEN (r.monto * (10000 + p."priceMarkupBps") + p."priceDivisor"::bigint * 10000 / 2)
          / (p."priceDivisor"::bigint * 10000) > ${MAXIMO_MINOR}::bigint THEN -1
        ELSE (r.monto * (10000 + p."priceMarkupBps") + p."priceDivisor"::bigint * 10000 / 2)
          / (p."priceDivisor"::bigint * 10000)
      END
    WHEN p."aumentoPvpMinor" IS NOT NULL THEN
      CASE
        WHEN round(r.monto::numeric * p."aumentoPrecioMinor" / p."aumentoPvpMinor") > ${MAXIMO_MINOR}::bigint THEN -1
        ELSE round(r.monto::numeric * p."aumentoPrecioMinor" / p."aumentoPvpMinor")::bigint
      END
    WHEN p."saleUnit"::text = 'BOX' THEN r.monto
  END`;

/** Vínculos distintos de los productos activos y cuántos productos los usan. */
export function vinculosEnUso(
  db: Cliente,
  organizationId?: string,
): Promise<VinculoConProductos[]> {
  return db.$queryRaw<VinculoConProductos[]>(Prisma.sql`
    SELECT p."externalReferenceSource" AS fuente,
      p."externalReferenceName" AS nombre,
      COALESCE(p."externalReferencePresentation", '') AS presentacion,
      COALESCE(p."externalReferenceBarcode", '') AS codigo,
      count(*)::int AS productos
    FROM "Product" p
    WHERE p.active AND p."externalReferenceName" IS NOT NULL
      AND p."externalReferenceSource" = ANY(${FUENTES}::text[])
      ${deLaFarmacia(organizationId)}
    GROUP BY 1, 2, 3, 4`);
}

/** Sólo los productos a los que les cambia la referencia o el precio de venta. */
export function productosPorCambiar(
  db: Cliente,
  precios: PrecioDeVinculo[],
  organizationId?: string,
): Promise<ProductoPorCambiar[]> {
  if (!precios.length) return Promise.resolve([]);
  return db.$queryRaw<ProductoPorCambiar[]>(Prisma.sql`
    WITH r AS (${tablaDePrecios(precios)}),
    calculado AS (
      SELECT p.id, p."organizationId", r.orden,
        p."externalReferencePriceMinor" IS DISTINCT FROM r.monto AS cambia_referencia,
        ${precioDeVenta} AS venta
      FROM r JOIN "Product" p ON ${mismoVinculo}
      WHERE p.active ${deLaFarmacia(organizationId)}
    )
    SELECT c.id, c."organizationId", (c.orden - 1)::int AS precio,
      COALESCE(c.venta = -1, false) AS invalido
    FROM calculado c
    LEFT JOIN "PriceList" l
      ON l."organizationId" = c."organizationId" AND l.name = 'Precio general'
    LEFT JOIN "ProductPrice" pp
      ON pp."productId" = c.id AND pp."priceListId" = l.id
    WHERE c.cambia_referencia
      OR (c.venta IS NOT NULL AND pp."amountMinor" IS DISTINCT FROM c.venta)
    ORDER BY c."organizationId", c.id`);
}

/**
 * Cambia una tanda de una farmacia en una transacción corta: referencia,
 * precio general, auditoría y registro de la corrida. Bloquea los productos y
 * vuelve a mirar el vínculo, el precio y la marca manual antes de escribir.
 * Devuelve cuántos cambiaron.
 */
export async function aplicarTanda(
  db: Base,
  runId: string,
  organizationId: string,
  productos: ProductoPorCambiar[],
  precios: PrecioDeVinculo[],
): Promise<number> {
  const ids = productos.map((producto) => producto.id);
  const revisado = new Date();
  return db.$transaction(
    async (tx) => {
      // En una consulta aparte: lo que sigue ya ve lo que confirmó quien tenía
      // el producto tomado. El orden evita bloqueos cruzados.
      await tx.$queryRaw`
        SELECT id FROM "Product"
        WHERE id = ANY(${ids}::uuid[]) AND "organizationId" = ${organizationId}::uuid
        ORDER BY id FOR NO KEY UPDATE`;
      const [lista] = await tx.$queryRaw<{ id: string }[]>`
        INSERT INTO "PriceList" (id, "organizationId", name, "updatedAt")
        SELECT gen_random_uuid(), ${organizationId}::uuid, 'Precio general', now()
        WHERE EXISTS (
          SELECT 1 FROM "Product"
          WHERE id = ANY(${ids}::uuid[]) AND NOT "priceManual"
            AND ("priceDivisor" IS NOT NULL OR "aumentoPvpMinor" IS NOT NULL
              OR "saleUnit"::text = 'BOX'))
        ON CONFLICT ("organizationId", name) DO UPDATE SET name = EXCLUDED.name
        RETURNING id`;
      const listaId = lista?.id ?? null;
      const usados = productos.map((producto) => precios[producto.precio]!);
      const [resultado] = await tx.$queryRaw<{ cambiados: number }[]>(
        Prisma.sql`
        WITH r AS (${tablaDePrecios(usados, ids)}),
        plan AS MATERIALIZED (
          SELECT p.id, r.monto, r.fecha, r.fuente_precio, r.presentacion_precio,
            p."priceDivisor" AS divisor, p."priceMarkupBps" AS recargo,
            p."externalReferencePriceMinor" AS referencia_antes,
            p."aumentoPrecioMinor" AS aumento_precio, p."aumentoPvpMinor" AS aumento_pvp,
            pp."amountMinor" AS venta_antes,
            ${precioDeVenta} AS venta
          FROM r JOIN "Product" p ON p.id = r.id AND ${mismoVinculo}
          LEFT JOIN "ProductPrice" pp
            ON pp."productId" = p.id AND pp."priceListId" = ${listaId}::uuid
          WHERE p.active AND p."organizationId" = ${organizationId}::uuid
        ),
        cambios AS MATERIALIZED (
          SELECT *, referencia_antes IS DISTINCT FROM monto AS cambia_referencia,
            venta IS NOT NULL AND venta_antes IS DISTINCT FROM venta AS cambia_venta
          FROM plan
          WHERE venta IS DISTINCT FROM -1
            AND (referencia_antes IS DISTINCT FROM monto
              OR (venta IS NOT NULL AND venta_antes IS DISTINCT FROM venta))
        ),
        referencias AS (
          UPDATE "Product" p SET
            "externalReferencePriceMinor" = c.monto,
            "externalReferenceUpdatedAt" = c.fecha,
            "externalReferenceCheckedAt" = ${revisado}::timestamptz,
            "updatedAt" = ${revisado}::timestamptz
          FROM cambios c WHERE p.id = c.id
        ),
        ventas AS (
          INSERT INTO "ProductPrice" ("productId", "priceListId", "amountMinor", "updatedAt")
          SELECT id, ${listaId}::uuid, venta, ${revisado}::timestamptz
          FROM cambios WHERE cambia_venta
          ON CONFLICT ("productId", "priceListId") DO UPDATE
            SET "amountMinor" = EXCLUDED."amountMinor", "updatedAt" = EXCLUDED."updatedAt"
        ),
        auditoria AS (
          INSERT INTO "AuditLog" (id, "organizationId", "entityType", "entityId", action, "before", "after")
          SELECT gen_random_uuid(), ${organizationId}::uuid, 'PRODUCT', id, 'PRODUCT_PRICE_SYNCED',
            jsonb_build_object('amountMinor', venta_antes::text),
            jsonb_build_object(
              'amountMinor', venta::text,
              'divisor', divisor,
              'markupBps', recargo,
              'aumentoPrecioMinor', aumento_precio::text,
              'aumentoPvpMinor', aumento_pvp::text,
              'referencePriceMinor', monto::text,
              'priceListId', ${listaId}::text,
              'source', fuente_precio,
              'presentation', presentacion_precio,
              'runId', ${runId}::text)
          FROM cambios WHERE cambia_venta
          UNION ALL
          SELECT gen_random_uuid(), ${organizationId}::uuid, 'PRODUCT', id, 'EXTERNAL_REFERENCE_PRICE_UPDATED',
            jsonb_build_object('externalReferencePriceMinor', referencia_antes::text),
            jsonb_build_object(
              'externalReferencePriceMinor', monto,
              'source', fuente_precio,
              'checkedAt', ${revisado.toISOString()}::text,
              'runId', ${runId}::text)
          FROM cambios WHERE cambia_referencia
        ),
        registro AS (
          INSERT INTO "PriceRefreshChange" (id, "runId", "organizationId", "productId", "priceListId",
            "beforeAmountMinor", "afterAmountMinor", "beforeReferenceMinor", "afterReferenceMinor")
          SELECT gen_random_uuid(), ${runId}::uuid, ${organizationId}::uuid, id,
            CASE WHEN cambia_venta THEN ${listaId}::uuid END,
            CASE WHEN cambia_venta THEN venta_antes END,
            CASE WHEN cambia_venta THEN venta END,
            referencia_antes, monto
          FROM cambios
        )
        SELECT count(*)::int AS cambiados FROM cambios`,
      );
      return resultado?.cambiados ?? 0;
    },
    { maxWait: 15_000, timeout: 30_000 },
  );
}

/**
 * Primera revisión de los vinculados que todavía no tenían ninguna. A los demás
 * que no cambiaron no se les escribe nada: con muchas farmacias era lo que más
 * tardaba de la corrida y, al tocar `updatedAt`, cada PC volvía a bajar esos
 * productos dos veces por día. La última revisión de todos queda una sola vez,
 * en `PriceRefreshRun`.
 */
export async function marcarRevisados(
  db: Cliente,
  precios: PrecioDeVinculo[],
  revisado: Date,
  organizationId?: string,
): Promise<void> {
  if (!precios.length) return;
  await db.$executeRaw(Prisma.sql`
    WITH r AS (${tablaDePrecios(precios)})
    UPDATE "Product" p SET "externalReferenceCheckedAt" = ${revisado}::timestamptz
    FROM r
    WHERE ${mismoVinculo} AND p.active ${deLaFarmacia(organizationId)}
      AND p."externalReferenceCheckedAt" IS NULL
      AND p."externalReferencePriceMinor" = r.monto`);
}

/**
 * Los vinculados a Precios de Remedios toman la fuente que hoy da su precio
 * (SISTEMA-165): el padrón si ya los incorporó, o AlfaBeta. Mismo nombre,
 * presentación y código; sólo cambia la fuente. Devuelve cuántos pasaron.
 */
export async function pasarDeFuente(
  db: Cliente,
  precios: PrecioDeVinculo[],
  organizationId?: string,
): Promise<number> {
  const pasan = precios.filter(
    (precio) =>
      precio.vinculo.fuente === FUENTE_SIN_ACTUALIZACION &&
      precio.fuente !== FUENTE_SIN_ACTUALIZACION,
  );
  if (!pasan.length) return 0;
  const [resultado] = await db.$queryRaw<{ pasaron: number }[]>(Prisma.sql`
    WITH r AS (${tablaDePrecios(pasan)}),
    cambiados AS (
      UPDATE "Product" p
      SET "externalReferenceSource" = r.fuente_precio, "updatedAt" = now()
      FROM r WHERE ${mismoVinculo} AND p.active ${deLaFarmacia(organizationId)}
      RETURNING p.id, p."organizationId", r.fuente AS antes, r.fuente_precio AS despues
    ),
    auditoria AS (
      INSERT INTO "AuditLog" (id, "organizationId", "entityType", "entityId", action, "before", "after")
      SELECT gen_random_uuid(), "organizationId", 'PRODUCT', id, 'EXTERNAL_REFERENCE_SOURCE_UPDATED',
        jsonb_build_object('externalReferenceSource', antes),
        jsonb_build_object('externalReferenceSource', despues)
      FROM cambiados
    )
    SELECT count(*)::int AS pasaron FROM cambiados`);
  return resultado?.pasaron ?? 0;
}

/** Tandas de una sola farmacia: si una falla, no arrastra a las demás. */
export function tandasPorFarmacia(
  productos: ProductoPorCambiar[],
  tamano = PRODUCTOS_POR_TANDA,
): ProductoPorCambiar[][] {
  const tandas: ProductoPorCambiar[][] = [];
  for (const producto of productos) {
    const actual = tandas.at(-1);
    if (
      actual &&
      actual.length < tamano &&
      actual[0]!.organizationId === producto.organizationId
    )
      actual.push(producto);
    else tandas.push([producto]);
  }
  return tandas;
}

function tablaDePrecios(precios: PrecioDeVinculo[], ids?: string[]) {
  const columna = (valor: (precio: PrecioDeVinculo) => string) =>
    precios.map(valor);
  return Prisma.sql`
    SELECT x.id, x.fuente, x.nombre, x.presentacion, x.codigo, x.monto,
      NULLIF(x.fecha, '')::timestamptz AS fecha, x.fuente_precio,
      x.presentacion_precio, x.orden
    FROM unnest(
      ${ids ?? []}::uuid[],
      ${columna((p) => p.vinculo.fuente)}::text[],
      ${columna((p) => p.vinculo.nombre)}::text[],
      ${columna((p) => p.vinculo.presentacion)}::text[],
      ${columna((p) => p.vinculo.codigo)}::text[],
      ${precios.map((p) => p.montoMinor)}::bigint[],
      ${columna((p) => p.fecha?.toISOString() ?? "")}::text[],
      ${columna((p) => p.fuente)}::text[],
      ${columna((p) => p.presentacion)}::text[]
    ) WITH ORDINALITY AS x(id, fuente, nombre, presentacion, codigo, monto,
      fecha, fuente_precio, presentacion_precio, orden)`;
}
