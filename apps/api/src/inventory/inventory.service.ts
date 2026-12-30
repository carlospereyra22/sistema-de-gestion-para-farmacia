import { createHash } from "node:crypto";
import {
  contextoSinConexion,
  guardarOperacionSinConexion,
  operacionYaRegistrada,
  unaSolaVezConClave,
} from "../common/offline/registro-sin-conexion";
import { verificarOperacionDeOtro } from "../sales/operacion-firmada";
import { camposPisados } from "../parties/proveedor-sin-conexion";
import {
  KIND_INVENTARIO,
  camposDelLote,
  hastaLoQueHay,
  type LoteDeLaOperacion,
  type OperacionInventarioSinConexion,
} from "./inventario-sin-conexion";
import {
  esLoteInterno,
  loteInternoParaIngreso,
  reglasDeLote,
} from "./lote-interno";
import {
  recibirStockEnTx,
  type DeudaDelIngreso,
  type SinConexion,
} from "./recibir-stock";

/** El cuerpo de la operación sin la referencia al lote (va por id). */
function sinLote<T extends { lote: unknown }>(cuerpo: T): Omit<T, "lote"> {
  const copia: Partial<T> = { ...cuerpo };
  delete copia.lote;
  return copia as Omit<T, "lote">;
}

import { enTandas } from "../common/db/en-tandas";
import { rangoDeParte } from "../catalog/catalogo-por-partes";
import { rangoDeHistorial } from "../common/db/rango-historial";
import {
  ForbiddenException,
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from "@nestjs/common";
import { Prisma } from "@prisma/client";

import { PrismaService } from "../prisma/prisma.service";
import { AuditService } from "../audit/audit.service";
import { payableToday } from "../supplier-payables/payable-rules";
import { SupplierPayablesService } from "../supplier-payables/supplier-payables.service";
import {
  loadLotHistories,
  lotReturnableStock,
  lotSupplierBreakdown,
  SUPPLIER_ADJUSTMENT,
  STOCK_SPLIT,
} from "./lot-suppliers";
import { stockAvailability } from "./stock-availability";
import { abrirCajasEnTx, splitPayload, type SplitInput } from "./stock-split";
import {
  inventoryCosts,
  lotAdjustments,
  lotReturns,
  RECEPCION_CON_COSTO,
} from "./lot-costs";

function lotSupplierStock(
  stock: ReturnType<typeof lotReturnableStock>,
  names: Map<string, string>,
) {
  return {
    suppliers: [...stock.suppliers].map(([id, quantity]) => ({
      id,
      name: names.get(id)!,
      quantity,
    })),
    unassignedQuantity: stock.unassigned,
  };
}

@Injectable()
export class InventoryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly payables: SupplierPayablesService = new SupplierPayablesService(
      prisma,
      audit,
    ),
  ) {}

  async editLot(
    actorId: string,
    organizationId: string,
    branchId: string,
    id: string,
    input: {
      number: string;
      expiresAt: string | null;
      expectedVersion: number;
      reason: string;
      unitCostMinor?: string;
    },
  ) {
    await this.assert(actorId, organizationId, "INVENTORY_ADJUST");
    await this.branch(organizationId, branchId);
    if (
      input.unitCostMinor !== undefined &&
      (typeof input.unitCostMinor !== "string" ||
        !/^\d{1,14}$/.test(input.unitCostMinor))
    )
      throw new BadRequestException(
        "Indicá un costo válido, no negativo y expresado en centavos.",
      );
    const unitCostMinor =
      input.unitCostMinor === undefined
        ? undefined
        : BigInt(input.unitCostMinor);
    const number = input.number.trim();
    if (
      !number ||
      number.length > 100 ||
      input.reason.trim().length < 3 ||
      input.reason.length > 300
    )
      throw new BadRequestException("Indicá un lote y un motivo válidos.");
    const expiresAt =
      input.expiresAt === null
        ? null
        : new Date(`${input.expiresAt}T00:00:00.000Z`);
    if (
      expiresAt &&
      (Number.isNaN(expiresAt.valueOf()) ||
        expiresAt.toISOString().slice(0, 10) !== input.expiresAt)
    )
      throw new BadRequestException("La fecha de vencimiento no es válida.");
    try {
      return await this.prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM "ProductLot" WHERE id=${id}::uuid AND "organizationId"=${organizationId}::uuid AND "branchId"=${branchId}::uuid FOR UPDATE`;
        const before = await tx.productLot.findFirst({
          where: { id, organizationId, branchId },
        });
        if (!before)
          throw new NotFoundException("Lote no disponible en esta sucursal.");
        if (before.metadataVersion !== input.expectedVersion)
          throw new ConflictException(
            "El lote cambió en otro equipo. Actualizá el inventario antes de guardar.",
          );
        const reglas = await reglasDeLote(tx, organizationId, before.productId);
        if (
          reglas.sinLote &&
          esLoteInterno(before.number) &&
          number !== before.number
        )
          throw new BadRequestException(
            "Este producto no lleva lote: el número no se puede cambiar.",
          );
        // Quitar una fecha vieja sí se puede; poner una, no.
        if (
          reglas.sinVencimiento &&
          expiresAt &&
          expiresAt.getTime() !== before.expiresAt?.getTime()
        )
          throw new BadRequestException("Este producto no lleva vencimiento.");
        if (
          await tx.transferItem.findFirst({
            where: {
              lotId: id,
              transfer: {
                organizationId,
                status: { in: ["PREPARED", "IN_TRANSIT"] },
              },
            },
          })
        )
          throw new ConflictException(
            "Completá o cancelá la transferencia pendiente de este lote antes de corregirlo.",
          );
        const after = await tx.productLot.update({
          where: { id },
          data: {
            number,
            expiresAt,
            unitCostMinor,
            metadataVersion: { increment: 1 },
          },
        });
        // Corregir el costo corrige la última recepción del lote, que es lo que
        // muestra Productos. El valor anterior queda en la auditoría y la compra
        // conserva lo que se facturó.
        if (
          unitCostMinor !== undefined &&
          unitCostMinor !== before.unitCostMinor
        ) {
          const receipt = await tx.inventoryMovement.findFirst({
            where: { lotId: id, ...RECEPCION_CON_COSTO },
            orderBy: [{ occurredAt: "desc" }, { id: "desc" }],
            select: { id: true },
          });
          if (receipt)
            await tx.inventoryMovement.update({
              where: { id: receipt.id },
              data: { unitCostMinor },
            });
        }
        await this.audit.recordInTransaction(tx, {
          organizationId,
          branchId,
          actorId,
          entityType: "PRODUCT_LOT",
          entityId: id,
          action: "METADATA_UPDATED",
          before: {
            number: before.number,
            unitCostMinor: before.unitCostMinor.toString(),
            expiresAt: before.expiresAt?.toISOString() ?? null,
            metadataVersion: before.metadataVersion,
          },
          after: {
            number,
            unitCostMinor: after.unitCostMinor.toString(),
            expiresAt: expiresAt?.toISOString() ?? null,
            metadataVersion: after.metadataVersion,
            reason: input.reason.trim(),
          },
        });
        return {
          id,
          number,
          unitCostMinor: after.unitCostMinor.toString(),
          expiresAt,
          metadataVersion: after.metadataVersion,
        };
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      )
        throw new ConflictException(
          "Ya existe ese número de lote para este producto en la sucursal. No se fusionaron existencias.",
        );
      throw error;
    }
  }

  async stock(
    actorId: string,
    organizationId: string,
    branchId: string,
    /** Sólo estos productos (SISTEMA-177). */
    productIds?: readonly string[],
  ) {
    const seesCosts = await this.puedeVerStock(
      actorId,
      organizationId,
      branchId,
    );
    if (productIds?.length === 0) return [];
    return this.armarStock(
      organizationId,
      branchId,
      seesCosts,
      undefined,
      productIds,
    );
  }

  /**
   * Permiso de stock y si ve costos: el mostrador consulta stock sin costos.
   * Alcanza con vender: sin las existencias Ventas no funciona (SISTEMA-216).
   */
  private async puedeVerStock(
    actorId: string,
    organizationId: string,
    branchId: string,
  ) {
    const permisos = await this.permissionCodes(actorId, organizationId);
    if (!permisos.has("SALE_MANAGE"))
      await this.assert(actorId, organizationId, "INVENTORY_READ");
    await this.branch(organizationId, branchId);
    return permisos.has("COST_READ");
  }

  /**
   * Stock por partes (SISTEMA-77), como el catálogo: la parte de un lote es la
   * de su producto (dos primeros caracteres del id). La versión resume todo lo
   * que cambia lo que se devuelve de cada lote: el lote, el nombre del
   * producto, sus cargas y devoluciones por proveedor (de ahí sale de quién son
   * las unidades), los proveedores y si se ven los costos.
   */
  async stockVersions(
    actorId: string,
    organizationId: string,
    branchId: string,
  ): Promise<{ partes: Record<string, string> }> {
    const seesCosts = await this.puedeVerStock(
      actorId,
      organizationId,
      branchId,
    );
    return {
      partes: await this.versionesDeStock(organizationId, branchId, seesCosts),
    };
  }

  /** Lotes de algunas partes del stock, con la versión de cada una. */
  async stockParts(
    actorId: string,
    organizationId: string,
    branchId: string,
    partes: string[],
  ) {
    const seesCosts = await this.puedeVerStock(
      actorId,
      organizationId,
      branchId,
    );
    // La versión se lee antes que los lotes: si algo cambia en el medio, la
    // PC queda con una versión vieja y la vuelve a pedir, nunca al revés.
    const todas = await this.versionesDeStock(
      organizationId,
      branchId,
      seesCosts,
    );
    const lotes = await this.armarStock(
      organizationId,
      branchId,
      seesCosts,
      partes,
    );
    return {
      versiones: Object.fromEntries(
        partes.map((parte) => [parte, todas[parte] ?? null]),
      ),
      lotes,
    };
  }

  private async versionesDeStock(
    organizationId: string,
    branchId: string,
    seesCosts: boolean,
  ) {
    const [filas, proveedores] = await Promise.all([
      this.prisma.$queryRaw<{ parte: string; huella: string }[]>`
        WITH lotes AS (
          SELECT * FROM "ProductLot"
          WHERE "organizationId" = ${organizationId}::uuid
            AND "branchId" = ${branchId}::uuid
            AND quantity > 0
        ), cargas AS (
          SELECT m."lotId", count(*) AS c, sum(m.quantity) AS s, max(m."occurredAt") AS u
          FROM "InventoryMovement" m JOIN lotes ON lotes.id = m."lotId"
          WHERE m.type IN ('PURCHASE_RECEIPT', 'TRANSFER_IN')
             OR (m.type IN ('ADJUSTMENT_IN', 'ADJUSTMENT_OUT')
                 AND m."referenceType" = ${SUPPLIER_ADJUSTMENT})
             OR (m.type = 'ADJUSTMENT_IN' AND m."referenceType" = ${STOCK_SPLIT})
          GROUP BY m."lotId"
        ), devoluciones AS (
          SELECT r."lotId", count(*) AS c, sum(r.quantity) AS s, max(r."createdAt") AS u
          FROM "SupplierReturn" r JOIN lotes ON lotes.id = r."lotId"
          GROUP BY r."lotId"
        )
        SELECT substr(lotes."productId"::text, 1, 2) AS parte,
          md5(string_agg(concat(
            lotes.id, ':', lotes.quantity, ':', lotes."expiresAt", ':', lotes.number, ':',
            lotes."unitCostMinor", ':', lotes."packFactor", ':', lotes."packCount", ':',
            lotes."metadataVersion", ':', lotes."createdAt", ':', p.name, ':',
            cargas.c, ':', cargas.s, ':', cargas.u, ':',
            devoluciones.c, ':', devoluciones.s, ':', devoluciones.u
          ), ',' ORDER BY lotes.id)) AS huella
        FROM lotes
        LEFT JOIN "Product" p ON p.id = lotes."productId"
        LEFT JOIN cargas ON cargas."lotId" = lotes.id
        LEFT JOIN devoluciones ON devoluciones."lotId" = lotes.id
        GROUP BY 1`,
      this.prisma.$queryRaw<{ huella: string | null }[]>`
        SELECT md5(string_agg(concat(id, ':', name, ':', active), ',' ORDER BY id)) AS huella
        FROM "Supplier" WHERE "organizationId" = ${organizationId}::uuid`,
    ]);
    const contexto = `${seesCosts ? "costos" : "sin-costos"}|${proveedores[0]?.huella ?? "-"}`;
    return Object.fromEntries(
      filas.map(({ parte, huella }) => [
        parte,
        createHash("sha1")
          .update(`${contexto}|${huella}`)
          .digest("hex")
          .slice(0, 20),
      ]),
    );
  }

  private async armarStock(
    organizationId: string,
    branchId: string,
    seesCosts: boolean,
    partes?: string[],
    /** Sólo estos productos: una página de Productos (SISTEMA-177, hasta 200). */
    productIds?: readonly string[],
  ) {
    const rangos = partes?.map((parte) => rangoDeParte(parte));
    const lots = await this.prisma.productLot.findMany({
      where: {
        organizationId,
        branchId,
        quantity: { gt: 0 },
        ...(rangos ? { OR: rangos.map((productId) => ({ productId })) } : {}),
        ...(productIds ? { productId: { in: [...productIds] } } : {}),
      },
      orderBy: [{ expiresAt: "asc" }, { createdAt: "asc" }],
    });
    // Los nombres por organización, no por una lista de ids (SISTEMA-74).
    const products = await this.prisma.product.findMany({
      where: {
        organizationId,
        ...(rangos ? { OR: rangos.map((id) => ({ id })) } : {}),
        ...(productIds ? { id: { in: [...productIds] } } : {}),
      },
      select: { id: true, name: true },
    });
    const names = new Map(
      products.map((product) => [product.id, product.name]),
    );
    const histories = await loadLotHistories(
      this.prisma,
      lots.map((lot) => lot.id),
    );
    const breakdowns = new Map(
      lots.map((lot) => [
        lot.id,
        lotSupplierBreakdown(lot.quantity, histories.get(lot.id)!),
      ]),
    );
    const supplierIds = [...breakdowns.values()].flatMap((breakdown) =>
      [...breakdown.keys()].filter((id) => id !== null),
    );
    const suppliers = supplierIds.length
      ? await this.prisma.supplier.findMany({
          where: {
            organizationId,
            id: { in: [...new Set(supplierIds)] },
            active: true,
          },
          select: { id: true, name: true },
        })
      : [];
    const supplierNames = new Map(
      suppliers.map((supplier) => [supplier.id, supplier.name]),
    );
    const activeSuppliers = new Set(supplierNames.keys());
    return lots.map(({ unitCostMinor, ...lot }) => ({
      ...lot,
      ...stockAvailability(lot),
      productName: names.get(lot.productId) ?? "Producto eliminado",
      ...(seesCosts ? { unitCostMinor: unitCostMinor.toString() } : {}),
      ...lotSupplierStock(
        lotReturnableStock(breakdowns.get(lot.id)!, activeSuppliers),
        supplierNames,
      ),
    }));
  }

  // Sólo lectura de costos: lo que se pagó en cada recepción y el último costo
  // de cada producto en la sucursal.
  async costs(
    actorId: string,
    organizationId: string,
    branchId: string,
    /** Sólo estos productos (SISTEMA-177). */
    productIds?: readonly string[],
  ) {
    await this.assert(actorId, organizationId, "COST_READ");
    await this.branch(organizationId, branchId);
    return (
      await this.armarCostos(organizationId, branchId, undefined, productIds)
    ).costos;
  }

  /**
   * Costos por partes (SISTEMA-78), como el stock: la parte es la del
   * producto. La versión cambia con las recepciones y ajustes con costo, el
   * costo y la fecha de cada lote, si le queda stock, los ajustes y
   * devoluciones de sus lotes y los proveedores. Una venta que no vacía un
   * lote no cambia nada.
   */
  async costsVersions(
    actorId: string,
    organizationId: string,
    branchId: string,
  ): Promise<{ partes: Record<string, string> }> {
    await this.assert(actorId, organizationId, "COST_READ");
    await this.branch(organizationId, branchId);
    return { partes: await this.versionesDeCostos(organizationId, branchId) };
  }

  /** Costos de algunas partes, cada una por separado y con su versión. */
  async costsParts(
    actorId: string,
    organizationId: string,
    branchId: string,
    partes: string[],
  ) {
    await this.assert(actorId, organizationId, "COST_READ");
    await this.branch(organizationId, branchId);
    // La versión se lee antes: si algo cambia en el medio, se vuelve a pedir.
    const todas = await this.versionesDeCostos(organizationId, branchId);
    const { costos, productoDeLote } = await this.armarCostos(
      organizationId,
      branchId,
      partes,
    );
    const parteDeLote = (lotId: string) =>
      (productoDeLote.get(lotId) ?? "").slice(0, 2).toLowerCase();
    const proveedores = new Map(costos.suppliers.map((s) => [s.id, s]));
    return {
      versiones: Object.fromEntries(
        partes.map((parte) => [parte, todas[parte] ?? null]),
      ),
      partes: Object.fromEntries(
        partes.map((parte) => {
          const lots = costos.lots.filter(
            (l) => parteDeLote(l.lotId) === parte,
          );
          const adjustments = costos.adjustments.filter(
            (a) => parteDeLote(a.lotId) === parte,
          );
          const usados = new Set(
            [
              ...lots.flatMap((l) => l.receipts.map((r) => r.supplierId)),
              ...adjustments.map((a) => a.supplierId),
            ].filter((id): id is string => Boolean(id)),
          );
          return [
            parte,
            {
              products: costos.products.filter(
                (p) => p.productId.slice(0, 2).toLowerCase() === parte,
              ),
              lots,
              adjustments,
              suppliers: [...usados].flatMap((id) => {
                const proveedor = proveedores.get(id);
                return proveedor ? [proveedor] : [];
              }),
            },
          ];
        }),
      ),
    };
  }

  private async versionesDeCostos(organizationId: string, branchId: string) {
    const [filas, proveedores] = await Promise.all([
      this.prisma.$queryRaw<{ parte: string; huella: string }[]>`
        WITH lotes AS (
          SELECT substr("productId"::text, 1, 2) AS parte,
            md5(string_agg(concat(id, ':', quantity > 0, ':', "unitCostMinor", ':', "createdAt"), ',' ORDER BY id)) AS h
          FROM "ProductLot"
          WHERE "organizationId" = ${organizationId}::uuid AND "branchId" = ${branchId}::uuid
          GROUP BY 1
        ), cargas AS (
          SELECT substr("productId"::text, 1, 2) AS parte,
            concat(count(*), ':', sum(quantity), ':', max("occurredAt"), ':', sum(COALESCE("unitCostMinor", 0))) AS h
          FROM "InventoryMovement"
          WHERE "organizationId" = ${organizationId}::uuid AND "branchId" = ${branchId}::uuid
            AND "lotId" IS NOT NULL
            AND (type = 'PURCHASE_RECEIPT' OR (type IN ('ADJUSTMENT_IN', 'TRANSFER_IN') AND "unitCostMinor" IS NOT NULL))
          GROUP BY 1
        ), ajustes AS (
          SELECT substr(l."productId"::text, 1, 2) AS parte,
            concat(count(*), ':', max(a."createdAt")) AS h
          FROM "AuditLog" a JOIN "ProductLot" l ON l.id = a."entityId"
          WHERE a."organizationId" = ${organizationId}::uuid AND a."branchId" = ${branchId}::uuid
            AND a."entityType" = 'PRODUCT_LOT' AND a.action = 'STOCK_ADJUSTED'
          GROUP BY 1
        ), devoluciones AS (
          SELECT substr("productId"::text, 1, 2) AS parte,
            concat(count(*), ':', max("createdAt")) AS h
          FROM "SupplierReturn"
          WHERE "organizationId" = ${organizationId}::uuid AND "branchId" = ${branchId}::uuid
          GROUP BY 1
        )
        SELECT lotes.parte, concat(lotes.h, '|', cargas.h, '|', ajustes.h, '|', devoluciones.h) AS huella
        FROM lotes
        LEFT JOIN cargas USING (parte)
        LEFT JOIN ajustes USING (parte)
        LEFT JOIN devoluciones USING (parte)`,
      this.prisma.$queryRaw<{ huella: string | null }[]>`
        SELECT md5(string_agg(concat(id, ':', name), ',' ORDER BY id)) AS huella
        FROM "Supplier" WHERE "organizationId" = ${organizationId}::uuid`,
    ]);
    // v2: la respuesta dice qué costos no son de una compra (SISTEMA-222).
    const contexto = `v2|${proveedores[0]?.huella ?? "-"}`;
    return Object.fromEntries(
      filas.map(({ parte, huella }) => [
        parte,
        createHash("sha1")
          .update(`${contexto}|${huella}`)
          .digest("hex")
          .slice(0, 20),
      ]),
    );
  }

  /** Costos de la sucursal, o de algunas partes (por producto). */
  private async armarCostos(
    organizationId: string,
    branchId: string,
    partes?: string[],
    /** Sólo estos productos: una página de Productos (SISTEMA-177, hasta 200). */
    productIds?: readonly string[],
  ) {
    const rangos = partes?.map((parte) => rangoDeParte(parte));
    const porProducto = productIds
      ? { productId: { in: [...productIds] } }
      : rangos
        ? { OR: rangos.map((productId) => ({ productId })) }
        : {};
    const [movements, lots] = await Promise.all([
      this.prisma.inventoryMovement.findMany({
        where: {
          organizationId,
          branchId,
          lotId: { not: null },
          OR: [
            { type: "PURCHASE_RECEIPT" },
            {
              type: { in: ["ADJUSTMENT_IN", "TRANSFER_IN"] },
              unitCostMinor: { not: null },
            },
          ],
          ...(rangos || productIds ? { AND: [porProducto] } : {}),
        },
        orderBy: [{ occurredAt: "asc" }, { id: "asc" }],
        select: {
          id: true,
          productId: true,
          lotId: true,
          quantity: true,
          occurredAt: true,
          unitCostMinor: true,
          referenceType: true,
          supplierId: true,
          type: true,
        },
      }),
      this.prisma.productLot.findMany({
        where: { organizationId, branchId, ...porProducto },
        select: {
          id: true,
          productId: true,
          quantity: true,
          unitCostMinor: true,
          createdAt: true,
        },
      }),
    ]);
    const stockedLotIds = lots
      .filter((lot) => lot.quantity > 0)
      .map((lot) => lot.id);
    // Por tandas: con muchos lotes o recepciones un solo `IN` excede el
    // límite de parámetros de PostgreSQL (SISTEMA-74).
    const [purchaseItems, adjustments, returns] = await Promise.all([
      enTandas(
        movements
          .filter((movement) => movement.unitCostMinor === null)
          .map((movement) => movement.id),
        (tanda) =>
          this.prisma.purchaseReceiptItem.findMany({
            where: { movementId: { in: tanda } },
            select: { movementId: true, unitCostMinor: true },
          }),
      ),
      enTandas(stockedLotIds, (tanda) =>
        this.prisma.auditLog.findMany({
          where: {
            organizationId,
            branchId,
            entityType: "PRODUCT_LOT",
            action: "STOCK_ADJUSTED",
            entityId: { in: tanda },
          },
          select: { entityId: true, createdAt: true, after: true },
        }),
      ),
      enTandas(stockedLotIds, (tanda) =>
        this.prisma.supplierReturn.findMany({
          where: { organizationId, branchId, lotId: { in: tanda } },
          select: {
            lotId: true,
            supplierId: true,
            quantity: true,
            reason: true,
            createdAt: true,
          },
        }),
      ),
    ]);
    const lotChanges = [...lotAdjustments(adjustments), ...lotReturns(returns)];
    // Incluye los dados de baja: el historial conserva quién entregó cada carga.
    const supplierIds = [
      ...new Set(
        [...movements, ...lotChanges].flatMap((item) =>
          item.supplierId ? [item.supplierId] : [],
        ),
      ),
    ];
    const suppliers = await enTandas(supplierIds, (tanda) =>
      this.prisma.supplier.findMany({
        where: { organizationId, id: { in: tanda } },
        select: { id: true, name: true },
      }),
    );
    return {
      costos: {
        ...inventoryCosts(
          movements,
          new Map(
            purchaseItems.map((item) => [item.movementId, item.unitCostMinor]),
          ),
          lots,
        ),
        adjustments: lotChanges,
        suppliers,
      },
      productoDeLote: new Map(lots.map((lot) => [lot.id, lot.productId])),
    };
  }

  async expiring(actorId: string, organizationId: string, branchId: string) {
    const lots = await this.stock(actorId, organizationId, branchId);
    const limit = new Date();
    limit.setDate(limit.getDate() + 90);
    return lots.filter((lot) => lot.expiresAt && lot.expiresAt <= limit);
  }

  /**
   * Ingresos y ajustes de la sucursal del rango pedido, por defecto los
   * últimos 90 días (SISTEMA-74): antes traía todo el historial.
   */
  async history(
    actorId: string,
    organizationId: string,
    branchId: string,
    filtro: { desde?: string; hasta?: string } = {},
  ) {
    await this.assert(actorId, organizationId, "INVENTORY_READ");
    await this.branch(organizationId, branchId);
    const { inicio, fin } = rangoDeHistorial(filtro);
    const movements = await this.prisma.inventoryMovement.findMany({
      where: {
        organizationId,
        branchId,
        occurredAt: { gte: inicio, ...(fin ? { lte: fin } : {}) },
        type: {
          in: [
            "PURCHASE_RECEIPT",
            "ADJUSTMENT_IN",
            "ADJUSTMENT_OUT",
            "SUPPLIER_RETURN",
          ],
        },
      },
      orderBy: [{ occurredAt: "desc" }, { id: "desc" }],
      // Sin el costo (SISTEMA-155): es BigInt, JSON no lo serializa y el
      // historial daba error 500 con cualquier ingreso con costo. Además este
      // listado sólo pide INVENTORY_READ, que no habilita ver costos.
      omit: { unitCostMinor: true },
    });
    // Por tandas y sin repetidos: un `IN` por movimiento excede el límite de
    // parámetros de PostgreSQL con historiales grandes (SISTEMA-74).
    const [products, lots] = await Promise.all([
      enTandas(
        movements.map((item) => item.productId),
        (tanda) =>
          this.prisma.product.findMany({
            where: { organizationId, id: { in: tanda } },
            select: { id: true, name: true },
          }),
      ),
      enTandas(
        movements.flatMap((item) => (item.lotId ? [item.lotId] : [])),
        (tanda) =>
          this.prisma.productLot.findMany({
            where: { organizationId, branchId, id: { in: tanda } },
            select: { id: true, number: true },
          }),
      ),
    ]);
    const names = new Map(products.map((item) => [item.id, item.name]));
    const numbers = new Map(lots.map((item) => [item.id, item.number]));
    return movements.map((item) => ({
      ...item,
      productName: names.get(item.productId) ?? "Producto no disponible",
      lotNumber: item.lotId ? (numbers.get(item.lotId) ?? null) : null,
    }));
  }

  async receive(
    actorId: string,
    input: {
      organizationId: string;
      branchId: string;
      productId: string;
      supplierId: string | null;
      lotNumber: string;
      quantity: number;
      unitCostMinor: number;
      /** Como llegó en el pedido: es parte de la huella de la operación. */
      expiresAt?: string | Date;
      debt?: DeudaDelIngreso;
      /** Clave de la operación (SISTEMA-216): repetida, no suma otra vez. */
      requestId?: string;
    },
  ) {
    await this.assert(actorId, input.organizationId, "INVENTORY_MANAGE");
    await this.branch(input.organizationId, input.branchId);
    const product = await this.prisma.product.findFirst({
      where: {
        id: input.productId,
        organizationId: input.organizationId,
        active: true,
      },
    });
    if (!product)
      throw new NotFoundException(
        "El producto no está disponible en esta empresa.",
      );
    const { requestId, organizationId, branchId, ...cuerpo } = input;
    return this.prisma.$transaction(
      (tx) =>
        unaSolaVezConClave<
          Awaited<ReturnType<InventoryService["recibirConDeudaEnTx"]>>
        >(
          tx,
          {
            // Con deuda ya la reconoce la clave de la deuda, que además
            // contesta cuál es.
            clave: cuerpo.debt ? undefined : requestId,
            kind: KIND_INVENTARIO.INGRESO,
            negocio: { tipo: "INGRESO", cuerpo },
            organizationId,
            branchId,
            actorId,
          },
          async () => {
            const lote = await this.recibirConDeudaEnTx(
              tx,
              actorId,
              product.name,
              {
                ...cuerpo,
                organizationId,
                branchId,
                expiresAt: cuerpo.expiresAt
                  ? new Date(cuerpo.expiresAt)
                  : undefined,
              },
            );
            return { entityId: lote.id, resultado: lote };
          },
          async (id) => {
            const lote = await tx.productLot.findUniqueOrThrow({
              where: { id: id! },
            });
            return { ...lote, unitCostMinor: lote.unitCostMinor.toString() };
          },
        ),
      { timeout: 15000 },
    );
  }

  /**
   * El ingreso y, si se pidió, lo que se le queda debiendo al proveedor en
   * Cuentas por pagar (SISTEMA-211, pedido del usuario: «cargo un pedido desde
   * Inventario y no me lo deja en Cuentas por pagar»). Todo o nada, y con el
   * permiso de Cuentas por pagar, como al recibir una compra.
   */
  private async recibirConDeudaEnTx(
    tx: Prisma.TransactionClient,
    actorId: string,
    producto: string,
    {
      debt,
      ...ingreso
    }: Parameters<typeof recibirStockEnTx>[2] & { debt?: DeudaDelIngreso },
    sinConexion?: SinConexion,
  ) {
    if (!debt) return recibirStockEnTx(tx, actorId, ingreso, sinConexion);
    const { organizationId, branchId, supplierId } = ingreso;
    if (!supplierId)
      throw new BadRequestException(
        "Elegí el proveedor para registrar la deuda.",
      );
    // El mismo bloqueo que usa Cuentas por pagar: dos envíos iguales a la vez
    // no suman el stock dos veces.
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`payable:${organizationId}:${debt.operationId}`},0))::text`;
    const registrada = await tx.supplierPayableInvoice.findUnique({
      where: {
        organizationId_operationId: {
          organizationId,
          operationId: debt.operationId,
        },
      },
      select: {
        id: true,
        branchId: true,
        supplierId: true,
        amountMinor: true,
      },
    });
    if (registrada) {
      if (
        registrada.branchId !== branchId ||
        registrada.supplierId !== supplierId ||
        registrada.amountMinor.toString() !== debt.amountMinor
      )
        throw new ConflictException(
          "Este ingreso ya se registró con otros datos. Actualizá Inventario.",
        );
      // Un reintento: el lote de ese ingreso, sin volver a sumar.
      const movimiento = await tx.inventoryMovement.findFirst({
        where: {
          organizationId,
          branchId,
          supplierId,
          productId: ingreso.productId,
          quantity: ingreso.quantity,
          type: "PURCHASE_RECEIPT",
        },
        orderBy: { occurredAt: "desc" },
        select: { lotId: true },
      });
      const lote = movimiento?.lotId
        ? await tx.productLot.findUnique({ where: { id: movimiento.lotId } })
        : null;
      if (!lote)
        throw new ConflictException(
          "Este ingreso ya se registró con otros datos. Actualizá Inventario.",
        );
      return {
        ...lote,
        unitCostMinor: lote.unitCostMinor.toString(),
        payableInvoiceId: registrada.id,
      };
    }
    const lote = await recibirStockEnTx(tx, actorId, ingreso, sinConexion);
    const deuda = await this.payables.create(
      actorId,
      organizationId,
      branchId,
      {
        operationId: debt.operationId,
        supplierId,
        documentType: "OTRO",
        pointOfSale: "",
        documentNumber: "",
        issuedOn: payableToday(sinConexion?.contexto.occurredAt),
        amountMinor: debt.amountMinor,
        dues: debt.dues?.length
          ? debt.dues
          : [{ dueOn: debt.dueOn, amountMinor: debt.amountMinor }],
        reference: `Inventario · ${ingreso.quantity} × ${producto}`.slice(
          0,
          120,
        ),
      },
      tx,
      undefined,
      sinConexion?.contexto,
    );
    // Para abrir esa deuda desde el aviso de Inventario.
    return { ...lote, payableInvoiceId: deuda.id };
  }

  async adjust(
    actorId: string,
    input: {
      organizationId: string;
      branchId: string;
      lotId: string;
      quantity: number;
      reason: string;
      supplierId?: string | null;
      unitCostMinor?: number;
      /** Clave de la operación (SISTEMA-216): repetida, no ajusta otra vez. */
      requestId?: string;
    },
  ) {
    await this.assert(actorId, input.organizationId, "INVENTORY_ADJUST");
    if (input.unitCostMinor !== undefined && input.quantity < 0)
      throw new BadRequestException(
        "El costo solo se indica al sumar unidades.",
      );
    if (!input.quantity)
      throw new ForbiddenException(
        "La variación de cantidad no puede ser 0: no modificaría el stock. Ingresá un número positivo para sumar unidades o negativo para restarlas. Para dejar el lote en cero, restá su cantidad actual.",
      );
    const { requestId, ...ajuste } = input;
    const { organizationId, branchId, lotId, ...cuerpo } = ajuste;
    return this.prisma.$transaction((tx) =>
      unaSolaVezConClave<Awaited<ReturnType<InventoryService["ajustarEnTx"]>>>(
        tx,
        {
          clave: requestId,
          kind: KIND_INVENTARIO.AJUSTE,
          negocio: { tipo: "AJUSTE", cuerpo: { ...cuerpo, lote: { lotId } } },
          organizationId,
          branchId,
          actorId,
        },
        async () => ({
          entityId: lotId,
          resultado: await this.ajustarEnTx(tx, actorId, ajuste),
        }),
        async () =>
          tx.productLot.findUniqueOrThrow({
            where: { id: lotId },
            select: { id: true, quantity: true },
          }),
      ),
    );
  }

  /**
   * Abrir cajas (SISTEMA-103): N cajas de un lote pasan al producto vinculado
   * con el mismo lote y vencimiento. Un reintento con el mismo `requestId`
   * devuelve la apertura ya hecha; con otros datos, 409.
   */
  async split(
    actorId: string,
    organizationId: string,
    branchId: string,
    input: SplitInput,
  ) {
    await this.assert(actorId, organizationId, "INVENTORY_MANAGE");
    const payloadHash = splitPayload(input);
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtextextended(${`split:${organizationId}:${input.requestId}`}, 0))`;
      const previous = await tx.stockSplit.findUnique({
        where: {
          organizationId_requestId: {
            organizationId,
            requestId: input.requestId,
          },
        },
      });
      if (previous) {
        if (
          previous.payloadHash !== payloadHash ||
          previous.branchId !== branchId
        )
          throw new ConflictException(
            "Esta apertura ya se usó con otros datos. Actualizá el inventario.",
          );
        return {
          id: previous.id,
          sourceLotId: previous.sourceLotId,
          targetLotId: previous.targetLotId,
          targetProductId: previous.targetProductId,
          boxes: previous.boxes,
          units: previous.boxes * previous.factor,
        };
      }
      return abrirCajasEnTx(
        tx,
        { actorId, organizationId, branchId },
        { ...input, payloadHash },
      );
    });
  }

  /**
   * Sumar con otro costo a un lote interno (SISTEMA-183) no le cambia el costo:
   * las unidades van al lote interno de ese costo. En los demás, el elegido.
   */
  private async loteDelAjuste(
    tx: Prisma.TransactionClient,
    input: {
      organizationId: string;
      branchId: string;
      lotId: string;
      quantity: number;
      unitCostMinor?: number;
    },
  ) {
    if (input.unitCostMinor === undefined || input.quantity <= 0)
      return input.lotId;
    const { organizationId, branchId } = input;
    const costoMinor = BigInt(input.unitCostMinor);
    const lote = await tx.productLot.findFirst({
      where: { id: input.lotId, organizationId, branchId },
      select: {
        productId: true,
        number: true,
        unitCostMinor: true,
        expiresAt: true,
      },
    });
    if (
      !lote ||
      !esLoteInterno(lote.number) ||
      lote.unitCostMinor === costoMinor
    )
      return input.lotId;
    const { productId } = lote;
    const interno = await loteInternoParaIngreso(tx, {
      organizationId,
      branchId,
      productId,
      costoMinor,
      vence: lote.expiresAt,
    });
    if (!interno) return input.lotId;
    const { number, expiresAt } = interno;
    const destino = await tx.productLot.upsert({
      where: {
        branchId_productId_number: { branchId, productId, number },
      },
      create: {
        organizationId,
        branchId,
        productId,
        number,
        expiresAt,
        quantity: 0,
        unitCostMinor: costoMinor,
      },
      update: {},
      select: { id: true },
    });
    return destino.id;
  }

  /** El ajuste dentro de una transacción (también el hecho sin conexión). */
  private async ajustarEnTx(
    tx: Prisma.TransactionClient,
    actorId: string,
    input: {
      organizationId: string;
      branchId: string;
      lotId: string;
      quantity: number;
      reason: string;
      supplierId?: string | null;
      unitCostMinor?: number;
    },
    sinConexion?: SinConexion,
  ) {
    input = {
      ...input,
      lotId: await this.loteDelAjuste(tx, input),
    };
    // Dos ajustes a la vez no pueden pasarse de lo que tiene el proveedor.
    await tx.$queryRaw`SELECT id FROM "ProductLot" WHERE id=${input.lotId}::uuid FOR UPDATE`;
    const lot = await tx.productLot.findFirst({
      where: {
        id: input.lotId,
        organizationId: input.organizationId,
        branchId: input.branchId,
      },
    });
    if (!lot) throw new NotFoundException("El lote no está disponible.");
    // Sin conexión, una salida se registra hasta lo que hay (SISTEMA-79).
    if (sinConexion) {
      input = await this.ajusteSinConexion(tx, lot, input, sinConexion);
      if (!input.quantity) return { id: lot.id, quantity: lot.quantity };
    }
    if (lot.quantity + input.quantity < 0)
      throw new ForbiddenException("El ajuste dejaría el stock en negativo.");
    if (!sinConexion) await this.assertAdjustmentSupplier(tx, lot, input);
    const updated = await tx.productLot.update({
      where: { id: lot.id },
      data: {
        quantity: { increment: input.quantity },
        // Igual que una recepción: el costo del lote pasa a ser el último.
        ...(input.unitCostMinor === undefined
          ? {}
          : {
              unitCostMinor: BigInt(input.unitCostMinor),
              metadataVersion: { increment: 1 },
            }),
      },
    });
    await tx.inventoryMovement.create({
      data: {
        organizationId: input.organizationId,
        branchId: input.branchId,
        productId: lot.productId,
        lotId: lot.id,
        type: input.quantity > 0 ? "ADJUSTMENT_IN" : "ADJUSTMENT_OUT",
        quantity: input.quantity,
        actorId,
        referenceType:
          input.supplierId === undefined ? "ADJUSTMENT" : SUPPLIER_ADJUSTMENT,
        supplierId: input.supplierId ?? null,
        ...(sinConexion ? { occurredAt: sinConexion.contexto.occurredAt } : {}),
        ...(input.unitCostMinor === undefined
          ? {}
          : { unitCostMinor: BigInt(input.unitCostMinor) }),
      },
    });
    await this.audit.recordInTransaction(tx, {
      organizationId: input.organizationId,
      branchId: input.branchId,
      actorId,
      entityType: "PRODUCT_LOT",
      entityId: lot.id,
      action: "STOCK_ADJUSTED",
      before: {
        quantity: lot.quantity,
        unitCostMinor: lot.unitCostMinor.toString(),
      },
      after: {
        quantity: updated.quantity,
        delta: input.quantity,
        reason: input.reason.trim(),
        ...(input.supplierId === undefined
          ? {}
          : { supplierId: input.supplierId }),
        ...(input.unitCostMinor === undefined
          ? {}
          : { unitCostMinor: String(input.unitCostMinor) }),
        ...(sinConexion?.marca ?? {}),
      },
    });
    return { id: updated.id, quantity: updated.quantity };
  }

  async supplierReturn(
    actorId: string,
    input: {
      organizationId: string;
      branchId: string;
      supplierId: string | null;
      lotId: string;
      quantity: number;
      reason: string;
      /** Clave de la operación (SISTEMA-216): repetida, no devuelve otra vez. */
      requestId?: string;
    },
  ) {
    await this.assert(actorId, input.organizationId, "INVENTORY_MANAGE");
    const { requestId, ...devolucion } = input;
    const { organizationId, branchId, lotId, ...cuerpo } = devolucion;
    return this.prisma.$transaction((tx) =>
      unaSolaVezConClave<Awaited<ReturnType<InventoryService["devolverEnTx"]>>>(
        tx,
        {
          clave: requestId,
          kind: KIND_INVENTARIO.DEVOLUCION,
          negocio: {
            tipo: "DEVOLUCION",
            cuerpo: { ...cuerpo, lote: { lotId } },
          },
          organizationId,
          branchId,
          actorId,
        },
        async () => {
          const hecha = await this.devolverEnTx(tx, actorId, devolucion);
          return { entityId: hecha?.id ?? null, resultado: hecha };
        },
        async (id) =>
          id ? tx.supplierReturn.findUniqueOrThrow({ where: { id } }) : null,
      ),
    );
  }

  /** La devolución dentro de una transacción (también la hecha sin conexión). */
  private async devolverEnTx(
    tx: Prisma.TransactionClient,
    actorId: string,
    input: {
      organizationId: string;
      branchId: string;
      supplierId: string | null;
      lotId: string;
      quantity: number;
      reason: string;
    },
    sinConexion?: SinConexion,
  ) {
    // Dos devoluciones a la vez no pueden pasarse del límite del proveedor.
    await tx.$queryRaw`SELECT id FROM "ProductLot" WHERE id=${input.lotId}::uuid FOR UPDATE`;
    const [supplier, lot] = await Promise.all([
      input.supplierId
        ? tx.supplier.findFirst({
            where: {
              id: input.supplierId,
              organizationId: input.organizationId,
              active: true,
            },
          })
        : null,
      tx.productLot.findFirst({
        where: {
          id: input.lotId,
          organizationId: input.organizationId,
          branchId: input.branchId,
        },
      }),
    ]);
    if (
      input.supplierId &&
      !supplier &&
      // Sin conexión, uno dado de baja mientras tanto se acepta (SISTEMA-79).
      !(
        sinConexion &&
        (await tx.supplier.findFirst({
          where: { id: input.supplierId, organizationId: input.organizationId },
          select: { id: true },
        }))
      )
    )
      throw new NotFoundException("El proveedor no está disponible.");
    if (!lot)
      throw new ForbiddenException(
        "No hay stock suficiente para devolver al proveedor.",
      );
    const { suppliers, unassigned } = await this.lotStockBySupplier(tx, lot);
    // A quien entregó el lote solo se le devuelve lo suyo. El stock sin
    // proveedor sale sin proveedor o a uno que no figura en el lote.
    const delivered = supplier ? suppliers.has(supplier.id) : false;
    const limit = Math.min(
      lot.quantity,
      delivered ? suppliers.get(supplier!.id)! : unassigned,
    );
    if (sinConexion) {
      // Sin conexión se devuelve hasta lo que hay (decisión del usuario).
      const { registrado, falta } = hastaLoQueHay(input.quantity, limit);
      if (falta)
        sinConexion.contexto.avisos.push({
          kind: "AJUSTE_SUPERA_STOCK",
          detail: await this.detalleDeSalida(tx, lot, {
            tipo: "DEVOLUCION",
            pedido: input.quantity,
            registrado,
          }),
        });
      if (!registrado) return null;
      input = { ...input, quantity: registrado };
    } else {
      if (lot.quantity < input.quantity)
        throw new ForbiddenException(
          "No hay stock suficiente para devolver al proveedor.",
        );
      if (!delivered && !unassigned)
        throw new ForbiddenException(
          supplier
            ? "Este lote no entró por ese proveedor. Elegí uno de los proveedores del lote."
            : "Todas las unidades de este lote tienen proveedor. Elegí uno.",
        );
      if (input.quantity > limit)
        throw new ForbiddenException(
          `${supplier ? "A ese proveedor solo se le pueden devolver" : "Sin proveedor solo se pueden devolver"} ${limit} un. de este lote.`,
        );
    }
    const supplierReturn = await tx.supplierReturn.create({
      data: {
        organizationId: input.organizationId,
        branchId: input.branchId,
        supplierId: input.supplierId,
        lotId: lot.id,
        productId: lot.productId,
        quantity: input.quantity,
        reason: input.reason.trim(),
        actorId,
      },
    });
    await tx.productLot.update({
      where: { id: lot.id },
      data: { quantity: { decrement: input.quantity } },
    });
    await tx.inventoryMovement.create({
      data: {
        organizationId: input.organizationId,
        branchId: input.branchId,
        productId: lot.productId,
        lotId: lot.id,
        type: "SUPPLIER_RETURN",
        quantity: -input.quantity,
        actorId,
        ...(sinConexion ? { occurredAt: sinConexion.contexto.occurredAt } : {}),
        referenceType: "SUPPLIER_RETURN",
        referenceId: supplierReturn.id,
      },
    });
    await this.audit.recordInTransaction(tx, {
      organizationId: input.organizationId,
      branchId: input.branchId,
      actorId,
      entityType: "SUPPLIER_RETURN",
      entityId: supplierReturn.id,
      action: "DISPATCHED",
      after: {
        supplierId: input.supplierId,
        lotId: lot.id,
        quantity: input.quantity,
        reason: input.reason.trim(),
        ...(sinConexion?.marca ?? {}),
      },
    });
    return supplierReturn;
  }

  // --- Inventario sin conexión (SISTEMA-79) ---

  /** Operación de inventario hecha sin conexión, que la PC manda al volver. */
  async inventoryOffline(
    actorId: string,
    organizationId: string,
    branchId: string,
    op: OperacionInventarioSinConexion,
    reenviadaPor?: string,
  ) {
    await this.assert(actorId, organizationId, "INVENTORY_MANAGE");
    await this.branch(organizationId, branchId);
    const contexto = await contextoSinConexion(this.prisma, organizationId, {
      operationId: op.clientOperationId,
      kind: KIND_INVENTARIO[op.tipo],
      occurredAt: op.occurredAt,
      deviceId: op.deviceId,
      negocio: { tipo: op.tipo, cuerpo: op.cuerpo },
      reenviadaPor,
    });
    const sinConexion: SinConexion = {
      contexto,
      marca: {
        origen: "SIN_CONEXION",
        deviceId: op.deviceId,
        occurredAt: contexto.occurredAt.toISOString(),
      },
    };
    try {
      return await this.prisma.$transaction(
        async (tx) => {
          const registrada = await operacionYaRegistrada(
            tx,
            organizationId,
            contexto,
          );
          if (registrada) return registrada;
          const entityId = await this.aplicarSinConexion(
            tx,
            actorId,
            organizationId,
            branchId,
            op,
            sinConexion,
          );
          return guardarOperacionSinConexion(tx, contexto, {
            organizationId,
            branchId,
            actorId,
            entityId,
          });
        },
        { timeout: 30000 },
      );
    } catch (error) {
      // 403/404/409 significan "queda para su dueño" en la bandeja de la PC y
      // frenarían el resto: un rechazo de la operación es definitivo (422).
      if (
        error instanceof NotFoundException ||
        error instanceof ConflictException ||
        error instanceof ForbiddenException
      )
        throw new UnprocessableEntityException(
          `${error.message} No se registró: revisalo y volvé a cargarlo.`,
        );
      throw error;
    }
  }

  /** La de otro usuario de esta PC: queda a nombre de quien la hizo. */
  async inventoryOfflineSigned(
    senderId: string,
    organizationId: string,
    branchId: string,
    firma: {
      actorId: string;
      deviceId: string;
      payload: string;
      signature: string;
    },
    op: OperacionInventarioSinConexion,
  ) {
    if (firma.actorId === senderId)
      return this.inventoryOffline(senderId, organizationId, branchId, op);
    await verificarOperacionDeOtro(this.prisma, {
      ...firma,
      senderId,
      organizationId,
      branchId,
    });
    try {
      await this.assert(firma.actorId, organizationId, "INVENTORY_MANAGE");
    } catch {
      throw new BadRequestException(
        "Quien cargó el movimiento ya no puede manejar el inventario. Revisalo a mano.",
      );
    }
    return this.inventoryOffline(
      firma.actorId,
      organizationId,
      branchId,
      op,
      senderId,
    );
  }

  private async aplicarSinConexion(
    tx: Prisma.TransactionClient,
    actorId: string,
    organizationId: string,
    branchId: string,
    op: OperacionInventarioSinConexion,
    sinConexion: SinConexion,
  ): Promise<string | null> {
    switch (op.tipo) {
      case "INGRESO": {
        const producto = await tx.product.findFirst({
          where: { id: op.cuerpo.productId, organizationId },
          select: { name: true, active: true },
        });
        if (!producto) throw new NotFoundException("El producto ya no existe.");
        if (!producto.active)
          sinConexion.contexto.avisos.push({
            kind: "PRODUCTO_INACTIVO",
            detail: {
              nombre: producto.name,
              motivo:
                "El producto estaba desactivado cuando llegó el ingreso: se registró igual.",
            },
          });
        const lote = await this.recibirConDeudaEnTx(
          tx,
          actorId,
          producto.name,
          {
            ...op.cuerpo,
            organizationId,
            branchId,
            expiresAt: op.cuerpo.expiresAt
              ? new Date(op.cuerpo.expiresAt)
              : undefined,
          },
          sinConexion,
        );
        return lote.id;
      }
      case "AJUSTE": {
        const lote = await this.loteDe(
          tx,
          organizationId,
          branchId,
          op.cuerpo.lote,
        );
        const cuerpo = sinLote(op.cuerpo);
        await this.ajustarEnTx(
          tx,
          actorId,
          { ...cuerpo, lotId: lote.id, organizationId, branchId },
          sinConexion,
        );
        return lote.id;
      }
      case "DEVOLUCION": {
        const lote = await this.loteDe(
          tx,
          organizationId,
          branchId,
          op.cuerpo.lote,
        );
        const cuerpo = sinLote(op.cuerpo);
        const devolucion = await this.devolverEnTx(
          tx,
          actorId,
          { ...cuerpo, lotId: lote.id, organizationId, branchId },
          sinConexion,
        );
        return devolucion?.id ?? null;
      }
      case "APERTURA": {
        // Ya llegó con conexión y la respuesta se perdió (SISTEMA-216): la
        // clave es la misma y no se abren más cajas.
        await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtextextended(${`split:${organizationId}:${op.clientOperationId}`}, 0))`;
        const hecha = await tx.stockSplit.findUnique({
          where: {
            organizationId_requestId: {
              organizationId,
              requestId: op.clientOperationId,
            },
          },
          select: { sourceLotId: true },
        });
        if (hecha) return hecha.sourceLotId;
        // Abrir cajas (SISTEMA-103): hasta las cajas vendibles que haya al
        // llegar; el resto queda como aviso.
        const lote = await this.loteDe(
          tx,
          organizationId,
          branchId,
          op.cuerpo.lote,
        );
        const { registrado, falta } = hastaLoQueHay(
          op.cuerpo.boxes,
          stockAvailability(lote, sinConexion.contexto.occurredAt)
            .sellableQuantity,
        );
        if (falta)
          sinConexion.contexto.avisos.push({
            kind: "AJUSTE_SUPERA_STOCK",
            detail: await this.detalleDeSalida(tx, lote, {
              tipo: "APERTURA",
              pedido: op.cuerpo.boxes,
              registrado,
            }),
          });
        if (!registrado) return lote.id;
        const input = {
          requestId: op.clientOperationId,
          lotId: lote.id,
          boxes: registrado,
          ...(op.cuerpo.targetProductId
            ? { targetProductId: op.cuerpo.targetProductId }
            : {}),
          ...(op.cuerpo.factor ? { factor: op.cuerpo.factor } : {}),
        };
        await abrirCajasEnTx(
          tx,
          { actorId, organizationId, branchId },
          {
            ...input,
            payloadHash: splitPayload(input),
            occurredAt: sinConexion.contexto.occurredAt,
          },
        );
        return lote.id;
      }
      case "EDICION_LOTE":
        return this.editarLoteSinConexion(
          tx,
          actorId,
          organizationId,
          branchId,
          op.cuerpo,
          sinConexion,
        );
    }
  }

  /**
   * Lote de la operación: por su id o, si se creó sin conexión, por producto
   * y número. Queda bloqueado hasta el final de la transacción.
   */
  private async loteDe(
    tx: Prisma.TransactionClient,
    organizationId: string,
    branchId: string,
    ref: LoteDeLaOperacion,
  ) {
    const lote = ref.lotId
      ? await tx.productLot.findFirst({
          where: { id: ref.lotId, organizationId, branchId },
        })
      : ref.productId && ref.number
        ? await tx.productLot.findUnique({
            where: {
              branchId_productId_number: {
                branchId,
                productId: ref.productId,
                number: ref.number.trim(),
              },
            },
          })
        : null;
    if (!lote || lote.organizationId !== organizationId)
      throw new NotFoundException("El lote ya no existe en esta sucursal.");
    await tx.$queryRaw`SELECT id FROM "ProductLot" WHERE id=${lote.id}::uuid FOR UPDATE`;
    return lote;
  }

  /** Lo que se informa de una salida que no alcanzó. */
  private async detalleDeSalida(
    tx: Prisma.TransactionClient,
    lote: { productId: string; number: string },
    salida: {
      tipo: "AJUSTE" | "DEVOLUCION" | "APERTURA";
      pedido: number;
      registrado: number;
    },
  ) {
    const producto = await tx.product.findUnique({
      where: { id: lote.productId },
      select: { name: true },
    });
    return {
      nombre: producto?.name ?? "Producto",
      lote: lote.number,
      ...salida,
      faltan: salida.pedido - salida.registrado,
    };
  }

  /**
   * Ajuste hecho sin conexión: una salida se registra hasta lo que queda en
   * el lote (y de ese proveedor, si se eligió), con aviso. Un proveedor dado
   * de baja mientras tanto se acepta para sumar, con aviso.
   */
  private async ajusteSinConexion<
    T extends {
      quantity: number;
      supplierId?: string | null;
      organizationId: string;
    },
  >(
    tx: Prisma.TransactionClient,
    lot: { id: string; quantity: number; productId: string; number: string },
    input: T,
    sinConexion: SinConexion,
  ): Promise<T> {
    if (input.supplierId) {
      const proveedor = await tx.supplier.findFirst({
        where: { id: input.supplierId, organizationId: input.organizationId },
        select: { name: true, active: true },
      });
      if (!proveedor)
        throw new NotFoundException("El proveedor no está disponible.");
      if (!proveedor.active && input.quantity > 0)
        sinConexion.contexto.avisos.push({
          kind: "PROVEEDOR_INACTIVO",
          detail: {
            proveedor: proveedor.name,
            motivo:
              "El proveedor estaba dado de baja cuando llegó el ajuste: se registró igual.",
          },
        });
    }
    if (input.quantity >= 0) return input;
    let disponible = lot.quantity;
    if (input.supplierId !== undefined) {
      const { suppliers, unassigned } = await this.lotStockBySupplier(tx, lot);
      disponible = Math.min(
        disponible,
        input.supplierId ? (suppliers.get(input.supplierId) ?? 0) : unassigned,
      );
    }
    const { registrado, falta } = hastaLoQueHay(-input.quantity, disponible);
    if (falta)
      sinConexion.contexto.avisos.push({
        kind: "AJUSTE_SUPERA_STOCK",
        detail: await this.detalleDeSalida(tx, lot, {
          tipo: "AJUSTE",
          pedido: -input.quantity,
          registrado,
        }),
      });
    return { ...input, quantity: -registrado };
  }

  /**
   * Corrección de un lote hecha sin conexión: sólo los datos que se cambiaron,
   * y no los que otra PC cambió después (queda ese cambio, con aviso). Un
   * número de lote que ya existe para el producto no se cambia.
   */
  private async editarLoteSinConexion(
    tx: Prisma.TransactionClient,
    actorId: string,
    organizationId: string,
    branchId: string,
    cuerpo: Extract<
      OperacionInventarioSinConexion,
      { tipo: "EDICION_LOTE" }
    >["cuerpo"],
    sinConexion: SinConexion,
  ) {
    const lote = await this.loteDe(tx, organizationId, branchId, cuerpo.lote);
    const producto = await tx.product.findUnique({
      where: { id: lote.productId },
      select: { name: true },
    });
    const nombre = producto?.name ?? "Producto";
    const registros = await tx.auditLog.findMany({
      where: {
        organizationId,
        entityType: "PRODUCT_LOT",
        entityId: lote.id,
        action: "METADATA_UPDATED",
      },
      select: { createdAt: true, before: true, after: true },
    });
    const pisados = camposPisados(
      registros,
      sinConexion.contexto.occurredAt,
      camposDelLote(cuerpo),
    );
    if (pisados.length)
      sinConexion.contexto.avisos.push({
        kind: "DATO_PISADO",
        detail: {
          nombre,
          lote: lote.number,
          campos: pisados,
          motivo:
            "Otra PC corrigió esos datos del lote después: quedaron esos cambios.",
        },
      });
    // Lo que el producto no lleva no se corrige (SISTEMA-183).
    const reglas = await reglasDeLote(tx, organizationId, lote.productId);
    const noLleva = (campo: string) =>
      (campo === "number" && reglas.sinLote && esLoteInterno(lote.number)) ||
      (campo === "expiresAt" &&
        reglas.sinVencimiento &&
        Boolean(cuerpo.expiresAt));
    const pide = (campo: string) =>
      cuerpo[campo as keyof typeof cuerpo] !== undefined &&
      !pisados.includes(campo) &&
      !noLleva(campo);
    let number = pide("number") ? cuerpo.number!.trim() : undefined;
    if (
      number &&
      number !== lote.number &&
      (await tx.productLot.findUnique({
        where: {
          branchId_productId_number: {
            branchId,
            productId: lote.productId,
            number,
          },
        },
        select: { id: true },
      }))
    ) {
      sinConexion.contexto.avisos.push({
        kind: "LOTE_REPETIDO",
        detail: {
          nombre,
          lote: number,
          motivo:
            "Ya había un lote con ese número para este producto: no se cambió.",
        },
      });
      number = undefined;
    }
    const expiresAt = pide("expiresAt")
      ? cuerpo.expiresAt
        ? new Date(`${cuerpo.expiresAt}T00:00:00.000Z`)
        : null
      : undefined;
    const unitCostMinor = pide("unitCostMinor")
      ? BigInt(cuerpo.unitCostMinor!)
      : undefined;
    if (
      number === undefined &&
      expiresAt === undefined &&
      unitCostMinor === undefined
    )
      return lote.id;
    if (
      await tx.transferItem.findFirst({
        where: {
          lotId: lote.id,
          transfer: {
            organizationId,
            status: { in: ["PREPARED", "IN_TRANSIT"] },
          },
        },
      })
    )
      throw new ConflictException(
        "El lote tiene una transferencia pendiente: completala o cancelala y volvé a corregirlo.",
      );
    const after = await tx.productLot.update({
      where: { id: lote.id },
      data: {
        ...(number !== undefined ? { number } : {}),
        ...(expiresAt !== undefined ? { expiresAt } : {}),
        ...(unitCostMinor !== undefined ? { unitCostMinor } : {}),
        metadataVersion: { increment: 1 },
      },
    });
    // Como con conexión: corregir el costo corrige la última recepción.
    if (unitCostMinor !== undefined && unitCostMinor !== lote.unitCostMinor) {
      const receipt = await tx.inventoryMovement.findFirst({
        where: { lotId: lote.id, ...RECEPCION_CON_COSTO },
        orderBy: [{ occurredAt: "desc" }, { id: "desc" }],
        select: { id: true },
      });
      if (receipt)
        await tx.inventoryMovement.update({
          where: { id: receipt.id },
          data: { unitCostMinor },
        });
    }
    await this.audit.recordInTransaction(tx, {
      organizationId,
      branchId,
      actorId,
      entityType: "PRODUCT_LOT",
      entityId: lote.id,
      action: "METADATA_UPDATED",
      before: {
        number: lote.number,
        unitCostMinor: lote.unitCostMinor.toString(),
        expiresAt: lote.expiresAt?.toISOString() ?? null,
        metadataVersion: lote.metadataVersion,
      },
      after: {
        number: after.number,
        unitCostMinor: after.unitCostMinor.toString(),
        expiresAt: after.expiresAt?.toISOString() ?? null,
        metadataVersion: after.metadataVersion,
        reason: cuerpo.reason.trim(),
        ...sinConexion.marca,
      },
    });
    return lote.id;
  }

  /** Lo que tiene hoy cada proveedor activo del lote y lo que queda sin proveedor. */
  private async lotStockBySupplier(
    tx: Prisma.TransactionClient,
    lot: { id: string; quantity: number },
  ) {
    const breakdown = lotSupplierBreakdown(
      lot.quantity,
      (await loadLotHistories(tx, [lot.id])).get(lot.id)!,
    );
    const activeSuppliers = await tx.supplier.findMany({
      where: {
        id: { in: [...breakdown.keys()].filter((id) => id !== null) },
        active: true,
      },
      select: { id: true },
    });
    return lotReturnableStock(
      breakdown,
      new Set(activeSuppliers.map((item) => item.id)),
    );
  }

  /** Restar sale de quien tiene unidades; sumar puede ser de cualquier proveedor activo. */
  private async assertAdjustmentSupplier(
    tx: Prisma.TransactionClient,
    lot: { id: string; quantity: number },
    input: {
      organizationId: string;
      quantity: number;
      supplierId?: string | null;
    },
  ) {
    const { supplierId, quantity } = input;
    if (
      supplierId &&
      !(await tx.supplier.findFirst({
        where: {
          id: supplierId,
          organizationId: input.organizationId,
          active: true,
        },
      }))
    )
      throw new NotFoundException("El proveedor no está disponible.");
    if (quantity > 0) return;
    const { suppliers, unassigned } = await this.lotStockBySupplier(tx, lot);
    if (supplierId === undefined) {
      const origins =
        [...suppliers.values()].filter(Boolean).length + (unassigned ? 1 : 0);
      if (origins > 1)
        throw new BadRequestException(
          "Este lote tiene varios proveedores. Elegí de cuál son las unidades.",
        );
      return;
    }
    const limit = supplierId ? (suppliers.get(supplierId) ?? 0) : unassigned;
    if (-quantity > limit)
      throw new ForbiddenException(
        `${supplierId ? "Ese proveedor tiene" : "Sin proveedor hay"} ${limit} un. en este lote.`,
      );
  }

  private async branch(organizationId: string, branchId: string) {
    const branch = await this.prisma.branch.findFirst({
      where: { id: branchId, organizationId, active: true },
    });
    if (!branch) throw new NotFoundException("La sucursal no está disponible.");
  }

  private async permissionCodes(actorId: string, organizationId: string) {
    const membership = await this.prisma.userOrganization.findUnique({
      where: { userId_organizationId: { userId: actorId, organizationId } },
      include: {
        roles: {
          include: {
            role: {
              include: { permissions: { include: { permission: true } } },
            },
          },
        },
      },
    });
    if (!membership?.active) return new Set<string>();
    return new Set(
      membership.roles.flatMap(({ role }) =>
        role.permissions.map(({ permission }) => permission.code),
      ),
    );
  }

  private async assert(actorId: string, organizationId: string, code: string) {
    if (!(await this.permissionCodes(actorId, organizationId)).has(code))
      throw new ForbiddenException(
        "No tenés permiso para esta operación. Pedíselo al dueño de la empresa.",
      );
  }
}
