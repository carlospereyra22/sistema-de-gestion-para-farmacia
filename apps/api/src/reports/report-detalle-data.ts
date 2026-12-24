import { Injectable } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import type {
  ReportBelowCost,
  ReportCustomerProfile,
  ReportDocumentSplit,
  ReportLaboratoryProducts,
  ReportOrders,
  ReportOrderStatus,
  ReportPaymentBehaviour,
  ReportSupplierPrices,
} from "@gestion/contracts";
import { PrismaService } from "../prisma/prisma.service";
import { nombresDeUsuarios } from "../preventa/preventa-comun";
import { changePct, divideRounded, sharePct } from "./report-math";
import { argentineDate, type ReportRange } from "./report-period";
import { LINE, RETURNED, TZ } from "./report-sales-data";
import {
  compararProveedores,
  comportamientoDePago,
  imputarCobros,
  type Credito,
  type Deuda,
  sinClave,
  type PorcionPagada,
} from "./report-detalle";
import { civil, daysBetween } from "./report-tab-helpers";
import { ReportFarmaciaData } from "./report-farmacia-data";
import { ReportTiendaData } from "./report-tienda-data";

export const ESTADOS_DE_PEDIDO: readonly {
  id: ReportOrderStatus;
  name: string;
}[] = [
  { id: "PENDING", name: "Pendiente" },
  { id: "IN_DELIVERY", name: "En reparto" },
  { id: "DELIVERED", name: "Entregado" },
  { id: "CANCELLED", name: "Cancelado" },
];

const SIN_LABORATORIO = "Sin laboratorio";

/** Clave de laboratorio de un producto: su id o "none". */
export const LAB_KEY = Prisma.sql`coalesce(p."laboratoryId"::text, 'none')`;

type VentaDeProducto = {
  productId: string;
  name: string;
  lab: string;
  amount: bigint;
  units: number;
};

/**
 * Consultas del detalle de cada pestaña de Reportes (SISTEMA-137, de DRO-48
 * de la droguería): laboratorios, comprobantes, pedidos de preventa, ventas a
 * pérdida, proveedores y cobros.
 * Las cuentas puras están en `report-detalle.ts`.
 */
@Injectable()
export class ReportDetalleData {
  /** Análisis propios de farmacia (SISTEMA-137). */
  readonly farmacia: ReportFarmaciaData;
  /** Familias, talles y colores, para todos los rubros (SISTEMA-201). */
  readonly tienda: ReportTiendaData;

  constructor(private readonly prisma: PrismaService) {
    this.farmacia = new ReportFarmaciaData(prisma);
    this.tienda = new ReportTiendaData(prisma);
  }

  /** Nombre de cada laboratorio de la organización. */
  async laboratorios(organizationId: string) {
    const rows = await this.prisma.laboratory.findMany({
      where: { organizationId },
      select: { id: true, name: true },
    });
    return new Map(rows.map((row) => [row.id, row.name]));
  }

  labName(names: ReadonlyMap<string, string>, key: string) {
    return key === "none" ? SIN_LABORATORIO : (names.get(key) ?? "Laboratorio");
  }

  /** Ventas netas y unidades netas por producto, con su laboratorio. */
  async ventasPorProducto(
    sales: Prisma.Sql,
    returns: Prisma.Sql,
  ): Promise<VentaDeProducto[]> {
    const [sold, back] = await Promise.all([
      this.prisma.$queryRaw<VentaDeProducto[]>`
        SELECT p.id AS "productId", p.name, ${LAB_KEY} AS lab,
          sum(${LINE})::bigint AS amount, sum(si.quantity)::int AS units
        FROM "Sale" s JOIN "SaleItem" si ON si."saleId" = s.id
        JOIN "Product" p ON p.id = si."productId"
        WHERE ${sales} GROUP BY p.id, p.name, 3`,
      this.prisma.$queryRaw<
        { productId: string; amount: bigint; units: number }[]
      >`
        SELECT si."productId" AS "productId", sum(${RETURNED})::bigint AS amount,
          sum(cri.quantity)::int AS units
        FROM "CustomerReturn" cr
        JOIN "CustomerReturnItem" cri ON cri."customerReturnId" = cr.id
        JOIN "SaleItem" si ON si.id = cri."saleItemId"
        WHERE ${returns} AND si."productId" IS NOT NULL GROUP BY 1`,
    ]);
    const devuelto = new Map(back.map((row) => [row.productId, row]));
    return sold.map((row) => ({
      ...row,
      amount: row.amount - (devuelto.get(row.productId)?.amount ?? 0n),
      units: row.units - (devuelto.get(row.productId)?.units ?? 0),
    }));
  }

