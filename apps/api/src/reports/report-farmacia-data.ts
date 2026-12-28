import { Prisma } from "@prisma/client";
import type {
  ReportBasketPair,
  ReportDiscountImpact,
  ReportPointsProgram,
  ReportPrescriptionId,
  ReportPromotions,
  ReportStockLosses,
} from "@gestion/contracts";
import { AJUSTES_MANUALES } from "../inventory/lot-suppliers";
import type { PrismaService } from "../prisma/prisma.service";
import { divideRounded, sharePct } from "./report-math";
import type { ReportRange } from "./report-period";
import { LINE, RETURNED, TZ } from "./report-sales-data";
import {
  paresDeProductos,
  type VentaPorCanal,
  type VentaPorTipo,
} from "./report-farmacia";

const LAB_KEY = Prisma.sql`coalesce(p."laboratoryId"::text, 'none')`;
const DAY = 86400000;

const marginPct = (profit: bigint, sales: bigint) =>
  sales > 0n ? Number((profit * 1000n) / sales) / 10 : null;

/**
 * Consultas de los análisis propios de farmacia de Reportes (SISTEMA-137).
 * Cuelga de `ReportDetalleData.farmacia` para no cambiar los constructores
 * de los servicios de cada pestaña. Las cuentas puras están en
 * `report-farmacia.ts`.
 */
export class ReportFarmaciaData {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Facturado y tickets por canal y tramo: catálogo online (la venta viene de
   * un pedido del catálogo), preventa (la venta es la entrega de un pedido) o
   * mostrador.
   */
  canales(sales: Prisma.Sql, unit: string) {
    return this.prisma.$queryRaw<VentaPorCanal[]>`
      SELECT CASE
          WHEN s."catalogOrderId" IS NOT NULL THEN 'CATALOG'
          WHEN EXISTS (SELECT 1 FROM "PreventaOrder" o WHERE o."saleId" = s.id) THEN 'PREVENTA'
          ELSE 'COUNTER' END AS channel,
        to_char(date_trunc(${unit}, s."completedAt" AT TIME ZONE ${TZ}), 'YYYY-MM-DD') AS bucket,
        count(*)::int AS tickets, sum(s."totalMinor")::bigint AS amount
      FROM "Sale" s WHERE ${sales} GROUP BY 1, 2`;
  }

  /** Venta neta, unidades y tickets de bajo receta, venta libre y conceptos sueltos. */
  async porReceta(
    sales: Prisma.Sql,
    returns: Prisma.Sql,
  ): Promise<VentaPorTipo[]> {
    const tipo = Prisma.sql`CASE WHEN si."productId" IS NULL THEN 'OTHER'
      WHEN p."prescriptionRequired" THEN 'RX' ELSE 'OTC' END`;
    const [sold, back] = await Promise.all([
      this.prisma.$queryRaw<VentaPorTipo[]>`
        SELECT ${tipo} AS kind, sum(${LINE})::bigint AS amount,
          sum(si.quantity)::int AS units, count(DISTINCT s.id)::int AS tickets
        FROM "Sale" s JOIN "SaleItem" si ON si."saleId" = s.id
        LEFT JOIN "Product" p ON p.id = si."productId"
        WHERE ${sales} GROUP BY 1`,
      this.prisma.$queryRaw<
        { kind: ReportPrescriptionId; amount: bigint; units: number }[]
      >`
        SELECT ${tipo} AS kind, sum(${RETURNED})::bigint AS amount,
          sum(cri.quantity)::int AS units
        FROM "CustomerReturn" cr
        JOIN "CustomerReturnItem" cri ON cri."customerReturnId" = cr.id
        JOIN "SaleItem" si ON si.id = cri."saleItemId"
        LEFT JOIN "Product" p ON p.id = si."productId"
        WHERE ${returns} GROUP BY 1`,
    ]);
    const devuelto = new Map(back.map((row) => [row.kind, row]));
    return sold.map((row) => ({
      ...row,
      amount: row.amount - (devuelto.get(row.kind)?.amount ?? 0n),
      units: row.units - (devuelto.get(row.kind)?.units ?? 0),
    }));
  }

