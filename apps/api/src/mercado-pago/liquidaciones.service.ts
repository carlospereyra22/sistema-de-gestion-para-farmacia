import { Injectable, Logger } from "@nestjs/common";

import { PrismaService } from "../prisma/prisma.service";
import { MercadoPagoConexionService } from "./conexion.service";
import { MercadoPagoCliente, MercadoPagoError } from "./mercado-pago-cliente";
import {
  estadoDeLiquidacion,
  liquidacionDePago,
  netoQueQueda,
  proximaConsulta,
  tarifarioDeCobros,
} from "./liquidacion";

/** Cobros por página en Tesorería → Mercado Pago. */
const POR_PAGINA = 30;
/** Días de cobros que se usan para el tarifario. */
const DIAS_DE_TARIFARIO = 90;

/** Cobros que se miran por vuelta del worker. */
const POR_VUELTA = 25;
/** Después de esto ya no se vuelve a consultar un cobro. */
const DIAS_DE_SEGUIMIENTO = 180;

type Cobro = {
  origen: "QR" | "CATALOGO";
  cobroId: string;
  organizationId: string;
  mpUserId: string;
  saleId: string | null;
};

/**
 * Liquidaciones de Mercado Pago (SISTEMA-179): por cada cobro acreditado (QR
 * de Ventas o catálogo online) se consulta el pago en Mercado Pago y se guarda
 * lo cobrado, la comisión, el costo de las cuotas sin interés, las retenciones,
 * el neto y cuándo se libera. Se vuelve a mirar hasta que se libera la plata y
 * cada vez que hay una devolución. Corre en el worker; nada se carga a mano.
 */
@Injectable()
export class MercadoPagoLiquidacionesService {
  private readonly logger = new Logger("MercadoPagoLiquidaciones");

  constructor(
    private readonly prisma: PrismaService,
    private readonly conexion: MercadoPagoConexionService,
    private readonly cliente: MercadoPagoCliente,
  ) {}

  /** Cobros sin liquidación todavía y liquidaciones para volver a mirar. */
  async pendientes(ahora = new Date(), organizationId?: string) {
    const desde = new Date(ahora.getTime() - DIAS_DE_SEGUIMIENTO * 86_400_000);
    const deLaOrg = organizationId ? { organizationId } : {};
    const org = organizationId ?? null;
    const [qr, catalogo, revisar] = await Promise.all([
      this.prisma.$queryRaw<
        {
          id: string;
          organizationId: string;
          mpUserId: string;
          saleId: string | null;
        }[]
      >`
        SELECT c.id, c."organizationId", c."mpUserId", c."saleId"
        FROM "MercadoPagoCobro" c
        WHERE c.estado IN ('PAGADO', 'DEVUELTO') AND c."pagadoAt" >= ${desde}
          AND (${org}::uuid IS NULL OR c."organizationId" = ${org}::uuid)
          AND NOT EXISTS (SELECT 1 FROM "MercadoPagoLiquidacion" l
            WHERE l.origen = 'QR' AND l."cobroId" = c.id)
        ORDER BY c."pagadoAt" LIMIT ${POR_VUELTA}`,
      this.prisma.$queryRaw<
        {
          id: string;
          organizationId: string;
          providerAccount: string;
          saleId: string | null;
        }[]
      >`
        SELECT p.id, p."organizationId", p."providerAccount", p."saleId"
        FROM "CatalogPayment" p
        WHERE p.provider = 'MERCADO_PAGO' AND p.status IN ('PAGADO', 'DEVUELTO', 'REVISAR')
          AND p."paidAt" >= ${desde}
          AND (${org}::uuid IS NULL OR p."organizationId" = ${org}::uuid)
          AND NOT EXISTS (SELECT 1 FROM "MercadoPagoLiquidacion" l
            WHERE l.origen = 'CATALOGO' AND l."cobroId" = p.id)
        ORDER BY p."paidAt" LIMIT ${POR_VUELTA}`,
      this.prisma.mercadoPagoLiquidacion.findMany({
        where: {
          ...deLaOrg,
          proximaConsultaAt: { lte: ahora },
          pagadoAt: { gte: desde },
        },
        orderBy: { proximaConsultaAt: "asc" },
        take: POR_VUELTA,
      }),
    ]);
    const cobros: Cobro[] = [
      ...qr.map((c) => ({
        origen: "QR" as const,
        cobroId: c.id,
        organizationId: c.organizationId,
        mpUserId: c.mpUserId,
        saleId: c.saleId,
      })),
      ...catalogo.map((c) => ({
        origen: "CATALOGO" as const,
        cobroId: c.id,
        organizationId: c.organizationId,
        mpUserId: c.providerAccount,
        saleId: c.saleId,
      })),
    ];
    for (const l of revisar)
      cobros.push({
        origen: l.origen as Cobro["origen"],
        cobroId: l.cobroId,
        organizationId: l.organizationId,
        mpUserId: l.mpUserId,
        saleId: await this.ventaDe(l.origen, l.cobroId),
      });
    return cobros;
  }