  /**
   * Laboratorios ordenados por venta, con el período comparado y sus productos
   * más vendidos (hasta `top`).
   */
  laboratoriosDeVentas(
    actual: readonly VentaDeProducto[],
    anterior: readonly VentaDeProducto[] | null,
    names: ReadonlyMap<string, string>,
    top = 10,
  ): ReportLaboratoryProducts[] {
    const total = actual.reduce((sum, row) => sum + row.amount, 0n);
    const grupos = new Map<string, VentaDeProducto[]>();
    for (const row of actual) {
      if (row.units <= 0 && row.amount <= 0n) continue;
      const lista = grupos.get(row.lab) ?? [];
      lista.push(row);
      grupos.set(row.lab, lista);
    }
    const antes = new Map<string, bigint>();
    for (const row of anterior ?? [])
      antes.set(row.lab, (antes.get(row.lab) ?? 0n) + row.amount);
    return [...grupos]
      .map(([lab, lista]) => {
        const amount = lista.reduce((sum, row) => sum + row.amount, 0n);
        const previous = anterior ? (antes.get(lab) ?? 0n) : null;
        return {
          id: lab === "none" ? null : lab,
          name: this.labName(names, lab),
          value: amount.toString(),
          units: lista.reduce((sum, row) => sum + row.units, 0),
          products: lista.filter((row) => row.units > 0).length,
          sharePct: sharePct(amount, total),
          previousValue: previous === null ? null : previous.toString(),
          changePct: changePct(amount, previous),
          top: [...lista]
            .sort((a, b) => (b.amount > a.amount ? 1 : -1))
            .slice(0, top)
            .map((row) => ({
              id: row.productId,
              name: row.name,
              units: row.units,
              value: row.amount.toString(),
            })),
          amount,
        };
      })
      .sort((a, b) => (b.amount > a.amount ? 1 : -1))
      .map((row) => sinClave(row, "amount"));
  }

  /** Vendido con factura C o sólo comprobante interno, total y por tramo. */
  async comprobantes(sales: Prisma.Sql, unit: string, buckets: string[]) {
    const rows = await this.prisma.$queryRaw<
      { kind: string; bucket: string; tickets: number; amount: bigint }[]
    >`
      SELECT CASE WHEN s."documentType" = 'INVOICE' THEN 'INVOICE' ELSE 'INTERNAL' END AS kind,
        to_char(date_trunc(${unit}, s."completedAt" AT TIME ZONE ${TZ}), 'YYYY-MM-DD') AS bucket,
        count(*)::int AS tickets, sum(s."totalMinor")::bigint AS amount
      FROM "Sale" s WHERE ${sales} GROUP BY 1, 2`;
    const total = rows.reduce((sum, row) => sum + row.amount, 0n);
    const documents: ReportDocumentSplit[] = (
      [
        { id: "INVOICE", name: "Con factura" },
        { id: "INTERNAL", name: "Comprobante interno" },
      ] as const
    ).map((kind) => {
      const group = rows.filter((row) => row.kind === kind.id);
      const amount = group.reduce((sum, row) => sum + row.amount, 0n);
      return {
        ...kind,
        tickets: group.reduce((sum, row) => sum + row.tickets, 0),
        amountMinor: amount.toString(),
        sharePct: sharePct(amount, total),
      };
    });
    const de = (bucket: string, kind: string) =>
      rows.find((row) => row.bucket === bucket && row.kind === kind)?.amount ??
      0n;
    return {
      documents,
      documentTrend: buckets.map((bucket) => ({
        bucket,
        invoiceMinor: de(bucket, "INVOICE").toString(),
        internalMinor: de(bucket, "INTERNAL").toString(),
      })),
    };
  }