  /** Ofertas aplicadas y puntos canjeados en las ventas del período. */
  async promociones(
    organizationId: string,
    sales: Prisma.Sql,
  ): Promise<ReportPromotions | undefined> {
    const [offers, conOferta, organizacion, puntos] = await Promise.all([
      this.prisma.$queryRaw<
        {
          id: string;
          name: string;
          label: string;
          sales: number;
          units: number;
          discount: bigint;
          gross: bigint;
        }[]
      >`
        SELECT so."offerId" AS id, max(so.name) AS name, max(so.label) AS label,
          count(DISTINCT so."saleId")::int AS sales, sum(so.units)::int AS units,
          sum(so."discountMinor")::bigint AS discount,
          coalesce(sum(g.gross), 0)::bigint AS gross
        FROM "Sale" s JOIN "SaleOffer" so ON so."saleId" = s.id
        LEFT JOIN LATERAL (
          SELECT sum(soi."grossMinor") AS gross FROM "SaleOfferItem" soi
          WHERE soi."saleOfferId" = so.id
        ) g ON true
        WHERE ${sales} GROUP BY so."offerId"`,
      this.prisma.$queryRaw<{ sales: number }[]>`
        SELECT count(DISTINCT s.id)::int AS sales
        FROM "Sale" s JOIN "SaleOffer" so ON so."saleId" = s.id WHERE ${sales}`,
      this.prisma.organization.findUnique({
        where: { id: organizationId },
        select: { pointsEnabled: true },
      }),
      this.prisma.$queryRaw<
        { sales: number; discount: bigint; earned: number; redeemed: number }[]
      >`
        SELECT count(*) FILTER (WHERE s."pointsRedeemed" > 0)::int AS sales,
          coalesce(sum(s."pointsDiscountMinor"), 0)::bigint AS discount,
          coalesce(sum(s."pointsEarned"), 0)::int AS earned,
          coalesce(sum(s."pointsRedeemed"), 0)::int AS redeemed
        FROM "Sale" s WHERE ${sales}`,
    ]);
    const punto = puntos[0];
    const usaPuntos =
      Boolean(organizacion?.pointsEnabled) ||
      Boolean(punto && (punto.earned > 0 || punto.redeemed > 0));
    if (!offers.length && !usaPuntos) return undefined;
    const ordenadas = [...offers].sort((a, b) =>
      b.discount > a.discount ? 1 : b.discount < a.discount ? -1 : 0,
    );
    return {
      offers: {
        sales: conOferta[0]?.sales ?? 0,
        units: offers.reduce((sum, row) => sum + row.units, 0),
        grossMinor: offers.reduce((sum, row) => sum + row.gross, 0n).toString(),
        discountMinor: offers
          .reduce((sum, row) => sum + row.discount, 0n)
          .toString(),
        rows: ordenadas.slice(0, 30).map((row) => ({
          id: row.id,
          name: row.name,
          label: row.label,
          sales: row.sales,
          units: row.units,
          grossMinor: row.gross.toString(),
          discountMinor: row.discount.toString(),
          discountPct: sharePct(row.discount, row.gross),
        })),
      },
      points: usaPuntos
        ? {
            sales: punto?.sales ?? 0,
            discountMinor: (punto?.discount ?? 0n).toString(),
            earned: punto?.earned ?? 0,
            redeemed: punto?.redeemed ?? 0,
          }
        : null,
    };
  }

  /**
   * Lista, descuentos y costo de los renglones con costo de lote: cuánto
   * margen se fue en descuentos manuales, ofertas y puntos. Sobre lo
   * facturado, sin restar devoluciones.
   */
  async impactoDeDescuentos(
    sales: Prisma.Sql,
  ): Promise<ReportDiscountImpact | undefined> {
    const [row] = await this.prisma.$queryRaw<
      {
        list: bigint;
        discount: bigint;
        offers: bigint;
        points: bigint;
        cost: bigint;
      }[]
    >`
      SELECT coalesce(sum(si."unitPriceMinor" * si.quantity), 0)::bigint AS list,
        coalesce(sum(si."discountMinor"), 0)::bigint AS discount,
        coalesce(sum(si."offerDiscountMinor"), 0)::bigint AS offers,
        coalesce(sum(si."pointsDiscountMinor"), 0)::bigint AS points,
        coalesce(sum(pl."unitCostMinor" * si.quantity), 0)::bigint AS cost
      FROM "Sale" s JOIN "SaleItem" si ON si."saleId" = s.id
      JOIN "ProductLot" pl ON pl.id = si."lotId"
      WHERE ${sales}`;
    if (!row || row.list === 0n) return undefined;
    const manual = row.discount - row.offers - row.points;
    const net = row.list - row.discount;
    const profit = net - row.cost;
    return {
      listMinor: row.list.toString(),
      manualMinor: (manual > 0n ? manual : 0n).toString(),
      offersMinor: row.offers.toString(),
      pointsMinor: row.points.toString(),
      netMinor: net.toString(),
      costMinor: row.cost.toString(),
      profitMinor: profit.toString(),
      marginPct: marginPct(profit, net),
      listMarginPct: marginPct(row.list - row.cost, row.list),
    };
  }