  private async ventaDe(origen: string, cobroId: string) {
    return origen === "QR"
      ? ((
          await this.prisma.mercadoPagoCobro.findUnique({
            where: { id: cobroId },
            select: { saleId: true },
          })
        )?.saleId ?? null)
      : ((
          await this.prisma.catalogPayment.findUnique({
            where: { id: cobroId },
            select: { saleId: true },
          })
        )?.saleId ?? null);
  }

  /** Consulta un cobro en Mercado Pago y guarda su liquidación. */
  async consultar(cobro: Cobro, ahora = new Date()): Promise<boolean> {
    let pagos;
    try {
      pagos = await this.conexion.conCuenta(
        cobro.organizationId,
        async (token, mpUserId) => {
          // Sólo con la cuenta que cobró: la de otra no lo puede ver.
          if (mpUserId !== cobro.mpUserId) return null;
          return this.cliente.pagosDe(token, cobro.cobroId);
        },
      );
    } catch (causa) {
      if (!(causa instanceof MercadoPagoError) || !causa.incierto)
        this.logger.warn(
          `No se pudo consultar la liquidación del cobro ${cobro.cobroId}.`,
        );
      await this.posponer(
        cobro,
        ahora,
        "Mercado Pago no respondió: se vuelve a intentar.",
      );
      return false;
    }
    if (pagos === null) {
      await this.posponer(
        cobro,
        new Date(ahora.getTime() + 7 * 86_400_000),
        "El cobro es de otra cuenta de Mercado Pago: conectá esa cuenta para ver su liquidación.",
      );
      return false;
    }
    // El aprobado (o devuelto) que corresponde al cobro; el cobro ya se
    // verificó contra la referencia y el importe al acreditarse.
    const pago =
      pagos.find((p) => p.status === "approved") ??
      pagos.find((p) => p.status === "refunded" || p.status === "charged_back");
    if (!pago) {
      await this.posponer(
        cobro,
        ahora,
        "Mercado Pago todavía no informa el pago.",
      );
      return false;
    }
    const l = liquidacionDePago(pago);
    const datos = {
      paymentId: String(pago.id).slice(0, 40),
      mpUserId: cobro.mpUserId,
      saleId: cobro.saleId,
      medio: l.medio,
      tipoMedio: l.tipoMedio,
      cuotas: l.cuotas,
      cobradoMinor: l.cobradoMinor,
      pagadoMinor: l.pagadoMinor,
      comisionMinor: l.comisionMinor,
      costoCuotasMinor: l.costoCuotasMinor,
      retencionesMinor: l.retencionesMinor,
      netoMinor: l.netoMinor,
      devueltoMinor: l.devueltoMinor,
      liberaAt: l.liberaAt,
      liberada: l.liberada,
      estadoMp: l.estadoMp,
      pagadoAt: l.pagadoAt ?? ahora,
      consultadaAt: ahora,
      proximaConsultaAt: proximaConsulta(l, ahora),
      detalle: null,
    };
    await this.prisma.mercadoPagoLiquidacion.upsert({
      where: {
        origen_cobroId: { origen: cobro.origen, cobroId: cobro.cobroId },
      },
      create: {
        organizationId: cobro.organizationId,
        origen: cobro.origen,
        cobroId: cobro.cobroId,
        ...datos,
      },
      update: datos,
    });
    return true;
  }

  /** Sin datos todavía: se anota el motivo y se vuelve a mirar más tarde. */
  private async posponer(cobro: Cobro, cuando: Date, detalle: string) {
    const siguiente =
      cuando.getTime() > Date.now() ? cuando : new Date(Date.now() + 3_600_000);
    await this.prisma.mercadoPagoLiquidacion.updateMany({
      where: { origen: cobro.origen, cobroId: cobro.cobroId },
      data: { proximaConsultaAt: siguiente, detalle },
    });
  }