  /** Pedidos de preventa cargados en el rango, de las sucursales del alcance. */
  private pedidosDe(
    organizationId: string,
    branchIds: string[],
    range: ReportRange,
  ) {
    return this.prisma.$queryRaw<
      {
        id: string;
        status: ReportOrderStatus;
        sellerId: string;
        customerId: string;
        total: bigint;
        createdAt: Date;
        deliveredAt: Date | null;
      }[]
    >`
      SELECT o.id, o.status::text AS status, o."sellerId" AS "sellerId",
        o."customerId" AS "customerId", o."totalMinor" AS total,
        o."createdAt" AS "createdAt", o."deliveredAt" AS "deliveredAt"
      FROM "PreventaOrder" o
      WHERE o."organizationId" = ${organizationId}::uuid
        AND o."branchId" = ANY(${branchIds}::uuid[])
        AND o."createdAt" >= ${range.start} AND o."createdAt" < ${range.end}`;
  }

  /**
   * Pedidos de preventa del período (SISTEMA-137): preventistas, estado y
   * entregas. Sólo con el módulo Preventa habilitado y si hubo pedidos.
   */
  async pedidos(
    organizationId: string,
    branchIds: string[],
    period: ReportRange,
    previous: ReportRange | null,
  ): Promise<ReportOrders | undefined> {
    const organizacion = await this.prisma.organization.findUnique({
      where: { id: organizationId },
      select: { preventaEnabled: true },
    });
    if (!organizacion?.preventaEnabled) return undefined;
    const [rows, before] = await Promise.all([
      this.pedidosDe(organizationId, branchIds, period),
      previous ? this.pedidosDe(organizationId, branchIds, previous) : null,
    ]);
    if (!rows.length && !before?.length) return undefined;
    const vigentes = rows.filter((row) => row.status !== "CANCELLED");
    const sum = (list: readonly { total: bigint }[]) =>
      list.reduce((acc, row) => acc + row.total, 0n);
    const amount = sum(vigentes);
    const nombres = await nombresDeUsuarios(
      this.prisma,
      organizationId,
      rows.map((row) => row.sellerId),
    );
    const vendedores = new Map<string, typeof rows>();
    for (const row of rows) {
      const lista = vendedores.get(row.sellerId) ?? [];
      lista.push(row);
      vendedores.set(row.sellerId, lista);
    }
    const entregados = rows.filter((row) => row.status === "DELIVERED");
    const dias = entregados
      .filter((row) => row.deliveredAt)
      .map(
        (row) =>
          (row.deliveredAt!.getTime() - row.createdAt.getTime()) / 86400000,
      );
    const cancelados = rows.filter((row) => row.status === "CANCELLED");
    const anteriores = before?.filter((row) => row.status !== "CANCELLED");
    return {
      totals: {
        orders: vigentes.length,
        amountMinor: amount.toString(),
        averageMinor:
          divideRounded(amount, vigentes.length)?.toString() ?? null,
        customers: new Set(vigentes.map((row) => row.customerId)).size,
        previousOrders: anteriores ? anteriores.length : null,
        previousAmountMinor: anteriores ? sum(anteriores).toString() : null,
      },
      bySeller: [...vendedores]
        .map(([id, lista]) => {
          const activos = lista.filter((row) => row.status !== "CANCELLED");
          const total = sum(activos);
          return {
            id,
            name: nombres.get(id) ?? "Preventista",
            orders: activos.length,
            amountMinor: total.toString(),
            averageMinor:
              divideRounded(total, activos.length)?.toString() ?? null,
            customers: new Set(activos.map((row) => row.customerId)).size,
            delivered: lista.filter((row) => row.status === "DELIVERED").length,
            cancelled: lista.filter((row) => row.status === "CANCELLED").length,
            sharePct: sharePct(total, amount),
            total,
          };
        })
        .sort((a, b) => (b.total > a.total ? 1 : -1))
        .map((row) => sinClave(row, "total")),
      byStatus: ESTADOS_DE_PEDIDO.map((estado) => {
        const lista = rows.filter((row) => row.status === estado.id);
        return {
          ...estado,
          orders: lista.length,
          amountMinor: sum(lista).toString(),
        };
      }),
      delivery: {
        delivered: entregados.length,
        averageDays: dias.length
          ? Math.round((dias.reduce((a, b) => a + b, 0) / dias.length) * 10) /
            10
          : null,
        cancelledAmountMinor: sum(cancelados).toString(),
      },
    };
  }

