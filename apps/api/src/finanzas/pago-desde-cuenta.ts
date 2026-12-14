import { BadRequestException, ConflictException } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import {
  conceptoAnulacionPagoProveedor,
  conceptoPagoProveedor,
  formatCashMinor,
} from "../cash/cash-movement-category";
import { efectivoEsperado } from "../cash/efectivo-esperado";
import { lockCashSession } from "../cash/lock-cash-session";

/**
 * Pago a proveedor desde una cuenta de Tesorería (SISTEMA-151). Si la cuenta es
 * una caja, la plata sale de su sesión abierta en la misma transacción del
 * pago: así el esperado del cierre lo descuenta. Tesorería copia después el
 * movimiento de caja (o el pago, si salió de otra cuenta).
 */

type Tx = Prisma.TransactionClient;

export type CuentaDePago = {
  id: string;
  tipo: string;
  nombre: string;
  cashRegisterId: string | null;
};

/** Valida la cuenta elegida para pagar desde la sucursal del pago. */
export async function cuentaParaPagar(
  tx: Tx,
  organizationId: string,
  branchId: string,
  cuentaId: string,
  medio: string,
): Promise<CuentaDePago> {
  const cuenta = await tx.cuentaTesoreria.findFirst({
    where: { id: cuentaId, organizationId, activa: true },
    select: {
      id: true,
      tipo: true,
      nombre: true,
      cashRegisterId: true,
      branchId: true,
    },
  });
  if (!cuenta)
    throw new BadRequestException(
      "La cuenta de la que sale el pago no existe o está desactivada.",
    );
  if (cuenta.tipo === "CAJA") {
    if (medio !== "CASH")
      throw new BadRequestException(
        "De una caja sólo se paga en efectivo. Cambiá el medio o la cuenta.",
      );
    if (cuenta.branchId !== branchId)
      throw new BadRequestException(
        `${cuenta.nombre} es de otra sucursal. Elegí una caja de esta sucursal.`,
      );
  }
  return cuenta;
}

async function sesionAbierta(tx: Tx, cuenta: CuentaDePago) {
  const sesion = await tx.cashSession.findFirst({
    where: { cashRegisterId: cuenta.cashRegisterId!, closedAt: null },
    select: { id: true },
  });
  if (!sesion)
    throw new BadRequestException(
      `${cuenta.nombre} está cerrada. Abrila en Caja para pagar desde ahí, o elegí otra cuenta.`,
    );
  await lockCashSession(tx, sesion.id);
  const abierta = await tx.cashSession.findFirst({
    where: { id: sesion.id, closedAt: null },
  });
  if (!abierta)
    throw new ConflictException(
      `${cuenta.nombre} se cerró recién. Actualizá y volvé a intentarlo.`,
    );
  return abierta;
}

/** Egreso de la caja por un pago a proveedor. */
export async function egresoDeCajaPorPago(
  tx: Tx,
  datos: {
    cuenta: CuentaDePago;
    actorId: string;
    proveedor: string;
    pagoId: string;
    importeMinor: bigint;
  },
) {
  const sesion = await sesionAbierta(tx, datos.cuenta);
  const disponible = await efectivoEsperado(tx, sesion);
  if (datos.importeMinor > disponible)
    throw new BadRequestException(
      `${datos.cuenta.nombre} tiene ${formatCashMinor(disponible)} en efectivo: no alcanza para pagar ${formatCashMinor(datos.importeMinor)}.`,
    );
  await tx.cashMovement.create({
    data: {
      cashSessionId: sesion.id,
      type: "OUT",
      amountMinor: datos.importeMinor,
      reason: conceptoPagoProveedor(datos.proveedor, datos.pagoId),
      actorId: datos.actorId,
    },
  });
}

/** Al anular un pago hecho desde una caja, la plata vuelve a esa caja. */
export async function reingresoACajaPorAnulacion(
  tx: Tx,
  datos: {
    cuentaId: string;
    actorId: string;
    pagoId: string;
    motivo: string;
    importeMinor: bigint;
  },
) {
  const cuenta = await tx.cuentaTesoreria.findUnique({
    where: { id: datos.cuentaId },
    select: { id: true, tipo: true, nombre: true, cashRegisterId: true },
  });
  if (!cuenta || cuenta.tipo !== "CAJA") return;
  const sesion = await sesionAbierta(tx, cuenta);
  await tx.cashMovement.create({
    data: {
      cashSessionId: sesion.id,
      type: "IN",
      amountMinor: datos.importeMinor,
      reason: conceptoAnulacionPagoProveedor(
        datos.pagoId,
        datos.motivo.slice(0, 200),
      ),
      actorId: datos.actorId,
    },
  });
}
