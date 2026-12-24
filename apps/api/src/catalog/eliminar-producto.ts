import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from "@nestjs/common";
import { Prisma } from "@prisma/client";

import { isOrganizationAdministrator } from "../roles/administrator-role";
import { darDeBajaElStock } from "./branch-product-lifecycle";

/** Lo que hay que saber antes de eliminar un producto (SISTEMA-195). */
export type ResumenEliminacion = {
  /** Unidades físicas en toda la organización, vencidas incluidas. */
  stockTotal: number;
  sucursales: { nombre: string; stock: number }[];
  /** Tiene ventas, compras u otras operaciones, que se conservan. */
  conHistorial: boolean;
  /** Compras y transferencias sin terminar: hay que resolverlas antes. */
  pendientes: number;
};

export async function resumenDeEliminacion(
  tx: Prisma.TransactionClient,
  organizationId: string,
  productId: string,
): Promise<ResumenEliminacion> {
  const producto = await tx.product.findFirst({
    where: { id: productId, organizationId },
    select: { id: true },
  });
  if (!producto)
    throw new NotFoundException("El producto ya no está disponible.");
  const where = { productId, organizationId };
  const [stock, usos, compras, transferencias] = await Promise.all([
    tx.productLot.groupBy({
      by: ["branchId"],
      where: { ...where, quantity: { gt: 0 } },
      _sum: { quantity: true },
    }),
    // Todo lo que nombra al producto y no se puede borrar con él.
    Promise.all([
      tx.purchaseItem.count({ where: { productId } }),
      tx.productLot.count({ where }),
      tx.inventoryMovement.count({ where }),
      tx.saleItem.count({ where: { productId } }),
      tx.supplierReturn.count({ where }),
      tx.transferItem.count({ where: { productId } }),
      tx.catalogOrderItem.count({ where: { productId } }),
      tx.preventaOrderItem.count({ where: { productId } }),
      tx.offerTarget.count({ where }),
      tx.customerFollowUp.count({ where }),
      tx.customerFollowUpDismissal.count({ where }),
      tx.precioParaRevisar.count({ where }),
    ]),
    tx.purchase.count({
      where: {
        organizationId,
        status: { in: ["DRAFT", "ORDERED", "PARTIALLY_RECEIVED"] },
        items: { some: { productId } },
      },
    }),
    tx.transfer.count({
      where: {
        organizationId,
        status: { in: ["DRAFT", "PREPARED", "IN_TRANSIT"] },
        items: { some: { productId } },
      },
    }),
  ]);
  const nombres = await tx.branch.findMany({
    where: { organizationId, id: { in: stock.map((s) => s.branchId) } },
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  });
  const sucursales = nombres.map(({ id, name }) => ({
    nombre: name,
    stock: stock.find((s) => s.branchId === id)?._sum.quantity ?? 0,
  }));
  return {
    stockTotal: sucursales.reduce((total, s) => total + s.stock, 0),
    sucursales,
    conHistorial: usos.some((cantidad) => cantidad > 0),
    pendientes: compras + transferencias,
  };
}

/**
 * Elimina un producto de toda la organización. Sin operaciones se borra; con
 * operaciones se da de baja el stock y desaparece de todas las sucursales,
 * pero la ficha queda guardada para las ventas, compras y deudas que la usan.
 */