  /** Una vuelta del worker. Devuelve cuántos cobros miró. */
  async procesarPendientes(ahora = new Date(), organizationId?: string) {
    const cobros = await this.pendientes(ahora, organizationId);
    for (const cobro of cobros)
      await this.consultar(cobro, ahora).catch((causa: unknown) =>
        this.logger.error(
          `Falló la liquidación del cobro ${cobro.cobroId}.`,
          causa instanceof Error ? causa.stack : undefined,
        ),
      );
    return cobros.length;
  }

  /**
   * Tesorería → Mercado Pago: cada cobro del período (QR de Ventas y catálogo)
   * con lo que descontó Mercado Pago, cuándo se libera y los totales. Lo que
   * Mercado Pago todavía no informó queda «sin datos», nunca en $0.
   */
  async vista(
    organizationId: string,
    rango: { desde: Date; hasta: Date },
    pagina = 1,
  ) {
    const filas = await this.prisma.$queryRaw<
      {
        origen: "QR" | "CATALOGO";
        id: string;
        fecha: Date;
        importe: bigint;
        saleId: string | null;
        numero: number | null;
        sucursal: string;
        liquidacionId: string | null;
        paymentId: string | null;
        medio: string | null;
        tipoMedio: string | null;
        cuotas: number | null;
        cobrado: bigint | null;
        pagado: bigint | null;
        comision: bigint | null;
        costoCuotas: bigint | null;
        retenciones: bigint | null;
        neto: bigint | null;
        devuelto: bigint | null;
        liberaAt: Date | null;
        liberada: boolean | null;
        estadoMp: string | null;
        consultadaAt: Date | null;
        detalle: string | null;
      }[]
    >`
      WITH cobros AS (
        SELECT 'QR' AS origen, c.id, c."pagadoAt" AS fecha, c."amountMinor" AS importe,
          c."saleId", NULL::int AS numero, c."branchId"
        FROM "MercadoPagoCobro" c
        WHERE c."organizationId" = ${organizationId}::uuid
          AND c.estado IN ('PAGADO', 'DEVUELTO')
          AND c."pagadoAt" >= ${rango.desde} AND c."pagadoAt" < ${rango.hasta}
        UNION ALL
        SELECT 'CATALOGO', p.id, p."paidAt", COALESCE(p."paidTotalMinor", p."amountMinor"),
          p."saleId", o.number, p."branchId"
        FROM "CatalogPayment" p JOIN "CatalogOrder" o ON o.id = p."orderId"
        WHERE p."organizationId" = ${organizationId}::uuid AND p.provider = 'MERCADO_PAGO'
          AND p.status IN ('PAGADO', 'DEVUELTO', 'REVISAR')
          AND p."paidAt" >= ${rango.desde} AND p."paidAt" < ${rango.hasta}
      )
      SELECT k.origen, k.id, k.fecha, k.importe, k."saleId", k.numero,
        b.name AS sucursal, l.id AS "liquidacionId", l."paymentId", l.medio,
        l."tipoMedio", l.cuotas, l."cobradoMinor" AS cobrado, l."pagadoMinor" AS pagado,
        l."comisionMinor" AS comision, l."costoCuotasMinor" AS "costoCuotas",
        l."retencionesMinor" AS retenciones, l."netoMinor" AS neto,
        l."devueltoMinor" AS devuelto, l."liberaAt", l.liberada, l."estadoMp",
        l."consultadaAt", l.detalle
      FROM cobros k JOIN "Branch" b ON b.id = k."branchId"
      LEFT JOIN "MercadoPagoLiquidacion" l ON l.origen = k.origen AND l."cobroId" = k.id
      ORDER BY k.fecha DESC, k.id
      LIMIT 5000`;
    const totales = {
      cobros: filas.length,
      cobradoMinor: 0n,
      comisionMinor: 0n,
      costoCuotasMinor: 0n,
      retencionesMinor: 0n,
      netoMinor: 0n,
      devueltoMinor: 0n,
      aLiberarMinor: 0n,
      sinDatos: 0,
    };
    const cobros = filas.map((f) => {
      const liquidacion =
        f.liquidacionId && f.cobrado !== null
          ? {
              estadoMp: f.estadoMp ?? "",
              cobradoMinor: f.cobrado,
              devueltoMinor: f.devuelto ?? 0n,
              liberada: Boolean(f.liberada),
            }
          : null;
      const estado = estadoDeLiquidacion(liquidacion);
      const neto =
        f.neto === null ? null : netoQueQueda(f.neto, f.devuelto ?? 0n);
      if (estado === "SIN_DATOS") totales.sinDatos += 1;
      else {
        // Sin lo devuelto: así cobrado menos descuentos da el neto.
        totales.cobradoMinor += netoQueQueda(f.cobrado ?? 0n, f.devuelto ?? 0n);
        totales.comisionMinor += f.comision ?? 0n;
        totales.costoCuotasMinor += f.costoCuotas ?? 0n;
        totales.retencionesMinor += f.retenciones ?? 0n;
        totales.netoMinor += neto ?? 0n;
        totales.devueltoMinor += f.devuelto ?? 0n;
        if (estado === "A_LIBERAR") totales.aLiberarMinor += neto ?? 0n;
      }
      return {
        origen: f.origen,
        cobroId: f.id,
        fecha: f.fecha.toISOString(),
        sucursal: f.sucursal,
        pedido: f.numero,
        saleId: f.saleId,
        importeMinor: f.importe.toString(),
        estado,
        paymentId: f.paymentId,
        medio: f.medio,
        tipoMedio: f.tipoMedio,
        cuotas: f.cuotas,
        cobradoMinor: f.cobrado?.toString() ?? null,
        pagadoMinor: f.pagado?.toString() ?? null,
        comisionMinor: f.comision?.toString() ?? null,
        costoCuotasMinor: f.costoCuotas?.toString() ?? null,
        retencionesMinor: f.retenciones?.toString() ?? null,
        netoMinor: neto?.toString() ?? null,
        devueltoMinor: f.devuelto?.toString() ?? null,
        liberaAt: f.liberaAt?.toISOString() ?? null,
        consultadaAt: f.consultadaAt?.toISOString() ?? null,
        detalle: f.detalle,
      };
    });
    const paginas = Math.max(1, Math.ceil(cobros.length / POR_PAGINA));
    const actual = Math.min(Math.max(1, pagina), paginas);
    return {
      totales: Object.fromEntries(
        Object.entries(totales).map(([k, v]) => [
          k,
          typeof v === "bigint" ? v.toString() : v,
        ]),
      ) as Record<keyof typeof totales, string | number>,
      cobros: cobros.slice((actual - 1) * POR_PAGINA, actual * POR_PAGINA),
      pagina: actual,
      porPagina: POR_PAGINA,
      total: cobros.length,
      tarifario: await this.tarifario(organizationId),
    };
  }

