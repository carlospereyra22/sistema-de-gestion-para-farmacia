import type { Prisma } from "@prisma/client";

import {
  ordenarPendientes,
  type PendienteDeCuenta,
} from "../mercado-pago/reglas";
import type { PrismaService } from "../prisma/prisma.service";

/**
 * Pedidos de la tienda con plata en el medio de esa cuenta: cobros sin
 * terminar, pagados sin entregar y devoluciones en curso. Mientras haya uno no
 * se puede cambiar ni desconectar: la devolución tiene que salir de la misma
 * cuenta (SISTEMA-182; desde SISTEMA-225, también de Payway y MODO).
 */
export async function pedidosPendientesDe(
  db: Prisma.TransactionClient | PrismaService,
  organizationId: string,
  provider: string,
): Promise<PendienteDeCuenta[]> {
  const pedido = { select: { id: true, number: true } } as const;
  const [pagos, devoluciones] = await Promise.all([
    db.catalogPayment.findMany({
      where: {
        organizationId,
        provider,
        OR: [
          {
            status: { in: ["CREANDO", "PENDIENTE", "VALIDANDO", "REVISAR"] },
          },
          { status: "PAGADO", saleId: null },
        ],
      },
      select: { status: true, expiresAt: true, order: pedido },
      take: 50,
    }),
    db.catalogPaymentRefund.findMany({
      where: { organizationId, status: "PENDIENTE", payment: { provider } },
      select: { payment: { select: { order: pedido } } },
      take: 50,
    }),
  ]);
  return ordenarPendientes([
    ...pagos.map((pago): PendienteDeCuenta => ({
      tipo:
        pago.status === "REVISAR"
          ? "REVISAR"
          : pago.status === "PAGADO"
            ? "PAGADO_SIN_ENTREGAR"
            : "COBRO_EN_CURSO",
      orderId: pago.order.id,
      numero: pago.order.number,
      hasta:
        pago.status === "REVISAR" || pago.status === "PAGADO"
          ? null
          : pago.expiresAt.toISOString(),
    })),
    ...devoluciones.map((devolucion): PendienteDeCuenta => ({
      tipo: "DEVOLUCION",
      orderId: devolucion.payment.order.id,
      numero: devolucion.payment.order.number,
      hasta: null,
    })),
  ]);
}