  /** Renglones vendidos por debajo del costo de su lote. */
  async debajoDelCosto(sales: Prisma.Sql): Promise<ReportBelowCost> {
    const perdida = Prisma.sql`(pl."unitCostMinor" * si.quantity - ${LINE})`;
    const [rows, totals] = await Promise.all([
      this.prisma.$queryRaw<
        {
          id: string;
          soldAt: Date;
          product: string;
          customer: string | null;
          quantity: number;
          price: bigint;
          cost: bigint;
          loss: bigint;
        }[]
      >`
        SELECT si.id, s."completedAt" AS "soldAt", p.name AS product,
          c.name AS customer, si.quantity,
          (${LINE} / greatest(si.quantity, 1))::bigint AS price,
          pl."unitCostMinor" AS cost, ${perdida}::bigint AS loss
        FROM "Sale" s JOIN "SaleItem" si ON si."saleId" = s.id
        JOIN "ProductLot" pl ON pl.id = si."lotId"
        JOIN "Product" p ON p.id = si."productId"
        LEFT JOIN "Customer" c ON c.id = s."customerId"
        WHERE ${sales} AND ${perdida} > 0
        ORDER BY loss DESC LIMIT 50`,
      this.prisma.$queryRaw<{ lines: number; units: number; loss: bigint }[]>`
        SELECT count(*)::int AS lines, coalesce(sum(si.quantity), 0)::int AS units,
          coalesce(sum(${perdida}), 0)::bigint AS loss
        FROM "Sale" s JOIN "SaleItem" si ON si."saleId" = s.id
        JOIN "ProductLot" pl ON pl.id = si."lotId"
        WHERE ${sales} AND ${perdida} > 0`,
    ]);
    const total = totals[0];
    return {
      lines: total?.lines ?? 0,
      units: total?.units ?? 0,
      lossMinor: (total?.loss ?? 0n).toString(),
      rows: rows.map((row) => ({
        id: row.id,
        soldAt: row.soldAt.toISOString(),
        product: row.product,
        customer: row.customer,
        quantity: row.quantity,
        unitPriceMinor: row.price.toString(),
        unitCostMinor: row.cost.toString(),
        lossMinor: row.loss.toString(),
      })),
    };
  }

  /** Tickets y nombre de cada cliente con ventas en el período. */
  ticketsPorCliente(sales: Prisma.Sql) {
    return this.prisma.$queryRaw<
      { id: string; name: string; tickets: number }[]
    >`
      SELECT c.id, c.name, count(*)::int AS tickets
      FROM "Sale" s JOIN "Customer" c ON c.id = s."customerId"
      WHERE ${sales} GROUP BY c.id, c.name`;
  }

  /** Facturado por cliente identificado en el rango. */
  async compradoPorCliente(sales: Prisma.Sql) {
    const rows = await this.prisma.$queryRaw<
      { id: string; name: string; amount: bigint }[]
    >`
      SELECT c.id, c.name, sum(s."totalMinor")::bigint AS amount
      FROM "Sale" s JOIN "Customer" c ON c.id = s."customerId"
      WHERE ${sales} GROUP BY c.id, c.name`;
    return new Map(
      rows.map((row) => [row.id, { name: row.name, amount: row.amount }]),
    );
  }

  /** Última compra de cada cliente en las sucursales del alcance. */
  async ultimasCompras(organizationId: string, branchIds: string[]) {
    const rows = await this.prisma.$queryRaw<{ id: string; last: Date }[]>`
      SELECT s."customerId" AS id, max(s."completedAt") AS last FROM "Sale" s
      WHERE s."organizationId" = ${organizationId}::uuid
        AND s."branchId" = ANY(${branchIds}::uuid[])
        AND s.status = 'COMPLETED' AND s."customerId" IS NOT NULL
      GROUP BY 1`;
    return new Map(rows.map((row) => [row.id, row.last]));
  }