export async function eliminarProducto(
  tx: Prisma.TransactionClient,
  actorId: string,
  organizationId: string,
  productId: string,
  /** Unidades que el usuario vio y aceptó dar de baja. */
  stockConfirmado = 0,
) {
  await tx.$queryRaw`SELECT id FROM "Product" WHERE id=${productId}::uuid AND "organizationId"=${organizationId}::uuid FOR UPDATE`;
  const resumen = await resumenDeEliminacion(tx, organizationId, productId);
  const producto = await tx.product.findUniqueOrThrow({
    where: { id: productId },
    select: {
      name: true,
      active: true,
      barcodes: { select: { code: true } },
      branchStates: { select: { branchId: true, status: true } },
    },
  });
  const before = {
    name: producto.name,
    active: producto.active,
    codigos: producto.barcodes.map(({ code }) => code),
    branchStates: producto.branchStates,
  };

  // Reintento de algo ya eliminado: no se registra dos veces.
  if (
    !producto.active &&
    producto.branchStates.length > 0 &&
    producto.branchStates.every(({ status }) => status === "DELETED")
  )
    return { id: productId, deleted: true };

  if (resumen.conHistorial) {
    if (resumen.pendientes)
      throw new ConflictException(
        "Hay compras o transferencias sin terminar con este producto. Terminalas o cancelalas y volvé a eliminarlo.",
      );
    if (stockConfirmado !== resumen.stockTotal)
      throw new ConflictException(
        `El producto tiene ${resumen.stockTotal} unidades en stock. Actualizá la página, revisá la cantidad y confirmá su baja para eliminarlo.`,
      );
    if (resumen.stockTotal)
      await puedeDarDeBaja(tx, actorId, organizationId, productId);
  }

  // Los códigos quedan libres para cargarlos en otro producto.
  await tx.productBarcode.deleteMany({ where: { productId } });
  await tx.catalogFavorite.deleteMany({ where: { productId, organizationId } });
  // Las cajas que se abrían en este producto quedan sin vínculo.
  await tx.product.updateMany({
    where: { organizationId, splitTargetProductId: productId },
    data: { splitTargetProductId: null, splitFactor: null },
  });

  if (!resumen.conHistorial) {
    await tx.productPrice.deleteMany({ where: { productId } });
    await tx.productBranchState.deleteMany({
      where: { productId, organizationId },
    });
    await tx.product.delete({ where: { id: productId } });
  } else {
    // El precio se conserva: las deudas en cuenta corriente pueden usarlo.
    const sucursales = await tx.branch.findMany({
      where: { organizationId },
      select: { id: true },
      orderBy: { id: "asc" },
    });
    for (const { id: branchId } of sucursales) {
      await darDeBajaElStock(tx, actorId, organizationId, branchId, productId);
      await tx.productBranchState.upsert({
        where: { branchId_productId: { branchId, productId } },
        create: { organizationId, branchId, productId, status: "DELETED" },
        update: { status: "DELETED" },
      });
    }
    await tx.purchaseProductAlias.deleteMany({
      where: { productId, organizationId },
    });
    // Que no se le siga escribiendo a un cliente por algo que ya no se vende.
    await tx.customerFollowUp.updateMany({
      where: { productId, organizationId, active: true },
      data: { active: false },
    });
    await tx.product.update({
      where: { id: productId },
      data: { active: false },
    });
  }
  await tx.auditLog.create({
    data: {
      actorId,
      organizationId,
      entityType: "PRODUCT",
      entityId: productId,
      action: resumen.conHistorial
        ? "PRODUCT_DELETED"
        : "UNUSED_PRODUCT_DELETED",
      before,
      after: {
        deleted: true,
        writtenOffQuantity: resumen.stockTotal,
        sucursales: resumen.sucursales,
      },
    },
  });
  return { id: productId, deleted: true };
}

/** Dar de baja mercadería pide lo mismo que hacerlo en una sola sucursal. */
async function puedeDarDeBaja(
  tx: Prisma.TransactionClient,
  actorId: string,
  organizationId: string,
  productId: string,
) {
  const [miembro, sinAcceso] = await Promise.all([
    tx.userOrganization.findUnique({
      where: { userId_organizationId: { userId: actorId, organizationId } },
      include: { roles: { include: { role: true } } },
    }),
    tx.productLot.findFirst({
      where: {
        organizationId,
        productId,
        quantity: { gt: 0 },
        branchId: {
          notIn: (
            await tx.userBranch.findMany({
              where: { userId: actorId, branch: { organizationId } },
              select: { branchId: true },
            })
          ).map(({ branchId }) => branchId),
        },
      },
      select: { id: true },
    }),
  ]);
  if (!miembro?.active || !isOrganizationAdministrator(miembro.roles))
    throw new ForbiddenException(
      "El producto tiene stock: sólo un administrador puede darlo de baja y eliminarlo.",
    );
  if (sinAcceso)
    throw new ForbiddenException(
      "El producto tiene stock en una sucursal a la que no tenés acceso. Pedile a un administrador con acceso que lo elimine.",
    );
}

/**
 * Una sucursal nueva no tiene estados propios: sin esto, los productos ya
 * eliminados aparecerían en sus Archivados.
 */
export async function ocultarEliminadosEnSucursalNueva(
  tx: Prisma.TransactionClient,
  organizationId: string,
  branchId: string,
) {
  await tx.$executeRaw`
    INSERT INTO "ProductBranchState" ("organizationId", "branchId", "productId", status, "updatedAt")
    SELECT p."organizationId", ${branchId}::uuid, p.id, 'DELETED', now()
    FROM "Product" p
    WHERE p."organizationId" = ${organizationId}::uuid AND NOT p.active
      AND EXISTS (SELECT 1 FROM "ProductBranchState" e
        WHERE e."productId" = p.id AND e.status = 'DELETED')
      AND NOT EXISTS (SELECT 1 FROM "ProductBranchState" e
        WHERE e."productId" = p.id AND e.status <> 'DELETED')
    ON CONFLICT DO NOTHING`;
}
