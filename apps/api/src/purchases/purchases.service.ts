import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { createHash, randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { AuditService } from "../audit/audit.service";
import { PrismaService } from "../prisma/prisma.service";
import { SupplierPayablesService } from "../supplier-payables/supplier-payables.service";
import { hidePurchaseCosts } from "./purchase-cost-visibility";
import {
  fechaDelComprobante,
  payableToday,
} from "../supplier-payables/payable-rules";
import { rangoDeHistorial } from "../common/db/rango-historial";
import { offlineOccurredAt } from "../sales/offline-sale";
import { verificarOperacionDeOtro } from "../sales/operacion-firmada";
import { subscriptionAccessAt } from "../platform/subscription-access";
import { subscriptionDenied } from "../platform/subscription-gate";
import type {
  PurchaseInput,
  ReceiptInput,
  ReceiptLineInput,
  DirectPurchaseInput,
  OperacionCompraSinConexion,
} from "./purchase-input";
import { stockAvailability } from "../inventory/stock-availability";
import { loteParaIngreso } from "../inventory/lote-interno";
import { anotarCosto } from "../catalog/precios-para-revisar";
import { abrirCajasEnTx } from "../inventory/stock-split";
import {
  MAXIMO_BORRADORES,
  proveedorDelBorrador,
  venceElBorrador,
} from "./purchase-drafts";

/** Lo que guarda un borrador de compra (SISTEMA-137). */
export type PurchaseDraftContent = {
  mode: "order" | "direct";
  supplierId: string;
  reference: string;
  notes: string;
  orderedAt: string;
  lines: {
    productId: string;
    quantity: string;
    cost: string;
    packFactor?: number;
  }[];
};
const hash = (value: unknown) =>
  createHash("sha256").update(JSON.stringify(value)).digest("hex");
const serializable = <T>(value: T): T =>
  JSON.parse(
    JSON.stringify(value, (_key, item: unknown) =>
      typeof item === "bigint" ? item.toString() : item,
    ),
  ) as T;

/** Se ejecuta dentro de la transacción de la compra (SISTEMA-69). */
type AlTerminarCompra = (
  tx: Prisma.TransactionClient,
  purchaseId: string,
) => Promise<void>;

@Injectable()
export class PurchasesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly payables: SupplierPayablesService = new SupplierPayablesService(
      prisma,
      audit,
    ),
  ) {}
  /**
   * Compras de la sucursal: los pedidos abiertos siempre y las demás del rango
   * pedido, por defecto los últimos 90 días (SISTEMA-74). La fecha es la del
   * pedido, o la de creación si nunca se pidió.
   */
  async list(
    actorId: string,
    organizationId: string,
    branchId: string,
    filtro: { desde?: string; hasta?: string } = {},
  ) {
    const { seesCosts, canRegisterDebt } = await this.viewAccess(
      actorId,
      organizationId,
      branchId,
    );
    const { inicio, fin } = rangoDeHistorial(filtro);
    const enRango = { gte: inicio, ...(fin ? { lte: fin } : {}) };
    const purchases = await this.prisma.purchase.findMany({
      where: {
        organizationId,
        branchId,
        OR: [
          { status: { in: ["DRAFT", "ORDERED", "PARTIALLY_RECEIVED"] } },
          { orderedAt: enRango },
          { orderedAt: null, createdAt: enRango },
        ],
      },
      include: {
        items: true,
        _count: { select: { payableInvoices: { where: { receiptId: null } } } },
      },
      orderBy: { createdAt: "desc" },
    });
    const suppliers = await this.prisma.supplier.findMany({
      where: { organizationId, id: { in: purchases.map((p) => p.supplierId) } },
    });
    // El nombre de cada producto (SISTEMA-177): la pantalla ya no tiene el
    // catálogo entero para buscarlo. Una consulta para todos, sin un
    // parámetro por producto.
    const idsDeProductos = [
      ...new Set(purchases.flatMap((p) => p.items.map((i) => i.productId))),
    ];
    // Con sus códigos (SISTEMA-180): el historial busca una compra por código.
    const productos = idsDeProductos.length
      ? await this.prisma.$queryRaw<
          { id: string; name: string; codigos: string | null }[]
        >`
          SELECT p.id, p.name, string_agg(b.code, ' ' ORDER BY b.code) AS codigos
          FROM "Product" p
          LEFT JOIN "ProductBarcode" b ON b."productId" = p.id
          WHERE p."organizationId" = ${organizationId}::uuid
            AND p.id = ANY(${idsDeProductos}::uuid[])
          GROUP BY p.id, p.name`
      : [];
    const nombres = new Map(productos.map((fila) => [fila.id, fila.name]));
    const codigos = new Map(
      productos.map((fila) => [fila.id, fila.codigos ?? ""]),
    );
    const rows = serializable(
      purchases.map((p) => ({
        ...p,
        items: p.items.map((item) => ({
          ...item,
          productName: nombres.get(item.productId) ?? null,
          productCodes: codigos.get(item.productId) ?? "",
        })),
        canRegisterDebt,
        hasRegisteredDebt: p._count.payableInvoices > 0,
        supplierName:
          suppliers.find((s) => s.id === p.supplierId)?.name ??
          "Proveedor histórico",
      })),
    );
    return seesCosts ? rows : hidePurchaseCosts(rows);
  }
  // Lotes de la sucursal para recibir sobre ellos. Incluye los agotados: su
  // número sigue ocupado y conserva su vencimiento.
  async lots(
    actorId: string,
    organizationId: string,
    branchId: string,
    /** Sólo los de estos productos: los de la compra que se recibe (SISTEMA-177). */
    productIds?: readonly string[],
  ) {
    await this.viewAccess(actorId, organizationId, branchId);
    const lots = await this.prisma.productLot.findMany({
      where: {
        organizationId,
        branchId,
        ...(productIds ? { productId: { in: [...productIds] } } : {}),
      },
      orderBy: [{ expiresAt: "asc" }, { createdAt: "asc" }],
      select: {
        id: true,
        productId: true,
        number: true,
        quantity: true,
        expiresAt: true,
      },
    });
    return lots.map((lot) => ({
      ...lot,
      expiryStatus: stockAvailability(lot).expiryStatus,
    }));
  }

  async detail(
    actorId: string,
    organizationId: string,
    branchId: string,
    id: string,
  ) {
    const { seesCosts, canRegisterDebt } = await this.viewAccess(
      actorId,
      organizationId,
      branchId,
    );
    const purchase = await this.prisma.purchase.findFirst({
      where: { id, organizationId, branchId },
      include: {
        items: true,
        _count: { select: { payableInvoices: { where: { receiptId: null } } } },
        receipts: { include: { items: true }, orderBy: { createdAt: "asc" } },
      },
    });
    if (!purchase) throw new NotFoundException("Compra no disponible.");
    const movements = await this.prisma.inventoryMovement.findMany({
      where: {
        organizationId,
        branchId,
        referenceType: "PURCHASE",
        referenceId: id,
      },
      orderBy: { occurredAt: "asc" },
    });
    const linked = new Set(
      purchase.receipts.flatMap((r) => r.items.map((i) => i.movementId)),
    );
    const legacy = movements.filter((m) => !linked.has(m.id));
    const lots = await this.prisma.productLot.findMany({
      where: {
        id: { in: legacy.flatMap((m) => (m.lotId ? [m.lotId] : [])) },
        organizationId,
        branchId,
      },
    });
    const supplier = await this.prisma.supplier.findFirst({
      where: { id: purchase.supplierId, organizationId },
    });
    // Los nombres van con el detalle, como en el listado: al recibir, la
    // pantalla mostraba «Producto histórico» hasta tenerlos (SISTEMA-194).
    const nombres = new Map(
      (
        await this.prisma.product.findMany({
          where: {
            organizationId,
            id: { in: [...new Set(purchase.items.map((i) => i.productId))] },
          },
          select: { id: true, name: true },
        })
      ).map((producto) => [producto.id, producto.name]),
    );
    const result = serializable({
      ...purchase,
      items: purchase.items.map((item) => ({
        ...item,
        productName: nombres.get(item.productId) ?? null,
      })),
      canRegisterDebt,
      hasRegisteredDebt: purchase._count.payableInvoices > 0,
      supplierName: supplier?.name ?? "Proveedor histórico",
      legacyMovements: legacy.map((m) => ({
        ...m,
        lotNumber:
          lots.find((l) => l.id === m.lotId)?.number ?? "No disponible",
      })),
    });
    return seesCosts ? result : hidePurchaseCosts(result);
  }
  async create(
    actorId: string,
    organizationId: string,
    branchId: string,
    input: PurchaseInput,
    alTerminar?: AlTerminarCompra,
  ) {
    await this.assert(actorId, organizationId, branchId, "PURCHASE_MANAGE");
    return this.prisma.$transaction(
      async (tx) => {
        const p = await this.createInTransaction(
          tx,
          actorId,
          organizationId,
          branchId,
          input,
          hash(input),
        );
        await alTerminar?.(tx, p.id);
        return { id: p.id, status: p.status };
      },
      { timeout: 30000 },
    );
  }
  async direct(
    actorId: string,
    organizationId: string,
    branchId: string,
    input: DirectPurchaseInput,
    alTerminar?: AlTerminarCompra,
  ) {
    await this.assert(actorId, organizationId, branchId, "PURCHASE_MANAGE");
    await this.assert(actorId, organizationId, branchId, "PURCHASE_RECEIVE");
    if (!input.clientOperationId)
      throw new BadRequestException(
        "La compra directa necesita una clave de operación.",
      );
    return this.prisma.$transaction(
      async (tx) => {
        const p = await this.createInTransaction(
          tx,
          actorId,
          organizationId,
          branchId,
          input,
          hash(input),
        );
        const items = await tx.purchaseItem.findMany({
          where: { purchaseId: p.id },
        });
        const receipt = await this.receiveInTransaction(
          tx,
          actorId,
          organizationId,
          branchId,
          p.id,
          {
            operationId: input.clientOperationId,
            debt: input.debt,
            notes: input.notes,
            ...(input.occurredAt ? { occurredAt: input.occurredAt } : {}),
            ...(input.orderedAt
              ? { issuedOn: fechaDelComprobante(input.orderedAt) }
              : {}),
            items: input.receipts.map((line) => ({
              ...line,
              itemId:
                items.find((i) => i.productId === line.productId)?.id ?? "",
            })),
          },
        );
        await alTerminar?.(tx, p.id);
        return { id: p.id, ...receipt };
      },
      { timeout: 30000 },
    );
  }
  private async createInTransaction(
    tx: Prisma.TransactionClient,
    actorId: string,
    organizationId: string,
    branchId: string,
    input: PurchaseInput,
    requestHash: string,
  ) {
    if (input.clientOperationId) {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`purchase:${organizationId}:${branchId}:${input.clientOperationId}`}, 0))::text`;
      const previous = await tx.purchase.findUnique({
        where: {
          organizationId_branchId_clientOperationId: {
            organizationId,
            branchId,
            clientOperationId: input.clientOperationId,
          },
        },
      });
      if (previous) {
        if (previous.requestHash !== requestHash)
          throw new ConflictException(
            "La solicitud ya se usó con otros datos.",
          );
        return previous;
      }
    }
    if (
      !input.items.length ||
      input.items.length > 100 ||
      new Set(input.items.map((i) => i.productId)).size !== input.items.length
    )
      throw new BadRequestException(
        "Cargá entre 1 y 100 productos sin repetir.",
      );
    for (const line of input.items)
      if (
        !Number.isSafeInteger(line.quantity) ||
        line.quantity <= 0 ||
        line.quantity > 1000000 ||
        !Number.isSafeInteger(line.unitCostMinor) ||
        line.unitCostMinor < 0 ||
        !Number.isSafeInteger(line.quantity * line.unitCostMinor)
      )
        throw new BadRequestException(
          "Revisá cantidades y costos de los artículos.",
        );
    if (
      (input.reference?.length ?? 0) > 120 ||
      (input.notes?.length ?? 0) > 1000 ||
      (input.orderedAt && !Number.isFinite(new Date(input.orderedAt).valueOf()))
    )
      throw new BadRequestException("Datos generales inválidos.");
    if (
      !(await tx.supplier.findFirst({
        where: { id: input.supplierId, organizationId, active: true },
      }))
    )
      throw new NotFoundException("Proveedor no disponible.");
    const count = await tx.product.count({
      where: {
        organizationId,
        active: true,
        id: { in: input.items.map((i) => i.productId) },
        branchStates: { none: { branchId, status: { not: "ACTIVE" } } },
      },
    });
    if (count !== input.items.length)
      throw new NotFoundException(
        "Hay productos no disponibles en esta sucursal.",
      );
    const p = await tx.purchase.create({
      data: {
        organizationId,
        branchId,
        supplierId: input.supplierId,
        status: "ORDERED",
        clientOperationId: input.clientOperationId,
        requestHash,
        reference: input.reference?.trim() || null,
        notes: input.notes?.trim() || null,
        orderedAt: input.orderedAt ? new Date(input.orderedAt) : new Date(),
        items: {
          create: input.items.map((i) => ({
            productId: i.productId,
            orderedQuantity: i.quantity,
            unitCostMinor: BigInt(i.unitCostMinor),
            packFactor: i.packFactor,
          })),
        },
      },
    });
    await this.audit.recordInTransaction(tx, {
      organizationId,
      branchId,
      actorId,
      entityType: "PURCHASE",
      entityId: p.id,
      action: "ORDERED",
      after: { ...input, requestHash },
    });
    return p;
  }
  // Clientes anteriores conservan el cuerpo individual. El nuevo cliente siempre envía operationId.
  async receive(
    actorId: string,
    organizationId: string,
    branchId: string,
    purchaseId: string,
    input: ReceiptInput | (ReceiptLineInput & { operationId?: string }),
    alTerminar?: AlTerminarCompra,
  ) {
    await this.assert(actorId, organizationId, branchId, "PURCHASE_RECEIVE");
    const batch: ReceiptInput =
      "items" in input
        ? input
        : { operationId: input.operationId ?? randomUUID(), items: [input] };
    return this.prisma.$transaction(
      async (tx) => {
        const recibido = await this.receiveInTransaction(
          tx,
          actorId,
          organizationId,
          branchId,
          purchaseId,
          batch,
        );
        await alTerminar?.(tx, purchaseId);
        return recibido;
      },
      { timeout: 30000 },
    );
  }
  private async receiveInTransaction(
    tx: Prisma.TransactionClient,
    actorId: string,
    organizationId: string,
    branchId: string,
    purchaseId: string,
    input: ReceiptInput,
  ) {
    if (!input.operationId)
      throw new BadRequestException(
        "La recepción necesita una clave de operación.",
      );
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`receipt:${organizationId}:${branchId}:${input.operationId}`}, 0))::text`;
    await tx.$queryRaw`SELECT id FROM "Purchase" WHERE id=${purchaseId}::uuid AND "organizationId"=${organizationId}::uuid AND "branchId"=${branchId}::uuid FOR UPDATE`;
    const p = await tx.purchase.findFirst({
      where: { id: purchaseId, organizationId, branchId },
      include: { items: true },
    });
    if (!p) throw new NotFoundException("Compra no disponible.");
    const requestHash = hash({ purchaseId, ...input });
    const previous = await tx.purchaseReceipt.findUnique({
      where: {
        organizationId_branchId_operationId: {
          organizationId,
          branchId,
          operationId: input.operationId,
        },
      },
    });
    if (previous) {
      if (
        previous.requestHash !== requestHash ||
        previous.purchaseId !== purchaseId
      )
        throw new ConflictException(
          "Esta recepción ya fue usada con otros datos.",
        );
      return { receiptId: previous.id, status: p.status };
    }
    if (!["ORDERED", "PARTIALLY_RECEIVED"].includes(p.status))
      throw new BadRequestException("Esta compra ya no tiene saldo abierto.");
    if (
      input.debt &&
      (await tx.supplierPayableInvoice.count({
        where: { purchaseId, organizationId, branchId, receiptId: null },
      }))
    )
      throw new ConflictException(
        "Esta compra ya tiene una deuda registrada. Actualizá la recepción para ingresar mercadería sin duplicarla.",
      );
    if (
      !input.items.length ||
      input.items.length > 500 ||
      (input.notes?.length ?? 0) > 1000
    )
      throw new BadRequestException("Revisá las líneas y observaciones.");
    const totals = new Map<string, number>();
    for (const line of input.items) {
      if (
        !p.items.some((i) => i.id === line.itemId) ||
        !Number.isSafeInteger(line.quantity) ||
        line.quantity <= 0 ||
        !line.lotNumber.trim() ||
        line.lotNumber.length > 100 ||
        (line.expiresAt && !Number.isFinite(line.expiresAt.valueOf())) ||
        (line.openBoxes !== undefined &&
          (!Number.isSafeInteger(line.openBoxes) ||
            line.openBoxes < 0 ||
            line.openBoxes > line.quantity))
      )
        throw new BadRequestException(
          "Revisá artículo, cantidad, lote y vencimiento de cada fila.",
        );
      totals.set(line.itemId, (totals.get(line.itemId) ?? 0) + line.quantity);
    }
    for (const i of p.items)
      if (
        (totals.get(i.id) ?? 0) >
        i.orderedQuantity - i.receivedQuantity - i.cancelledQuantity
      )
        throw new ConflictException(
          "La cantidad supera el pendiente actual. Actualizá la compra.",
        );
    const member = await tx.userOrganization.findUnique({
      where: { userId_organizationId: { userId: actorId, organizationId } },
    });
    const receipt = await tx.purchaseReceipt.create({
      data: {
        purchaseId,
        organizationId,
        branchId,
        operationId: input.operationId,
        requestHash,
        actorId,
        actorName: member?.displayName || "Usuario sin nombre configurado",
        notes: input.notes?.trim() || null,
        // Sin conexión, la recepción conserva cuándo pasó (SISTEMA-69).
        ...(input.occurredAt ? { createdAt: input.occurredAt } : {}),
      },
    });
    const productIds = [
      ...new Set(
        p.items.filter((i) => totals.has(i.id)).map((i) => i.productId),
      ),
    ].sort();
    for (const productId of productIds)
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`purchase-lot:${branchId}:${productId}`}, 0))::text`;
    for (const line of [...input.items].sort(
      (a, b) =>
        a.itemId.localeCompare(b.itemId) ||
        a.lotNumber.localeCompare(b.lotNumber),
    )) {
      const item = p.items.find((i) => i.id === line.itemId)!;
      const product = await tx.product.findFirst({
        where: {
          id: item.productId,
          organizationId,
          active: true,
          branchStates: { none: { branchId, status: { not: "ACTIVE" } } },
        },
      });
      if (!product)
        throw new BadRequestException(
          "Producto no disponible para recibir en esta sucursal.",
        );
      // Sin lote o sin vencimiento (SISTEMA-183): lo que no lleva, no cuenta.
      const destino = await loteParaIngreso(tx, {
        organizationId,
        branchId,
        productId: item.productId,
        number: line.lotNumber.trim(),
        vence: line.expiresAt ?? null,
        costoMinor: item.unitCostMinor,
      });
      const number = destino?.number ?? line.lotNumber.trim();
      const expiresAt = destino
        ? (destino.expiresAt ?? undefined)
        : line.expiresAt;
      const existing = await tx.productLot.findUnique({
        where: {
          branchId_productId_number: {
            branchId,
            productId: item.productId,
            number,
          },
        },
      });
      if (existing) {
        await tx.$queryRaw`SELECT id FROM "ProductLot" WHERE id=${existing.id}::uuid FOR UPDATE`;
        const current = await tx.productLot.findUniqueOrThrow({
          where: { id: existing.id },
        });
        if (
          (current.expiresAt?.toISOString().slice(0, 10) ?? null) !==
          (expiresAt?.toISOString().slice(0, 10) ?? null)
        )
          throw new ConflictException(
            `El lote ${number} ya tiene otro vencimiento. Revisalo sin sobrescribirlo.`,
          );
      }
      // SISTEMA-161: un costo mayor al último no cambia el precio de venta
      // de lo que no sigue al PVP; queda para revisar. Antes de tocar el lote.
      await anotarCosto(tx, {
        organizationId,
        branchId,
        productId: item.productId,
        costoMinor: item.unitCostMinor,
      });
      // Solo cuentan los exhibidores completos que llegaron en esta entrega.
      const packCount = item.packFactor
        ? Math.floor(line.quantity / item.packFactor)
        : 0;
      const lot = await tx.productLot.upsert({
        where: {
          branchId_productId_number: {
            branchId,
            productId: item.productId,
            number,
          },
        },
        create: {
          organizationId,
          branchId,
          productId: item.productId,
          number,
          quantity: line.quantity,
          unitCostMinor: item.unitCostMinor,
          expiresAt,
          ...(packCount ? { packFactor: item.packFactor, packCount } : {}),
        },
        update: {
          quantity: { increment: line.quantity },
          ...(packCount
            ? {
                packFactor: item.packFactor,
                packCount: { increment: packCount },
              }
            : {}),
        },
      });
      if (
        (lot.expiresAt?.toISOString().slice(0, 10) ?? null) !==
        (expiresAt?.toISOString().slice(0, 10) ?? null)
      )
        throw new ConflictException(
          "El lote cambió durante la recepción. Revisá su vencimiento.",
        );
      const movement = await tx.inventoryMovement.create({
        data: {
          organizationId,
          branchId,
          productId: item.productId,
          lotId: lot.id,
          type: "PURCHASE_RECEIPT",
          quantity: line.quantity,
          unitCostMinor: item.unitCostMinor,
          supplierId: p.supplierId,
          actorId,
          referenceType: "PURCHASE",
          referenceId: purchaseId,
          ...(input.occurredAt ? { occurredAt: input.occurredAt } : {}),
        },
      });
      await tx.purchaseReceiptItem.create({
        data: {
          receiptId: receipt.id,
          purchaseItemId: item.id,
          productId: item.productId,
          productName: product.name,
          lotId: lot.id,
          lotNumber: number,
          expiresAt,
          quantity: line.quantity,
          unitCostMinor: item.unitCostMinor,
          movementId: movement.id,
        },
      });
      // Abrir cajas al recibir (SISTEMA-103): la compra queda como caja, que es
      // lo que facturó la droguería; el stock pasa al producto chico.
      if (line.openBoxes)
        try {
          await abrirCajasEnTx(
            tx,
            { actorId, organizationId, branchId },
            {
              requestId: randomUUID(),
              payloadHash: hash({ receiptId: receipt.id, lotId: lot.id }),
              lotId: lot.id,
              boxes: line.openBoxes,
              purchaseReceiptId: receipt.id,
              ...(input.occurredAt ? { occurredAt: input.occurredAt } : {}),
            },
          );
        } catch (error) {
          // Hecha sin conexión: la recepción no se pierde por la apertura
          // (ej. el lote del producto chico tiene otro vencimiento). Entra
          // como caja y queda auditado; se abre después desde Inventario.
          // Los rechazos de la apertura ocurren antes de escribir.
          if (
            !input.occurredAt ||
            !(
              error instanceof BadRequestException ||
              error instanceof ConflictException
            )
          )
            throw error;
          await tx.auditLog.create({
            data: {
              actorId,
              organizationId,
              branchId,
              entityType: "PRODUCT_LOT",
              entityId: lot.id,
              action: "STOCK_SPLIT_SKIPPED",
              after: {
                receiptId: receipt.id,
                boxes: line.openBoxes,
                motivo: error.message,
              },
            },
          });
        }
    }
    for (const [id, quantity] of totals)
      await tx.purchaseItem.update({
        where: { id },
        data: { receivedQuantity: { increment: quantity } },
      });
    const items = await tx.purchaseItem.findMany({ where: { purchaseId } });
    const complete = items.every(
      (i) => i.receivedQuantity + i.cancelledQuantity === i.orderedQuantity,
    );
    const status = complete ? "RECEIVED" : "PARTIALLY_RECEIVED";
    await tx.purchase.update({
      where: { id: purchaseId },
      data: {
        status,
        receivedAt: complete ? (input.occurredAt ?? new Date()) : null,
      },
    });
    await this.audit.recordInTransaction(tx, {
      organizationId,
      branchId,
      actorId,
      entityType: "PURCHASE",
      entityId: purchaseId,
      action: "RECEIPT_RECORDED",
      after: {
        receiptId: receipt.id,
        operationId: input.operationId,
        status,
        items: input.items.map((i) => ({
          ...i,
          expiresAt: i.expiresAt?.toISOString() ?? null,
        })),
      },
    });
    if (input.debt) {
      await this.payables.create(
        actorId,
        organizationId,
        branchId,
        {
          operationId: input.operationId,
          supplierId: p.supplierId,
          purchaseId,
          documentType: "OTRO",
          pointOfSale: "",
          documentNumber: "",
          issuedOn: input.issuedOn ?? payableToday(input.occurredAt),
          amountMinor: input.debt.amountMinor,
          // Con plazos distintos por producto, un vencimiento por plazo
          // (SISTEMA-204). Que sumen el total lo valida Cuentas por pagar.
          dues: input.debt.dues?.length
            ? input.debt.dues
            : [
                {
                  dueOn: input.debt.dueOn,
                  amountMinor: input.debt.amountMinor,
                },
              ],
          reference: `Recepción ${receipt.id.slice(0, 8).toUpperCase()}`,
        },
        tx,
        receipt.id,
      );
    }
    return { receiptId: receipt.id, status };
  }
  /**
   * Pedido, compra directa o recepción hecho sin conexión (SISTEMA-69): es la
   * misma solicitud que con conexión (con su clave, así no se duplica) más la
   * hora en que pasó. Un pedido ya recibido o cancelado por otra PC se rechaza.
   */
  async completeOffline(
    actorId: string,
    organizationId: string,
    branchId: string,
    op: OperacionCompraSinConexion,
    alTerminar?: AlTerminarCompra,
  ) {
    const occurredAt = offlineOccurredAt(op.occurredAt, new Date());
    const subscription = await this.prisma.organizationSubscription.findUnique({
      where: { organizationId },
    });
    if (subscription) {
      const { access, stage } = subscriptionAccessAt(subscription, occurredAt);
      if (access !== "FULL")
        throw subscriptionDenied(
          access === "READ_ONLY" ? "READ_ONLY" : "BLOCKED",
          stage,
        );
    }
    if (op.tipo === "PEDIDO")
      return this.create(
        actorId,
        organizationId,
        branchId,
        {
          ...op.cuerpo,
          orderedAt: op.cuerpo.orderedAt ?? occurredAt.toISOString(),
        },
        alTerminar,
      );
    if (op.tipo === "DIRECTA")
      return this.direct(
        actorId,
        organizationId,
        branchId,
        {
          ...op.cuerpo,
          // La fecha de la factura que se cargó; si no, cuándo llegó.
          orderedAt: op.cuerpo.orderedAt ?? occurredAt.toISOString(),
          occurredAt,
        },
        alTerminar,
      );
    // El pedido pudo hacerse sin conexión en la misma PC: ahí se conoce por
    // su clave y cada renglón por su producto (no se repiten en un pedido).
    const pedido = await this.prisma.purchase.findFirst({
      where: {
        organizationId,
        branchId,
        OR: [{ id: op.purchaseId }, { clientOperationId: op.purchaseId }],
      },
      select: { id: true, items: { select: { id: true, productId: true } } },
    });
    if (!pedido) throw new NotFoundException("Compra no encontrada.");
    return this.receive(
      actorId,
      organizationId,
      branchId,
      pedido.id,
      {
        ...op.cuerpo,
        occurredAt,
        items: op.cuerpo.items.map((line) => ({
          ...line,
          itemId: pedido.items.some((i) => i.id === line.itemId)
            ? line.itemId
            : (pedido.items.find((i) => i.productId === line.itemId)?.id ??
              line.itemId),
        })),
      },
      alTerminar,
    );
  }
  /** La de otro usuario de la PC: queda a nombre de quien la hizo. */
  async completeOfflineSigned(
    senderId: string,
    organizationId: string,
    branchId: string,
    firma: {
      actorId: string;
      deviceId: string;
      payload: string;
      signature: string;
    },
    op: OperacionCompraSinConexion,
  ) {
    if (firma.actorId !== senderId)
      await verificarOperacionDeOtro(this.prisma, {
        ...firma,
        senderId,
        organizationId,
        branchId,
      });
    if (firma.actorId === senderId)
      return this.completeOffline(senderId, organizationId, branchId, op);
    // Quién la mandó queda en la misma transacción que la compra: si algo
    // falla, se deshace todo junto. Una vez por operación, aunque se reenvíe.
    const clave = String(
      op.tipo === "RECEPCION"
        ? op.cuerpo.operationId
        : op.cuerpo.clientOperationId,
    );
    const resultado = await this.completeOffline(
      firma.actorId,
      organizationId,
      branchId,
      op,
      async (tx, purchaseId) => {
        if (
          await tx.auditLog.findFirst({
            where: {
              organizationId,
              entityType: "PURCHASE",
              entityId: purchaseId,
              action: "SINCRONIZADA_POR_OTRO",
              after: { path: ["clave"], equals: clave },
            },
            select: { id: true },
          })
        )
          return;
        await this.audit.recordInTransaction(tx, {
          organizationId,
          branchId,
          actorId: senderId,
          entityType: "PURCHASE",
          entityId: purchaseId,
          action: "SINCRONIZADA_POR_OTRO",
          after: {
            clave,
            hizoId: firma.actorId,
            deviceId: firma.deviceId,
            tipo: op.tipo,
          },
        });
      },
    );
    return resultado;
  }
  async closeBalance(
    actorId: string,
    organizationId: string,
    branchId: string,
    purchaseId: string,
    reason: string,
    expected: { itemId: string; pending: number }[],
  ) {
    await this.assert(actorId, organizationId, branchId, "PURCHASE_MANAGE");
    if (reason.trim().length < 3 || reason.length > 300)
      throw new BadRequestException("Indicá un motivo de 3 a 300 caracteres.");
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Purchase" WHERE id=${purchaseId}::uuid AND "organizationId"=${organizationId}::uuid AND "branchId"=${branchId}::uuid FOR UPDATE`;
      const p = await tx.purchase.findFirst({
        where: { id: purchaseId, organizationId, branchId },
        include: { items: true },
      });
      if (!p) throw new NotFoundException("Compra no disponible.");
      if (p.closedAt) return { id: p.id, status: p.status };
      if (
        !["ORDERED", "PARTIALLY_RECEIVED"].includes(p.status) ||
        expected.length !== p.items.length ||
        p.items.some(
          (i) =>
            expected.find((e) => e.itemId === i.id)?.pending !==
            i.orderedQuantity - i.receivedQuantity - i.cancelledQuantity,
        )
      )
        throw new ConflictException(
          "El pendiente cambió. Actualizá antes de cerrar el saldo.",
        );
      for (const i of p.items)
        await tx.purchaseItem.update({
          where: { id: i.id },
          data: { cancelledQuantity: i.orderedQuantity - i.receivedQuantity },
        });
      await tx.purchase.update({
        where: { id: purchaseId },
        data: {
          status: "CANCELLED",
          closedAt: new Date(),
          closedReason: reason.trim(),
        },
      });
      await this.audit.recordInTransaction(tx, {
        organizationId,
        branchId,
        actorId,
        entityType: "PURCHASE",
        entityId: purchaseId,
        action: "BALANCE_CLOSED",
        after: { reason: reason.trim(), pending: expected },
      });
      return { id: p.id, status: "CANCELLED" };
    });
  }
  // Quien solo recibe ve las compras para controlar lo que llega, pero no sus costos.
  /**
   * Borradores de compra del usuario en la sucursal (SISTEMA-137), del más reciente
   * al más viejo. Antes de listar se borran los vencidos de la sucursal y los
   * del usuario que ya se guardaron como compra (misma clave de operación).
   */
  async drafts(actorId: string, organizationId: string, branchId: string) {
    await this.assert(actorId, organizationId, branchId, "PURCHASE_MANAGE");
    const ahora = new Date();
    await this.prisma.purchaseDraft.deleteMany({
      where: { organizationId, branchId, expiresAt: { lte: ahora } },
    });
    const propios = await this.prisma.purchaseDraft.findMany({
      where: { organizationId, branchId, userId: actorId },
      orderBy: { updatedAt: "desc" },
    });
    const guardadas = new Set(
      (
        await this.prisma.purchase.findMany({
          where: {
            organizationId,
            branchId,
            clientOperationId: { in: propios.map((d) => d.operationId) },
          },
          select: { clientOperationId: true },
        })
      ).map((p) => p.clientOperationId),
    );
    if (guardadas.size)
      await this.prisma.purchaseDraft.deleteMany({
        where: {
          organizationId,
          branchId,
          userId: actorId,
          operationId: { in: [...guardadas].filter((id) => id !== null) },
        },
      });
    const vigentes = propios.filter((d) => !guardadas.has(d.operationId));
    const proveedores = await this.prisma.supplier.findMany({
      where: {
        organizationId,
        id: {
          in: vigentes.flatMap((d) => (d.supplierId ? [d.supplierId] : [])),
        },
      },
      select: { id: true, name: true },
    });
    return vigentes.map((d) => ({
      id: d.id,
      operationId: d.operationId,
      supplierId: d.supplierId,
      supplierName:
        proveedores.find((s) => s.id === d.supplierId)?.name ?? null,
      content: d.content,
      createdAt: d.createdAt.toISOString(),
      updatedAt: d.updatedAt.toISOString(),
      expiresAt: d.expiresAt.toISOString(),
    }));
  }
  /**
   * Guarda (o actualiza) un borrador de compra (SISTEMA-137). El id lo pone la PC:
   * guardar dos veces el mismo borrador no lo duplica. Cada guardado vuelve a
   * contar los 7 días.
   */
  async saveDraft(
    actorId: string,
    organizationId: string,
    branchId: string,
    id: string,
    input: { operationId: string; content: PurchaseDraftContent },
  ) {
    await this.assert(actorId, organizationId, branchId, "PURCHASE_MANAGE");
    const ahora = new Date();
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`purchase-draft:${organizationId}:${branchId}:${actorId}`}, 0))::text`;
      const previo = await tx.purchaseDraft.findUnique({ where: { id } });
      if (
        previo &&
        (previo.organizationId !== organizationId ||
          previo.branchId !== branchId ||
          previo.userId !== actorId ||
          previo.operationId !== input.operationId)
      )
        throw new NotFoundException("Borrador no disponible.");
      if (
        await tx.purchase.findFirst({
          where: {
            organizationId,
            branchId,
            clientOperationId: input.operationId,
          },
          select: { id: true },
        })
      )
        throw new ConflictException(
          "Esa compra ya se guardó: no queda como borrador.",
        );
      if (
        !previo &&
        (await tx.purchaseDraft.count({
          where: {
            organizationId,
            branchId,
            userId: actorId,
            expiresAt: { gt: ahora },
          },
        })) >= MAXIMO_BORRADORES
      )
        throw new BadRequestException(
          `Tenés ${MAXIMO_BORRADORES} borradores de compra guardados. Terminá o descartá alguno para guardar otro.`,
        );
      const datos = {
        supplierId: proveedorDelBorrador(input.content.supplierId),
        content: input.content as unknown as Prisma.InputJsonValue,
        expiresAt: venceElBorrador(ahora),
      };
      const guardado = await tx.purchaseDraft.upsert({
        where: { id },
        create: {
          id,
          organizationId,
          branchId,
          userId: actorId,
          operationId: input.operationId,
          ...datos,
        },
        update: datos,
      });
      return {
        id: guardado.id,
        updatedAt: guardado.updatedAt.toISOString(),
        expiresAt: guardado.expiresAt.toISOString(),
      };
    });
  }
  /** Descarta un borrador del usuario (SISTEMA-137). Si ya no estaba, no falla. */
  async deleteDraft(
    actorId: string,
    organizationId: string,
    branchId: string,
    id: string,
  ) {
    await this.assert(actorId, organizationId, branchId, "PURCHASE_MANAGE");
    const { count } = await this.prisma.purchaseDraft.deleteMany({
      where: { id, organizationId, branchId, userId: actorId },
    });
    return { deleted: count > 0 };
  }
  /** Para quien arma compras (PURCHASE_MANAGE): reconocer facturas, SISTEMA-137. */
  async puedeComprar(
    actorId: string,
    organizationId: string,
    branchId: string,
  ) {
    await this.assert(actorId, organizationId, branchId, "PURCHASE_MANAGE");
  }
  private async viewAccess(
    actorId: string,
    organizationId: string,
    branchId: string,
  ) {
    const codes = await this.permissionCodes(actorId, organizationId, branchId);
    if (!codes.has("PURCHASE_READ") && !codes.has("PURCHASE_RECEIVE"))
      throw new ForbiddenException("No tenés permiso para esta operación.");
    return {
      seesCosts: codes.has("PURCHASE_READ"),
      canRegisterDebt: codes.has("PAYABLE_MANAGE"),
    };
  }
  private async assert(
    actorId: string,
    organizationId: string,
    branchId: string,
    code: string,
  ) {
    const codes = await this.permissionCodes(actorId, organizationId, branchId);
    if (!codes.has(code))
      throw new ForbiddenException("No tenés permiso para esta operación.");
  }
  private async permissionCodes(
    actorId: string,
    organizationId: string,
    branchId: string,
  ) {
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
    if (!membership?.active)
      throw new ForbiddenException("No tenés permiso para esta operación.");
    if (
      !(await this.prisma.userBranch.findFirst({
        where: {
          userId: actorId,
          branchId,
          branch: { organizationId, active: true },
        },
      }))
    )
      throw new ForbiddenException("No tenés acceso a esta sucursal.");
    return new Set(
      membership.roles.flatMap(({ role }) =>
        role.permissions.map(({ permission }) => permission.code),
      ),
    );
  }
}