  /** Qué compra cada uno de los mejores clientes del período (hasta 20). */
  async perfiles(
    organizationId: string,
    sales: Prisma.Sql,
    ultimas: ReadonlyMap<string, Date>,
  ): Promise<ReportCustomerProfile[]> {
    const top = await this.prisma.$queryRaw<
      {
        id: string;
        name: string;
        amount: bigint;
        tickets: number;
      }[]
    >`
      SELECT c.id, c.name, sum(s."totalMinor")::bigint AS amount, count(*)::int AS tickets
      FROM "Sale" s JOIN "Customer" c ON c.id = s."customerId"
      WHERE ${sales} GROUP BY c.id, c.name ORDER BY amount DESC LIMIT 20`;
    if (!top.length) return [];
    const ids = top.map((row) => row.id);
    const deEllos = Prisma.sql`${sales} AND s."customerId" = ANY(${ids}::uuid[])`;
    const [lineas, labs, categorias] = await Promise.all([
      this.prisma.$queryRaw<
        {
          customerId: string;
          lab: string;
          category: string | null;
          product: string;
          units: number;
          amount: bigint;
        }[]
      >`
        SELECT s."customerId" AS "customerId", ${LAB_KEY} AS lab,
          p."categoryId"::text AS category, p.name AS product,
          sum(si.quantity)::int AS units, sum(${LINE})::bigint AS amount
        FROM "Sale" s JOIN "SaleItem" si ON si."saleId" = s.id
        JOIN "Product" p ON p.id = si."productId"
        WHERE ${deEllos} GROUP BY 1, 2, 3, p.id, p.name`,
      this.laboratorios(organizationId),
      this.prisma.category.findMany({
        where: { organizationId },
        select: { id: true, name: true },
      }),
    ]);
    const categoria = new Map(categorias.map((row) => [row.id, row.name]));
    const principales = (
      lista: readonly { key: string; amount: bigint }[],
      nombre: (key: string) => string,
    ) => {
      const sumas = new Map<string, bigint>();
      for (const row of lista)
        sumas.set(row.key, (sumas.get(row.key) ?? 0n) + row.amount);
      const total = [...sumas.values()].reduce((a, b) => a + b, 0n);
      return [...sumas]
        .sort((a, b) => (b[1] > a[1] ? 1 : -1))
        .slice(0, 3)
        .map(([key, amount]) => ({
          name: nombre(key),
          amountMinor: amount.toString(),
          sharePct: sharePct(amount, total),
        }));
    };
    return top.map((cliente) => {
      const suyas = lineas.filter((row) => row.customerId === cliente.id);
      const productos = new Map<string, number>();
      for (const row of suyas)
        productos.set(
          row.product,
          (productos.get(row.product) ?? 0) + row.units,
        );
      return {
        id: cliente.id,
        name: cliente.name,
        amountMinor: cliente.amount.toString(),
        tickets: cliente.tickets,
        averageMinor:
          divideRounded(cliente.amount, cliente.tickets)?.toString() ?? null,
        units: suyas.reduce((sum, row) => sum + row.units, 0),
        lastPurchaseAt: ultimas.get(cliente.id)?.toISOString() ?? null,
        laboratories: principales(
          suyas.map((row) => ({ key: row.lab, amount: row.amount })),
          (key) => this.labName(labs, key),
        ),
        categories: principales(
          suyas.map((row) => ({
            key: row.category ?? "none",
            amount: row.amount,
          })),
          (key) =>
            key === "none"
              ? "Sin categoría"
              : (categoria.get(key) ?? "Categoría"),
        ),
        products: [...productos]
          .sort((a, b) => b[1] - a[1])
          .slice(0, 5)
          .map(([name, units]) => ({ name, units })),
      };
    });
  }

