import { BadRequestException, NotFoundException } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import { anotarCosto } from "../catalog/precios-para-revisar";
import type { ContextoSinConexion } from "../common/offline/registro-sin-conexion";
import { loteParaIngreso } from "./lote-interno";

// El ingreso de mercadería de Inventario. También lo usa el alta de un producto
// con stock inicial (SISTEMA-183), en la misma transacción.

/** Operación hecha sin conexión: su contexto (avisos) y la marca para la auditoría. */
export type SinConexion = {
  contexto: ContextoSinConexion;
  marca: Record<string, string>;
};

/** Lo que se le queda debiendo al proveedor por un ingreso (SISTEMA-211). */
export type DeudaDelIngreso = {
  /** Clave de la PC: un reintento no registra otra vez ni el stock ni la deuda. */
  operationId: string;
  amountMinor: string;
  dueOn: string | null;
  dues?: { amountMinor: string; dueOn: string }[];
};

/** El ingreso dentro de una transacción (también el hecho sin conexión). */
export async function recibirStockEnTx(
  tx: Prisma.TransactionClient,
  actorId: string,
  input: {
    organizationId: string;
    branchId: string;
    productId: string;
    supplierId: string | null;
    lotNumber: string;
    quantity: number;
    unitCostMinor: number;
    expiresAt?: Date;
  },
  sinConexion?: SinConexion,
) {
  if (input.supplierId) {
    const proveedor = await tx.supplier.findFirst({
      where: { id: input.supplierId, organizationId: input.organizationId },
      select: { name: true, active: true },
    });
    if (!proveedor || (!proveedor.active && !sinConexion))
      throw new NotFoundException("El proveedor no está disponible.");
    // Sin conexión se registra igual (SISTEMA-79).
    if (!proveedor.active)
      sinConexion?.contexto.avisos.push({
        kind: "PROVEEDOR_INACTIVO",
        detail: {
          proveedor: proveedor.name,
          motivo:
            "El proveedor estaba dado de baja cuando llegó el ingreso: se registró igual.",
        },
      });
  }
  // Sin lote o sin vencimiento (SISTEMA-183): lo que no lleva, no cuenta.
  const destino = await loteParaIngreso(tx, {
    organizationId: input.organizationId,
    branchId: input.branchId,
    productId: input.productId,
    number: input.lotNumber.trim(),
    vence: input.expiresAt ?? null,
    costoMinor: BigInt(input.unitCostMinor),
  });
  if (destino)
    input = {
      ...input,
      lotNumber: destino.number,
      expiresAt: destino.expiresAt ?? undefined,
    };
  if (!input.lotNumber.trim())
    throw new BadRequestException("Falta el número de lote.");
  // SISTEMA-161: un costo mayor al último no cambia el precio de venta de lo
  // que no sigue al PVP; queda para revisar. Se lee antes de tocar el lote.
  await anotarCosto(tx, {
    organizationId: input.organizationId,
    branchId: input.branchId,
    productId: input.productId,
    costoMinor: BigInt(input.unitCostMinor),
  });
  const existing = await tx.productLot.findUnique({
    where: {
      branchId_productId_number: {
        branchId: input.branchId,
        productId: input.productId,
        number: input.lotNumber.trim(),
      },
    },
  });
  const lot = existing
    ? await tx.productLot.update({
        where: { id: existing.id },
        data: {
          quantity: { increment: input.quantity },
          unitCostMinor: BigInt(input.unitCostMinor),
          expiresAt: input.expiresAt,
          metadataVersion: { increment: 1 },
        },
      })
    : await tx.productLot.create({
        data: {
          organizationId: input.organizationId,
          branchId: input.branchId,
          productId: input.productId,
          number: input.lotNumber.trim(),
          quantity: input.quantity,
          unitCostMinor: BigInt(input.unitCostMinor),
          expiresAt: input.expiresAt,
        },
      });
  await tx.inventoryMovement.create({
    data: {
      organizationId: input.organizationId,
      branchId: input.branchId,
      productId: input.productId,
      lotId: lot.id,
      type: "PURCHASE_RECEIPT",
      quantity: input.quantity,
      unitCostMinor: BigInt(input.unitCostMinor),
      supplierId: input.supplierId,
      actorId,
      ...(sinConexion ? { occurredAt: sinConexion.contexto.occurredAt } : {}),
    },
  });
  await tx.auditLog.create({
    data: {
      organizationId: input.organizationId,
      branchId: input.branchId,
      actorId,
      entityType: "PRODUCT_LOT",
      entityId: lot.id,
      action: "STOCK_RECEIVED",
      after: {
        productId: input.productId,
        supplierId: input.supplierId,
        lotNumber: input.lotNumber.trim(),
        quantity: input.quantity,
        ...(sinConexion?.marca ?? {}),
      },
    },
  });
  return { ...lot, unitCostMinor: lot.unitCostMinor.toString() };
}
