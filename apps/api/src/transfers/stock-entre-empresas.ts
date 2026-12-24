import { ConflictException } from "@nestjs/common";
import type { Prisma } from "@prisma/client";

import { anotarCosto } from "../catalog/precios-para-revisar";
import {
  loadLotHistories,
  lotSupplierBreakdown,
} from "../inventory/lot-suppliers";
import { loteParaIngreso } from "../inventory/lote-interno";

const dia = (fecha: Date | null) => fecha?.toISOString().slice(0, 10) ?? null;

/**
 * Suma al stock un lote que llega de otra empresa (SISTEMA-203), como Compras:
 * el mismo lote con otro vencimiento no se pisa y un costo mayor avisa. El
 * proveedor no viaja, porque es de la otra empresa: entra sin proveedor y con lo
 * que le costó a quien lo envía.
 */
export async function entrarDeOtraEmpresa(
  tx: Prisma.TransactionClient,
  ingreso: {
    organizationId: string;
    branchId: string;
    actorId: string;
    transferId: string;
    productId: string;
    nombre: string;
    numero: string;
    vence: Date | null;
    unidades: number;
    costoMinor: bigint;
  },
) {
  const { organizationId, branchId, productId, costoMinor, unidades } = ingreso;
  await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`purchase-lot:${branchId}:${productId}`}, 0))::text`;
  const donde = await loteParaIngreso(tx, {
    organizationId,
    branchId,
    productId,
    number: ingreso.numero,
    vence: ingreso.vence,
    costoMinor,
  });
  const number = donde?.number ?? ingreso.numero;
  const expiresAt = donde ? donde.expiresAt : ingreso.vence;
  const clave = { branchId_productId_number: { branchId, productId, number } };
  await tx.$queryRaw`SELECT id FROM "ProductLot" WHERE "branchId" = ${branchId}::uuid AND "productId" = ${productId}::uuid AND number = ${number} FOR UPDATE`;
  const existente = await tx.productLot.findUnique({ where: clave });
  // Si llega sin fecha, vale la que ya tiene el lote.
  if (existente && expiresAt && dia(existente.expiresAt) !== dia(expiresAt))
    throw new ConflictException(
      `El lote ${number} de «${ingreso.nombre}» ya tiene otro vencimiento en esta sucursal. Corregilo en Inventario antes de recibirlo.`,
    );
  // Se lee antes de tocar el lote: compara con el último costo de acá.
  await anotarCosto(tx, { organizationId, branchId, productId, costoMinor });
  const lote = await tx.productLot.upsert({
    where: clave,
    create: {
      organizationId,
      branchId,
      productId,
      number,
      expiresAt,
      quantity: unidades,
      unitCostMinor: costoMinor,
    },
    update: { quantity: { increment: unidades } },
  });
  await tx.inventoryMovement.create({
    data: {
      organizationId,
      branchId,
      productId,
      lotId: lote.id,
      type: "TRANSFER_IN",
      quantity: unidades,
      unitCostMinor: costoMinor,
      actorId: ingreso.actorId,
      referenceType: "TRANSFER",
      referenceId: ingreso.transferId,
    },
  });
}

/**
 * De qué proveedor son las unidades que salieron de un lote en una
 * transferencia: lo transferido es lo más viejo del lote. Se mira con lo que le
 * queda al lote después de haberlas sacado.
 */
export async function proveedoresDeLoEnviado(
  tx: Prisma.TransactionClient,
  lote: { id: string; quantity: number },
  unidades: number,
): Promise<{ supplierId: string | null; quantity: number }[]> {
  const historia = (await loadLotHistories(tx, [lote.id])).get(lote.id)!;
  const despues = lotSupplierBreakdown(lote.quantity, historia);
  const antes = lotSupplierBreakdown(lote.quantity + unidades, historia);
  return [...antes].flatMap(([supplierId, cantidad]) => {
    const quantity = cantidad - (despues.get(supplierId) ?? 0);
    return quantity > 0 ? [{ supplierId, quantity }] : [];
  });
}

/**
 * Devuelve al mismo lote lo que se había despachado y se cancela. Vuelve lo que
 * de verdad salió: sin conexión pudo salir menos que lo pedido.
 */
export async function devolverAlOrigen(
  tx: Prisma.TransactionClient,
  devolucion: {
    organizationId: string;
    branchId: string;
    actorId: string;
    transferId: string;
  },
) {
  const { organizationId, branchId, actorId, transferId } = devolucion;
  const salidas = await tx.inventoryMovement.groupBy({
    by: ["lotId", "productId"],
    where: {
      organizationId,
      branchId,
      type: "TRANSFER_OUT",
      referenceType: "TRANSFER",
      referenceId: transferId,
    },
    _sum: { quantity: true },
    orderBy: [{ productId: "asc" }, { lotId: "asc" }],
  });
  for (const { lotId, productId, _sum } of salidas) {
    const unidades = -(_sum.quantity ?? 0);
    if (!lotId || unidades <= 0) continue;
    await tx.$queryRaw`SELECT id FROM "ProductLot" WHERE id = ${lotId}::uuid FOR UPDATE`;
    const lote = await tx.productLot.findUniqueOrThrow({
      where: { id: lotId },
    });
    const proveedores = await proveedoresDeLoEnviado(tx, lote, unidades);
    await tx.productLot.update({
      where: { id: lotId },
      data: { quantity: { increment: unidades } },
    });
    for (const { supplierId, quantity } of proveedores)
      await tx.inventoryMovement.create({
        data: {
          organizationId,
          branchId,
          productId,
          lotId,
          type: "TRANSFER_IN",
          quantity,
          supplierId,
          actorId,
          referenceType: "TRANSFER",
          referenceId: transferId,
        },
      });
  }
}