  /**
   * Días de cobro y cumplimiento de cada cliente: imputa los créditos a las
   * ventas a cuenta (FIFO) con toda la historia hasta el fin del período.
   */
  async cobros(
    organizationId: string,
    branchIds: string[],
    period: ReportRange,
  ): Promise<ReportPaymentBehaviour> {
    const rows = await this.prisma.$queryRaw<
      {
        customerId: string;
        name: string;
        type: "DEBIT" | "CREDIT";
        amount: bigint;
        at: Date;
        dueOn: Date | null;
        isPayment: boolean;
      }[]
    >`
      SELECT m."customerId" AS "customerId", c.name, m.type::text AS type,
        m."amountMinor" AS amount, m."createdAt" AS at,
        s."accountDueDate" AS "dueOn", (m."paymentMethod" IS NOT NULL) AS "isPayment"
      FROM "CustomerAccountMovement" m
      JOIN "Customer" c ON c.id = m."customerId"
      LEFT JOIN "Sale" s ON s.id = m."saleId"
      WHERE m."organizationId" = ${organizationId}::uuid
        AND m."branchId" = ANY(${branchIds}::uuid[])
        AND m."createdAt" < ${period.end}
        AND m."customerId" IN (
          SELECT DISTINCT x."customerId" FROM "CustomerAccountMovement" x
          WHERE x."organizationId" = ${organizationId}::uuid
            AND x."branchId" = ANY(${branchIds}::uuid[])
            AND x.type = 'CREDIT' AND x."paymentMethod" IS NOT NULL
            AND x."createdAt" >= ${period.start} AND x."createdAt" < ${period.end}
        )`;
    const clientes = new Map<
      string,
      { name: string; deudas: Deuda[]; creditos: Credito[] }
    >();
    for (const row of rows) {
      const cliente = clientes.get(row.customerId) ?? {
        name: row.name,
        deudas: [],
        creditos: [],
      };
      const at = argentineDate(row.at);
      if (row.type === "DEBIT")
        cliente.deudas.push({
          at,
          amount: row.amount,
          dueOn: row.dueOn ? civil(row.dueOn) : null,
        });
      else
        cliente.creditos.push({
          at,
          amount: row.amount,
          isPayment: row.isPayment,
        });
      clientes.set(row.customerId, cliente);
    }
    return comportamientoDePago(
      [...clientes].map(([id, cliente]) => ({
        id,
        name: cliente.name,
        porciones: imputarCobros(
          cliente.deudas,
          cliente.creditos,
          period.from,
          period.to,
        ),
      })),
    );
  }

  /** Recibido por laboratorio del producto. */
  async recibidoPorLaboratorio(organizationId: string, receipts: Prisma.Sql) {
    const [rows, names] = await Promise.all([
      this.prisma.$queryRaw<{ lab: string; amount: bigint }[]>`
        SELECT ${LAB_KEY} AS lab, sum(ri.quantity * ri."unitCostMinor")::bigint AS amount
        FROM "PurchaseReceipt" r JOIN "PurchaseReceiptItem" ri ON ri."receiptId" = r.id
        JOIN "Product" p ON p.id = ri."productId"
        WHERE ${receipts} GROUP BY 1 ORDER BY amount DESC`,
      this.laboratorios(organizationId),
    ]);
    const total = rows.reduce((sum, row) => sum + row.amount, 0n);
    return rows.map((row) => ({
      id: row.lab === "none" ? null : row.lab,
      name: this.labName(names, row.lab),
      value: row.amount.toString(),
      sharePct: sharePct(row.amount, total),
    }));
  }

  /** Recepciones, productos y unidades de cada proveedor. */
  recibidoPorProveedor(receipts: Prisma.Sql) {
    return this.prisma.$queryRaw<
      {
        id: string;
        name: string;
        receipts: number;
        products: number;
        units: number;
        amount: bigint;
      }[]
    >`
      SELECT sp.id, sp.name, count(DISTINCT r.id)::int AS receipts,
        count(DISTINCT ri."productId")::int AS products,
        sum(ri.quantity)::int AS units,
        sum(ri.quantity * ri."unitCostMinor")::bigint AS amount
      FROM "PurchaseReceipt" r
      JOIN "PurchaseReceiptItem" ri ON ri."receiptId" = r.id
      JOIN "Purchase" pu ON pu.id = r."purchaseId"
      JOIN "Supplier" sp ON sp.id = pu."supplierId"
      WHERE ${receipts} GROUP BY sp.id, sp.name`;
  }