  /**
   * Pares de productos que salen en el mismo ticket (al menos 2 veces), entre
   * los 300 productos que más tickets tuvieron. Hasta 20.
   */
  async juntos(sales: Prisma.Sql): Promise<ReportBasketPair[]> {
    const lineas = Prisma.sql`
      lineas AS (
        SELECT DISTINCT s.id AS sale, si."productId" AS product
        FROM "Sale" s JOIN "SaleItem" si ON si."saleId" = s.id
        WHERE ${sales} AND si."productId" IS NOT NULL
      ), top AS (
        SELECT product, count(*)::int AS tickets FROM lineas
        GROUP BY 1 ORDER BY 2 DESC LIMIT 300
      )`;
    const [pares, tickets] = await Promise.all([
      this.prisma.$queryRaw<
        {
          a: string;
          aName: string;
          b: string;
          bName: string;
          tickets: number;
        }[]
      >`
        WITH ${lineas}, l AS (
          SELECT lineas.* FROM lineas JOIN top USING (product)
        ), pares AS (
          SELECT x.product AS a, y.product AS b, count(*)::int AS tickets
          FROM l x JOIN l y ON y.sale = x.sale AND y.product > x.product
          GROUP BY 1, 2 HAVING count(*) >= 2
          ORDER BY 3 DESC LIMIT 20
        )
        SELECT pares.a, pa.name AS "aName", pares.b, pb.name AS "bName", pares.tickets
        FROM pares JOIN "Product" pa ON pa.id = pares.a
        JOIN "Product" pb ON pb.id = pares.b
        ORDER BY pares.tickets DESC, pa.name`,
      this.prisma.$queryRaw<{ product: string; tickets: number }[]>`
        WITH ${lineas} SELECT product, tickets FROM top`,
    ]);
    return paresDeProductos(
      pares,
      new Map(tickets.map((row) => [row.product, row.tickets])),
    );
  }

  /** Lotes vencidos en el rango (hasta ayer) con las unidades que tenían ese día. */
  private vencidosEn(
    organizationId: string,
    branchIds: string[],
    range: ReportRange,
    hoy: string,
  ) {
    return this.prisma.$queryRaw<
      {
        lotId: string;
        product: string;
        lab: string;
        lot: string;
        branch: string;
        expiredOn: Date;
        units: number;
        cost: bigint;
      }[]
    >`
      SELECT * FROM (
        SELECT pl.id AS "lotId", p.name AS product, ${LAB_KEY} AS lab,
          pl.number AS lot, b.name AS branch, pl."expiresAt" AS "expiredOn",
          (pl.quantity - coalesce((
            SELECT sum(m.quantity) FROM "InventoryMovement" m
            WHERE m."lotId" = pl.id
              AND m."occurredAt" >= ((pl."expiresAt" + 1)::timestamp AT TIME ZONE ${TZ})
          ), 0))::int AS units,
          pl."unitCostMinor" AS cost
        FROM "ProductLot" pl
        JOIN "Product" p ON p.id = pl."productId"
        JOIN "Branch" b ON b.id = pl."branchId"
        WHERE pl."organizationId" = ${organizationId}::uuid
          AND pl."branchId" = ANY(${branchIds}::uuid[])
          AND pl."expiresAt" >= ${range.from}::date
          AND pl."expiresAt" <= ${range.to}::date
          AND pl."expiresAt" < ${hoy}::date
      ) vencidos WHERE units > 0`;
  }

