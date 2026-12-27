import { Prisma } from "@prisma/client";
import {
  ESCALA_MONOTRIBUTO_INICIAL,
  ESCALA_MONOTRIBUTO_VIGENTE_DESDE,
  ALICUOTA_BP,
  ivaContenido,
  type Categoria,
  type CategoriaMonotributo,
} from "./impuestos-reglas";

/** Datos fiscales de un mes, leídos de ventas, ARCA y compras (SISTEMA-151). */

type Tx = Prisma.TransactionClient;

export type RangoDelMes = {
  desde: Date;
  hasta: Date;
  primerDia: string;
  ultimoDia: string;
};

export type DatosFiscalesDelMes = {
  /** Ventas del mes menos anulaciones y notas de crédito del mes. */
  ventasNetasMinor: bigint;
  /** Facturado en ARCA (producción) menos notas de crédito electrónicas. */
  facturadoMinor: bigint;
  /** IVA contenido en las ventas del mes, menos el de sus anulaciones. */
  debitoVentasMinor: bigint;
  /** IVA contenido en las notas de crédito del mes. */
  debitoDevolucionesMinor: bigint;
  /** Vendido de productos sin alícuota cargada (se toma al 21 %). */
  sinAlicuotaMinor: bigint;
  /** Libro IVA compras del mes (facturas por fecha de emisión). */
  creditoMinor: bigint;
  percepcionIvaMinor: bigint;
  percepcionIibbMinor: bigint;
  /** Facturas de proveedor del mes sin IVA cargado. */
  comprasSinIva: number;
};

/**
 * IVA por alícuota de un grupo de renglones de venta. Vale la guardada al
 * vender; en las ventas anteriores a SISTEMA-207, la que tiene hoy el producto.
 */
function ivaDeRenglones(filas: { alicuota: string; importe: bigint }[]) {
  let iva = 0n;
  let sinAlicuota = 0n;
  for (const fila of filas) {
    const bp = ALICUOTA_BP[fila.alicuota];
    if (bp === undefined) {
      // Sin alícuota cargada: se toma el 21 %, lo más prudente.
      sinAlicuota += fila.importe;
      iva += ivaContenido(fila.importe, 2100);
    } else iva += ivaContenido(fila.importe, bp);
  }
  return { iva, sinAlicuota };
}