  /** Facturado por proveedor (fecha de emisión) en el rango. */
  facturadoPorProveedor(
    organizationId: string,
    branchIds: string[],
    period: { from: string; to: string },
  ) {
    return this.prisma.$queryRaw<
      { id: string; name: string; amount: bigint }[]
    >`
      SELECT sp.id, sp.name, sum(i."amountMinor")::bigint AS amount
      FROM "SupplierPayableInvoice" i JOIN "Supplier" sp ON sp.id = i."supplierId"
      WHERE i."organizationId" = ${organizationId}::uuid
        AND i."branchId" = ANY(${branchIds}::uuid[])
        AND i."issuedOn" >= ${period.from}::date AND i."issuedOn" <= ${period.to}::date
      GROUP BY sp.id, sp.name`;
  }

  /** El mismo producto recibido de distintos proveedores en el rango. */
  async preciosPorProveedor(
    receipts: Prisma.Sql,
  ): Promise<ReportSupplierPrices> {
    const rows = await this.prisma.$queryRaw<
      {
        productId: string;
        product: string;
        supplier: string;
        units: number;
        amount: bigint;
      }[]
    >`
      SELECT p.id AS "productId", p.name AS product, sp.name AS supplier,
        sum(ri.quantity)::int AS units,
        sum(ri.quantity * ri."unitCostMinor")::bigint AS amount
      FROM "PurchaseReceipt" r
      JOIN "PurchaseReceiptItem" ri ON ri."receiptId" = r.id
      JOIN "Purchase" pu ON pu.id = r."purchaseId"
      JOIN "Supplier" sp ON sp.id = pu."supplierId"
      JOIN "Product" p ON p.id = ri."productId"
      WHERE ${receipts} AND ri."unitCostMinor" > 0
      GROUP BY p.id, p.name, sp.id, sp.name`;
    return compararProveedores(rows);
  }

  /** Días de pago a proveedores con los pagos (no anulados) del período. */
  async pagosAProveedores(
    organizationId: string,
    branchIds: string[],
    period: { from: string; to: string },
  ): Promise<ReportPaymentBehaviour> {
    const rows = await this.prisma.$queryRaw<
      {
        id: string;
        name: string;
        amount: bigint;
        paidOn: Date;
        issuedOn: Date;
        dueOn: Date | null;
      }[]
    >`
      SELECT sp.id, sp.name, a."amountMinor" AS amount, pay."paidOn" AS "paidOn",
        i."issuedOn" AS "issuedOn", d."dueOn" AS "dueOn"
      FROM "SupplierPayableAllocation" a
      JOIN "SupplierPayablePayment" pay ON pay.id = a."paymentId"
      JOIN "SupplierPayableDue" d ON d.id = a."dueId"
      JOIN "SupplierPayableInvoice" i ON i.id = a."invoiceId"
      JOIN "Supplier" sp ON sp.id = i."supplierId"
      WHERE i."organizationId" = ${organizationId}::uuid
        AND i."branchId" = ANY(${branchIds}::uuid[])
        AND pay."voidedAt" IS NULL
        AND pay."paidOn" >= ${period.from}::date AND pay."paidOn" <= ${period.to}::date`;
    const proveedores = new Map<
      string,
      { name: string; porciones: PorcionPagada[] }
    >();
    for (const row of rows) {
      const proveedor = proveedores.get(row.id) ?? {
        name: row.name,
        porciones: [],
      };
      const emitida = civil(row.issuedOn);
      const pagada = civil(row.paidOn);
      const vence = row.dueOn ? civil(row.dueOn) : null;
      proveedor.porciones.push({
        amount: row.amount,
        days: Math.max(0, daysBetween(emitida, pagada)),
        agreedDays: vence ? Math.max(0, daysBetween(emitida, vence)) : null,
        late: vence ? pagada > vence : null,
      });
      proveedores.set(row.id, proveedor);
    }
    return comportamientoDePago(
      [...proveedores].map(([id, proveedor]) => ({ id, ...proveedor })),
    );
  }
}