  /** Ajustes manuales de stock del rango, por producto. */
  private ajustesEn(
    organizationId: string,
    branchIds: string[],
    range: ReportRange,
  ) {
    const costo = Prisma.sql`coalesce(m."unitCostMinor", pl."unitCostMinor", 0)`;
    return this.prisma.$queryRaw<
      {
        id: string;
        name: string;
        outUnits: number;
        inUnits: number;
        outValue: bigint;
        inValue: bigint;
      }[]
    >`
      SELECT p.id, p.name,
        coalesce(sum(-m.quantity) FILTER (WHERE m.quantity < 0), 0)::int AS "outUnits",
        coalesce(sum(m.quantity) FILTER (WHERE m.quantity > 0), 0)::int AS "inUnits",
        coalesce(sum(-m.quantity * ${costo}) FILTER (WHERE m.quantity < 0), 0)::bigint AS "outValue",
        coalesce(sum(m.quantity * ${costo}) FILTER (WHERE m.quantity > 0), 0)::bigint AS "inValue"
      FROM "InventoryMovement" m
      JOIN "Product" p ON p.id = m."productId"
      LEFT JOIN "ProductLot" pl ON pl.id = m."lotId"
      WHERE m."organizationId" = ${organizationId}::uuid
        AND m."branchId" = ANY(${branchIds}::uuid[])
        AND m.type IN ('ADJUSTMENT_IN', 'ADJUSTMENT_OUT')
        AND m."referenceType" = ANY(${[...AJUSTES_MANUALES]}::text[])
        AND m."occurredAt" >= ${range.start} AND m."occurredAt" < ${range.end}
      GROUP BY p.id, p.name`;
  }

  /**
   * Pérdida por vencimientos y ajustes manuales. Los valores van en null sin
   * permiso de costos. undefined si no hubo ni una cosa ni la otra.
   */
  async perdidas(
    organizationId: string,
    branchIds: string[],
    period: ReportRange,
    previous: ReportRange | null,
    hoy: string,
    showsValue: boolean,
    labName: (key: string) => string,
  ): Promise<ReportStockLosses | undefined> {
    const [vencidos, vencidosAntes, ajustes, ajustesAntes] = await Promise.all([
      this.vencidosEn(organizationId, branchIds, period, hoy),
      previous
        ? this.vencidosEn(organizationId, branchIds, previous, hoy)
        : null,
      this.ajustesEn(organizationId, branchIds, period),
      previous ? this.ajustesEn(organizationId, branchIds, previous) : null,
    ]);
    if (!vencidos.length && !ajustes.length) return undefined;
    const valor = (units: number, cost: bigint) => BigInt(units) * cost;
    const plata = (value: bigint) => (showsValue ? value.toString() : null);
    const totalVencido = vencidos.reduce(
      (sum, row) => sum + valor(row.units, row.cost),
      0n,
    );
    const labs = new Map<string, { units: number; value: bigint }>();
    for (const row of vencidos) {
      const lab = labs.get(row.lab) ?? { units: 0, value: 0n };
      lab.units += row.units;
      lab.value += valor(row.units, row.cost);
      labs.set(row.lab, lab);
    }
    const porValor = <T extends { value: bigint; units: number }>(
      a: T,
      b: T,
    ) =>
      showsValue
        ? b.value > a.value
          ? 1
          : b.value < a.value
            ? -1
            : 0
        : b.units - a.units;
    const sinLab = (lab: string) => (lab === "none" ? null : labName(lab));
    return {
      expired: {
        lots: vencidos.length,
        units: vencidos.reduce((sum, row) => sum + row.units, 0),
        valueMinor: plata(totalVencido),
        previousValueMinor: vencidosAntes
          ? plata(
              vencidosAntes.reduce(
                (sum, row) => sum + valor(row.units, row.cost),
                0n,
              ),
            )
          : null,
        laboratories: [...labs]
          .map(([id, lab]) => ({ id, ...lab }))
          .sort(porValor)
          .map((lab) => ({
            id: lab.id === "none" ? null : lab.id,
            name: labName(lab.id),
            units: lab.units,
            valueMinor: plata(lab.value),
          })),
        rows: vencidos
          .map((row) => ({ ...row, value: valor(row.units, row.cost) }))
          .sort(porValor)
          .slice(0, 50)
          .map((row) => ({
            lotId: row.lotId,
            product: row.product,
            laboratory: sinLab(row.lab),
            lot: row.lot,
            branch: row.branch,
            expiredOn: row.expiredOn.toISOString().slice(0, 10),
            units: row.units,
            valueMinor: plata(row.value),
          })),
      },
      adjustments: {
        outUnits: ajustes.reduce((sum, row) => sum + row.outUnits, 0),
        outValueMinor: plata(
          ajustes.reduce((sum, row) => sum + row.outValue, 0n),
        ),
        inUnits: ajustes.reduce((sum, row) => sum + row.inUnits, 0),
        inValueMinor: plata(
          ajustes.reduce((sum, row) => sum + row.inValue, 0n),
        ),
        previousOutValueMinor: ajustesAntes
          ? plata(ajustesAntes.reduce((sum, row) => sum + row.outValue, 0n))
          : null,
        rows: ajustes
          .filter((row) => row.outUnits > 0)
          .map((row) => ({ ...row, value: row.outValue, units: row.outUnits }))
          .sort(porValor)
          .slice(0, 30)
          .map((row) => ({
            id: row.id,
            name: row.name,
            outUnits: row.outUnits,
            inUnits: row.inUnits,
            outValueMinor: plata(row.outValue),
          })),
      },
    };
  }

