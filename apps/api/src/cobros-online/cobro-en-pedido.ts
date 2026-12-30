import { BadRequestException, ConflictException } from "@nestjs/common";
import type { Prisma } from "@prisma/client";

import { nombreDelProcesador } from "./reglas";

type Tx = Prisma.TransactionClient;

/**
 * Cobro online del pedido del catálogo dentro de las transacciones de otros
 * módulos (SISTEMA-179): la venta al entregar y las devoluciones de una
 * anulación o nota de crédito. Igual que `cobro-en-venta.ts` para el QR.
 */

/** Lo que dejó en una devolución: el disponible, sin contar las rechazadas. */
export function disponibleDelCobro(
  cobradoMinor: bigint,
  devoluciones: readonly { amountMinor: bigint; status: string }[],
): bigint {
  return devoluciones.reduce(
    (resto, { amountMinor, status }) =>
      status === "RECHAZADA" ? resto : resto - amountMinor,
    cobradoMinor,
  );
}

/**
 * Enlaza el cobro online acreditado con la venta del pedido, en la misma
 * transacción. Es la única puerta: mismo pedido, misma farmacia y sucursal,
 * mismo importe, pagado y sin usar. Así entregar dos veces no cobra dos veces.
 */
export async function usarPagoOnline(
  tx: Tx,
  venta: {
    organizationId: string;
    branchId: string;
    saleId: string;
    catalogOrderId?: string;
    pago: { catalogPaymentId?: string; amountMinor: number | bigint };
  },
) {
  const id = venta.pago.catalogPaymentId!;
  await tx.$queryRaw`SELECT id FROM "CatalogPayment" WHERE id=${id}::uuid AND "organizationId"=${venta.organizationId}::uuid FOR UPDATE`;
  const cobro = await tx.catalogPayment.findFirst({
    where: { id, organizationId: venta.organizationId },
  });
  if (
    !cobro ||
    cobro.orderId !== venta.catalogOrderId ||
    cobro.branchId !== venta.branchId
  )
    throw new BadRequestException(
      "El cobro online no corresponde a este pedido.",
    );
  if (cobro.saleId)
    throw new ConflictException("Ese cobro online ya se usó en otra venta.");
  if (cobro.status !== "PAGADO")
    throw new ConflictException(
      "El cobro online de este pedido no está acreditado.",
    );
  if (cobro.amountMinor !== BigInt(venta.pago.amountMinor))
    throw new BadRequestException(
      "El importe cobrado online no coincide con el de la venta.",
    );
  await tx.catalogPayment.update({
    where: { id },
    data: { saleId: venta.saleId },
  });
}

/**
 * Quién cobró online el pedido de esta venta y cuánto se puede devolver por ahí
 * (SISTEMA-225). Null si la venta no salió de un pedido pagado online.
 */
export async function cobroOnlineDeVenta(
  db: Pick<Prisma.TransactionClient, "catalogPayment">,
  organizationId: string,
  saleId: string,
) {
  const cobro = await db.catalogPayment.findFirst({
    where: { organizationId, saleId, status: { in: ["PAGADO", "REVISAR"] } },
    select: {
      provider: true,
      amountMinor: true,
      refunds: { select: { amountMinor: true, status: true } },
    },
  });
  if (!cobro) return null;
  return {
    proveedor: cobro.provider,
    nombre: nombreDelProcesador(cobro.provider) ?? cobro.provider,
    disponibleMinor: disponibleDelCobro(cobro.amountMinor, cobro.refunds),
  };
}

/**
 * Anota una devolución de un cobro online en la transacción que la origina
 * (pedido rechazado o cancelado, anulación, nota de crédito). El pedido al
 * proveedor va después, con la transacción cerrada; si no contesta, el worker
 * la reintenta. Null si no hay nada que devolver por este medio.
 */
export async function anotarDevolucionOnline(
  tx: Tx,
  datos: {
    organizationId: string;
    actorId: string | null;
    motivo: string;
    /** Sin importe, devuelve todo lo que quede. */
    amountMinor?: bigint;
    customerReturnId?: string;
    /** Un pago tardío de un intento ya cerrado también se devuelve. */
    aunqueEsteCerrado?: boolean;
  } & ({ saleId: string } | { paymentId: string }),
): Promise<string | null> {
  const cobro = await tx.catalogPayment.findFirst({
    where: {
      organizationId: datos.organizationId,
      ...("saleId" in datos
        ? { saleId: datos.saleId }
        : { id: datos.paymentId }),
      ...(datos.aunqueEsteCerrado
        ? {}
        : { status: { in: ["PAGADO", "REVISAR"] } }),
    },
    select: { id: true },
  });
  if (!cobro) return null;
  await tx.$queryRaw`SELECT id FROM "CatalogPayment" WHERE id=${cobro.id}::uuid FOR UPDATE`;
  const actual = await tx.catalogPayment.findUniqueOrThrow({
    where: { id: cobro.id },
    include: { refunds: true },
  });
  const disponible = disponibleDelCobro(actual.amountMinor, actual.refunds);
  const amountMinor = datos.amountMinor ?? disponible;
  if (amountMinor <= 0n) {
    if (datos.amountMinor === undefined) return null;
    throw new BadRequestException(
      "El importe a devolver tiene que ser mayor a $0.",
    );
  }
  if (amountMinor > disponible)
    throw new BadRequestException(
      disponible > 0n
        ? "Ese importe supera lo que queda por devolver del cobro online. Elegí otra forma de devolver la plata."
        : "Lo cobrado online ya se devolvió por completo.",
    );
  const devolucion = await tx.catalogPaymentRefund.create({
    data: {
      organizationId: datos.organizationId,
      paymentId: actual.id,
      saleId: actual.saleId,
      customerReturnId: datos.customerReturnId,
      actorId: datos.actorId,
      amountMinor,
      motivo: datos.motivo.slice(0, 300),
      // Con la hora de la API, no la de la base: se procesa enseguida y un
      // desfase de relojes no la deja esperando (como las del QR).
      nextAttemptAt: new Date(),
    },
  });
  return devolucion.id;
}
