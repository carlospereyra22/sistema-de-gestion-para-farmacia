import { BadRequestException, ConflictException } from "@nestjs/common";
import type { Prisma } from "@prisma/client";

import { anotarDevolucionOnline } from "../cobros-online/cobro-en-pedido";
import { disponibleParaDevolver } from "./reglas";

type Tx = Prisma.TransactionClient;

type PagoDeVenta = {
  method: string;
  amountMinor: number | bigint;
  mercadoPagoCobroId?: string;
  /** Cobro online del pedido del catálogo (SISTEMA-179): va por su propia puerta. */
  catalogPaymentId?: string;
};

/**
 * Pago con Mercado Pago de una venta, si lo hay. Uno solo por venta y, salvo en
 * el ensayo previo al QR, siempre con su cobro: el medio no se carga a mano.
 */
export function pagoMercadoPago<T extends PagoDeVenta>(
  pagos: readonly T[],
  opciones: { ensayo?: boolean; sinConexion?: boolean } = {},
): T | undefined {
  // El cobro online de un pedido del catálogo no es un QR: lo valida usarPagoOnline.
  const propios = pagos.filter(
    ({ method, catalogPaymentId }) =>
      method === "MERCADO_PAGO" && !catalogPaymentId,
  );
  if (!propios.length) {
    if (pagos.some(({ mercadoPagoCobroId }) => mercadoPagoCobroId))
      throw new BadRequestException(
        "El cobro de Mercado Pago no corresponde a ese medio de pago.",
      );
    return undefined;
  }
  if (opciones.sinConexion)
    throw new BadRequestException(
      "Sin conexión no se puede cobrar con Mercado Pago.",
    );
  if (propios.length > 1)
    throw new BadRequestException(
      "Una venta admite un solo cobro con Mercado Pago.",
    );
  if (!opciones.ensayo && !propios[0]!.mercadoPagoCobroId)
    throw new BadRequestException(
      "Falta el cobro de Mercado Pago. Generá el QR desde la ventana de cobro.",
    );
  return propios[0];
}

/**
 * Enlaza el cobro acreditado con la venta, dentro de su transacción. Es la única
 * puerta por la que una venta queda pagada con Mercado Pago.
 */
export async function usarCobro(
  tx: Tx,
  venta: {
    organizationId: string;
    branchId: string;
    saleId: string;
    clientOperationId?: string;
    pago: PagoDeVenta;
  },
) {
  const id = venta.pago.mercadoPagoCobroId!;
  await tx.$queryRaw`SELECT id FROM "MercadoPagoCobro" WHERE id=${id}::uuid AND "organizationId"=${venta.organizationId}::uuid FOR UPDATE`;
  const cobro = await tx.mercadoPagoCobro.findFirst({
    where: {
      id,
      organizationId: venta.organizationId,
      branchId: venta.branchId,
    },
  });
  if (!cobro || cobro.clientOperationId !== venta.clientOperationId)
    throw new BadRequestException(
      "El cobro de Mercado Pago no corresponde a esta venta.",
    );
  if (cobro.saleId)
    throw new ConflictException(
      "Ese cobro de Mercado Pago ya se usó en otra venta.",
    );
  if (cobro.estado !== "PAGADO")
    throw new ConflictException(
      "Mercado Pago todavía no confirmó el pago de esta venta.",
    );
  if (cobro.amountMinor !== BigInt(venta.pago.amountMinor))
    throw new BadRequestException(
      "El importe cobrado con Mercado Pago no coincide con el de la venta.",
    );
  await tx.mercadoPagoCobro.update({
    where: { id },
    data: { saleId: venta.saleId },
  });
}

/**
 * Anota la devolución en la misma transacción que la anulación o la nota de
 * crédito. La llamada a Mercado Pago va después, con la transacción cerrada.
 */
export async function anotarDevolucion(
  tx: Tx,
  datos: {
    organizationId: string;
    branchId: string;
    actorId: string;
    motivo: string;
    /** Sin importe, devuelve todo lo que quede. */
    amountMinor?: bigint;
    customerReturnId?: string;
  } & ({ saleId: string } | { cobroId: string }),
): Promise<string> {
  const cobro = await tx.mercadoPagoCobro.findFirst({
    where: {
      organizationId: datos.organizationId,
      branchId: datos.branchId,
      ...("saleId" in datos ? { saleId: datos.saleId } : { id: datos.cobroId }),
    },
    select: { id: true },
  });
  if (!cobro) {
    // Venta de un pedido del catálogo pagado online (SISTEMA-179): vuelve por
    // el mismo proveedor y la misma cuenta. La procesa el worker.
    const online =
      "saleId" in datos
        ? await anotarDevolucionOnline(tx, {
            organizationId: datos.organizationId,
            actorId: datos.actorId,
            motivo: datos.motivo,
            amountMinor: datos.amountMinor,
            customerReturnId: datos.customerReturnId,
            saleId: datos.saleId,
          })
        : null;
    if (online) return online;
    throw new BadRequestException(
      "No queda nada por devolver de lo cobrado online en esta venta: elegí otra forma de devolver la plata.",
    );
  }
  await tx.$queryRaw`SELECT id FROM "MercadoPagoCobro" WHERE id=${cobro.id}::uuid FOR UPDATE`;
  const actual = await tx.mercadoPagoCobro.findUniqueOrThrow({
    where: { id: cobro.id },
    include: { devoluciones: true },
  });
  const disponible = disponibleParaDevolver(
    actual.amountMinor,
    actual.devoluciones,
  );
  const amountMinor = datos.amountMinor ?? disponible;
  if (amountMinor <= 0n || amountMinor > disponible)
    throw new BadRequestException(
      disponible > 0n
        ? "Ese importe supera lo que queda por devolver del cobro de Mercado Pago. Elegí otra forma de devolver la plata."
        : "Lo cobrado con Mercado Pago ya se devolvió por completo.",
    );
  const devolucion = await tx.mercadoPagoDevolucion.create({
    data: {
      organizationId: datos.organizationId,
      branchId: datos.branchId,
      cobroId: actual.id,
      saleId: actual.saleId,
      customerReturnId: datos.customerReturnId,
      actorId: datos.actorId,
      amountMinor,
      motivo: datos.motivo.slice(0, 300),
      proximoIntentoAt: new Date(),
    },
  });
  return devolucion.id;
}