  /**
   * Programa de puntos (de toda la organización: el saldo de un cliente es
   * uno solo). Lo sumado, canjeado y vencido en el período, y el saldo hoy.
   */
  async puntos(
    organizationId: string,
    period: ReportRange,
    now: Date,
  ): Promise<ReportPointsProgram | undefined> {
    const organizacion = await this.prisma.organization.findUnique({
      where: { id: organizationId },
      select: {
        pointsEnabled: true,
        pointsSettings: {
          select: { pointValueMinor: true, pointsPerValue: true },
        },
      },
    });
    if (!organizacion?.pointsEnabled) return undefined;
    const enRango = Prisma.sql`
      m."organizationId" = ${organizationId}::uuid
      AND m."createdAt" >= ${period.start} AND m."createdAt" < ${period.end}`;
    const [porTipo, clientes, saldos, porVencer] = await Promise.all([
      this.prisma.$queryRaw<
        { type: string; channel: string | null; points: number }[]
      >`
        SELECT m.type::text AS type, m.channel::text AS channel,
          coalesce(sum(m.points), 0)::int AS points
        FROM "CustomerPointsMovement" m WHERE ${enRango} GROUP BY 1, 2`,
      this.prisma.$queryRaw<{ earning: number; redeeming: number }[]>`
        SELECT count(DISTINCT m."customerId") FILTER (WHERE m.type = 'EARN')::int AS earning,
          count(DISTINCT m."customerId") FILTER (WHERE m.type = 'REDEEM')::int AS redeeming
        FROM "CustomerPointsMovement" m WHERE ${enRango}`,
      this.prisma.$queryRaw<
        {
          id: string;
          name: string;
          balance: number;
          earned: number;
          redeemed: number;
          last: Date | null;
        }[]
      >`
        SELECT c.id, c.name, sum(m.points)::int AS balance,
          coalesce(sum(m.points) FILTER (WHERE m.type = 'EARN'
            AND m."createdAt" >= ${period.start} AND m."createdAt" < ${period.end}), 0)::int AS earned,
          coalesce(-sum(m.points) FILTER (WHERE m.type = 'REDEEM'
            AND m."createdAt" >= ${period.start} AND m."createdAt" < ${period.end}), 0)::int AS redeemed,
          max(m."createdAt") AS last
        FROM "CustomerPointsMovement" m JOIN "Customer" c ON c.id = m."customerId"
        WHERE m."organizationId" = ${organizationId}::uuid
        GROUP BY c.id, c.name HAVING sum(m.points) > 0
        ORDER BY balance DESC`,
      this.prisma.$queryRaw<{ points: number }[]>`
        SELECT coalesce(sum(m.remaining), 0)::int AS points
        FROM "CustomerPointsMovement" m
        WHERE m."organizationId" = ${organizationId}::uuid AND m.type = 'EARN'
          AND m.remaining > 0 AND m."expiresAt" >= ${now}
          AND m."expiresAt" < ${new Date(now.getTime() + 30 * DAY)}`,
    ]);
    const suma = (tipo: string, canal?: string) =>
      porTipo
        .filter(
          (row) =>
            row.type === tipo &&
            (canal === undefined || (row.channel ?? "POS") === canal),
        )
        .reduce((sum, row) => sum + row.points, 0);
    const earned = suma("EARN");
    const redeemed = -suma("REDEEM");
    const outstanding = saldos.reduce((sum, row) => sum + row.balance, 0);
    const ajustes = porTipo
      .filter((row) => row.type === "REVERSAL" || row.type === "ADJUSTMENT")
      .reduce((sum, row) => sum + row.points, 0);
    const config = organizacion.pointsSettings;
    const valor = config
      ? divideRounded(
          BigInt(outstanding) * config.pointValueMinor,
          Math.max(1, config.pointsPerValue),
        )
      : BigInt(outstanding);
    return {
      earned,
      redeemed,
      expired: -suma("EXPIRE"),
      adjusted: ajustes,
      customersEarning: clientes[0]?.earning ?? 0,
      customersRedeeming: clientes[0]?.redeeming ?? 0,
      redeemRatePct: sharePct(redeemed, earned),
      outstandingPoints: outstanding,
      outstandingValueMinor: (valor ?? 0n).toString(),
      customersWithBalance: saldos.length,
      expiringSoon: porVencer[0]?.points ?? 0,
      byChannel: (
        [
          { id: "POS", name: "Mostrador" },
          { id: "CATALOG", name: "Catálogo online" },
        ] as const
      ).map((canal) => ({
        ...canal,
        earned: suma("EARN", canal.id),
        redeemed: -suma("REDEEM", canal.id),
      })),
      top: saldos.slice(0, 20).map((row) => ({
        id: row.id,
        name: row.name,
        balance: row.balance,
        earned: row.earned,
        redeemed: row.redeemed,
        lastMovementAt: row.last?.toISOString() ?? null,
      })),
    };
  }