export async function datosFiscalesDelMes(
  tx: Tx,
  organizationId: string,
  rango: RangoDelMes,
): Promise<DatosFiscalesDelMes> {
  const org = organizationId;
  const { desde, hasta } = rango;
  const [ventas] = await tx.$queryRaw<
    { vendidas: bigint; anuladas: bigint; devueltas: bigint }[]
  >`
    SELECT
      coalesce((SELECT sum(s."totalMinor") FROM "Sale" s
        WHERE s."organizationId" = ${org}::uuid AND s.status IN ('COMPLETED', 'CANCELLED')
          AND s."completedAt" >= ${desde} AND s."completedAt" < ${hasta}), 0)::bigint AS vendidas,
      coalesce((SELECT sum(s."totalMinor") FROM "Sale" s
        JOIN LATERAL (SELECT al."createdAt" FROM "AuditLog" al WHERE al."entityType" = 'SALE'
          AND al."entityId" = s.id AND al.action = 'CANCELLED'
          ORDER BY al."createdAt" DESC LIMIT 1) a ON true
        WHERE s."organizationId" = ${org}::uuid AND s.status = 'CANCELLED'
          AND s."completedAt" IS NOT NULL
          AND a."createdAt" >= ${desde} AND a."createdAt" < ${hasta}), 0)::bigint AS anuladas,
      coalesce((SELECT sum(r."totalMinor") FROM "CustomerReturn" r
        WHERE r."organizationId" = ${org}::uuid
          AND r."createdAt" >= ${desde} AND r."createdAt" < ${hasta}), 0)::bigint AS devueltas`;
  const [facturas] = await tx.$queryRaw<{ facturado: bigint }[]>`
    SELECT coalesce(sum(CASE WHEN d.kind = 'CREDIT_NOTE' THEN -d."totalMinor" ELSE d."totalMinor" END), 0)::bigint
      AS facturado
    FROM "FiscalDocument" d
    WHERE d."organizationId" = ${org}::uuid AND d.environment = 'PRODUCTION'
      AND d.status = 'AUTHORIZED'
      AND d.date >= ${rango.primerDia.split("-").join("")}
      AND d.date <= ${rango.ultimoDia.split("-").join("")}`;
  const renglonesVendidos = await tx.$queryRaw<
    { alicuota: string; importe: bigint }[]
  >`
    SELECT coalesce(si."vatRate"::text, p."vatRate"::text, 'SIN_DATO') AS alicuota,
      sum(si."unitPriceMinor" * si.quantity - si."discountMinor")::bigint AS importe
    FROM "SaleItem" si JOIN "Sale" s ON s.id = si."saleId"
    LEFT JOIN "Product" p ON p.id = si."productId"
    WHERE s."organizationId" = ${org}::uuid AND s.status IN ('COMPLETED', 'CANCELLED')
      AND s."completedAt" >= ${desde} AND s."completedAt" < ${hasta}
    GROUP BY 1`;
  const renglonesAnulados = await tx.$queryRaw<
    { alicuota: string; importe: bigint }[]
  >`
    SELECT coalesce(si."vatRate"::text, p."vatRate"::text, 'SIN_DATO') AS alicuota,
      sum(si."unitPriceMinor" * si.quantity - si."discountMinor")::bigint AS importe
    FROM "SaleItem" si JOIN "Sale" s ON s.id = si."saleId"
    LEFT JOIN "Product" p ON p.id = si."productId"
    JOIN LATERAL (SELECT al."createdAt" FROM "AuditLog" al WHERE al."entityType" = 'SALE'
      AND al."entityId" = s.id AND al.action = 'CANCELLED'
      ORDER BY al."createdAt" DESC LIMIT 1) a ON true
    WHERE s."organizationId" = ${org}::uuid AND s.status = 'CANCELLED'
      AND s."completedAt" IS NOT NULL
      AND a."createdAt" >= ${desde} AND a."createdAt" < ${hasta}
    GROUP BY 1`;
  const renglonesDevueltos = await tx.$queryRaw<
    { alicuota: string; importe: bigint }[]
  >`
    SELECT coalesce(si."vatRate"::text, p."vatRate"::text, 'SIN_DATO') AS alicuota,
      sum(coalesce(ri."amountMinor",
        (si."unitPriceMinor" * si.quantity - si."discountMinor") * ri.quantity / greatest(si.quantity, 1)))::bigint
        AS importe
    FROM "CustomerReturnItem" ri JOIN "CustomerReturn" r ON r.id = ri."customerReturnId"
    JOIN "SaleItem" si ON si.id = ri."saleItemId"
    LEFT JOIN "Product" p ON p.id = si."productId"
    WHERE r."organizationId" = ${org}::uuid
      AND r."createdAt" >= ${desde} AND r."createdAt" < ${hasta}
    GROUP BY 1`;
  const [compras] = await tx.$queryRaw<
    {
      credito: bigint;
      percepcionIva: bigint;
      percepcionIibb: bigint;
      sinIva: number;
    }[]
  >`
    SELECT coalesce(sum(ic."ivaMinor"), 0)::bigint AS credito,
      coalesce(sum(ic."percepcionIvaMinor"), 0)::bigint AS "percepcionIva",
      coalesce(sum(ic."percepcionIibbMinor"), 0)::bigint AS "percepcionIibb",
      count(*) FILTER (WHERE ic."invoiceId" IS NULL)::int AS "sinIva"
    FROM "SupplierPayableInvoice" i LEFT JOIN "IvaCompra" ic ON ic."invoiceId" = i.id
    WHERE i."organizationId" = ${org}::uuid AND i."amountMinor" > 0
      AND i."issuedOn" >= ${rango.primerDia}::date AND i."issuedOn" <= ${rango.ultimoDia}::date`;
  const vendido = ivaDeRenglones(renglonesVendidos);
  const anulado = ivaDeRenglones(renglonesAnulados);
  const devuelto = ivaDeRenglones(renglonesDevueltos);
  return {
    ventasNetasMinor: ventas!.vendidas - ventas!.anuladas - ventas!.devueltas,
    facturadoMinor: facturas!.facturado,
    debitoVentasMinor: vendido.iva - anulado.iva,
    debitoDevolucionesMinor: devuelto.iva,
    sinAlicuotaMinor: vendido.sinAlicuota - anulado.sinAlicuota,
    creditoMinor: compras!.credito,
    percepcionIvaMinor: compras!.percepcionIva,
    percepcionIibbMinor: compras!.percepcionIibb,
    comprasSinIva: compras!.sinIva,
  };
}

/** Escala del monotributo de la farmacia; la primera vez, la vigente. */
export async function escalaMonotributo(
  tx: Tx,
  organizationId: string,
  modo: "inicializar" | "soloLectura" = "inicializar",
): Promise<(CategoriaMonotributo & { vigenteDesde: string })[]> {
  let filas = await tx.categoriaMonotributo.findMany({
    where: { organizationId },
  });
  // La pantalla de inicio y las vistas previas no inicializan el módulo.
  if (!filas.length && modo === "soloLectura")
    return ESCALA_MONOTRIBUTO_INICIAL.map((item) => ({
      ...item,
      vigenteDesde: ESCALA_MONOTRIBUTO_VIGENTE_DESDE,
    }));
  if (!filas.length) {
    await tx.categoriaMonotributo.createMany({
      data: ESCALA_MONOTRIBUTO_INICIAL.map((item) => ({
        organizationId,
        categoria: item.categoria,
        topeMinor: item.topeMinor,
        cuotaMinor: item.cuotaMinor,
        vigenteDesde: new Date(
          `${ESCALA_MONOTRIBUTO_VIGENTE_DESDE}T00:00:00.000Z`,
        ),
      })),
      skipDuplicates: true,
    });
    filas = await tx.categoriaMonotributo.findMany({
      where: { organizationId },
    });
  }
  return filas
    .map((fila) => ({
      categoria: fila.categoria as Categoria,
      topeMinor: fila.topeMinor,
      cuotaMinor: fila.cuotaMinor,
      vigenteDesde: fila.vigenteDesde.toISOString().slice(0, 10),
    }))
    .sort((a, b) => a.categoria.localeCompare(b.categoria));
}