  /**
   * Lo que cobra Mercado Pago a esta farmacia según sus cobros reales de los
   * últimos 90 días (Mercado Pago no tiene una API de tarifas). Sin
   * devoluciones, que cambian la comisión.
   */
  async tarifario(organizationId: string, ahora = new Date()) {
    const liquidaciones = await this.prisma.mercadoPagoLiquidacion.findMany({
      where: {
        organizationId,
        devueltoMinor: 0n,
        cobradoMinor: { gt: 0n },
        pagadoAt: {
          gte: new Date(ahora.getTime() - DIAS_DE_TARIFARIO * 86_400_000),
        },
      },
      select: {
        cuotas: true,
        cobradoMinor: true,
        comisionMinor: true,
        costoCuotasMinor: true,
      },
    });
    return {
      dias: DIAS_DE_TARIFARIO,
      planes: tarifarioDeCobros(liquidaciones),
    };
  }

  /**
   * «Actualizar ahora» de Tesorería: vuelve a mirar ya lo que no se liberó y
   * consulta lo que falta, de esta farmacia sola. Devuelve cuántos miró.
   */
  async actualizar(organizationId: string, ahora = new Date()) {
    await this.prisma.mercadoPagoLiquidacion.updateMany({
      where: {
        organizationId,
        liberada: false,
        proximaConsultaAt: { gt: ahora },
      },
      data: { proximaConsultaAt: ahora },
    });
    return this.procesarPendientes(ahora, organizationId);
  }

  /**
   * Después de una devolución: que el worker vuelva a mirar el cobro ya
   * (Mercado Pago devuelve también su comisión).
   */
  async mirarDeNuevo(origen: "QR" | "CATALOGO", cobroId: string) {
    await this.prisma.mercadoPagoLiquidacion.updateMany({
      where: { origen, cobroId },
      data: { proximaConsultaAt: new Date() },
    });
  }
}