  /**
   * Clientes con cuenta corriente habilitada de toda la organización (el
   * crédito y el freno por deuda vencida son de la organización), con su
   * saldo y las ventas a cuenta para calcular lo vencido.
   */
  async credito(organizationId: string) {
    const [clientes, saldos, ventas] = await Promise.all([
      this.prisma.customer.findMany({
        where: {
          organizationId,
          // El resto de un trabajo de óptica también se debe, aunque el cliente
          // no tenga la cuenta habilitada (SISTEMA-206).
          OR: [
            { creditEnabled: true },
            { opticaTrabajos: { some: { saleId: { not: null } } } },
            { opticaCubiertos: { some: { coberturaSaleId: { not: null } } } },
          ],
        },
        select: {
          id: true,
          name: true,
          active: true,
          creditEnabled: true,
          creditLimitMinor: true,
          allowCreditWithOverdueDebt: true,
        },
      }),
      this.prisma.$queryRaw<{ id: string; balance: bigint }[]>`
        SELECT m."customerId" AS id,
          sum(CASE WHEN m.type = 'DEBIT' THEN m."amountMinor" ELSE -m."amountMinor" END)::bigint AS balance
        FROM "CustomerAccountMovement" m
        WHERE m."organizationId" = ${organizationId}::uuid GROUP BY 1`,
      this.prisma.$queryRaw<
        { customerId: string; amount: bigint; dueOn: Date | null }[]
      >`
        SELECT m."customerId" AS "customerId", m."amountMinor" AS amount,
          s."accountDueDate" AS "dueOn"
        FROM "CustomerAccountMovement" m
        JOIN "Sale" s ON s.id = m."saleId"
        WHERE m."organizationId" = ${organizationId}::uuid AND m.type = 'DEBIT'`,
    ]);
    const saldo = new Map(saldos.map((row) => [row.id, row.balance]));
    const deudas = new Map<string, { amount: bigint; dueOn: Date | null }[]>();
    for (const venta of ventas) {
      const lista = deudas.get(venta.customerId) ?? [];
      lista.push(venta);
      deudas.set(venta.customerId, lista);
    }
    // Un eliminado sin saldo ya no tiene crédito que informar (SISTEMA-200).
    const vigentes = clientes.filter(
      (cliente) =>
        (cliente.active && cliente.creditEnabled) ||
        (saldo.get(cliente.id) ?? 0n) !== 0n,
    );
    return vigentes.map((cliente) => ({
      id: cliente.id,
      name: cliente.name,
      balance: saldo.get(cliente.id) ?? 0n,
      limit: cliente.creditLimitMinor,
      allowsOverdue: cliente.allowCreditWithOverdueDebt,
      sales: deudas.get(cliente.id) ?? [],
    }));
  }
}
