import type { Prisma } from "@prisma/client";

import type { PrismaService } from "../prisma/prisma.service";

type Db = Prisma.TransactionClient | PrismaService;

/**
 * Pedidos del catálogo que ya tienen sus unidades apartadas (SISTEMA-179):
 * pagados online (o con el pago en curso) y todavía sin entregar ni
 * cancelar. El stock real se descuenta al entregarlos; mientras tanto esas
 * unidades no se le ofrecen a otro cliente del catálogo.
 */
export const PEDIDO_CON_RESERVA: Prisma.CatalogOrderWhereInput = {
  status: { in: ["RECEIVED", "CONFIRMED"] },
  stockDeductedAt: null,
  OR: [
    { paymentStatus: { in: ["PAGADO", "REVISAR"] } },
    {
      payments: {
        some: { status: { in: ["CREANDO", "PENDIENTE", "VALIDANDO"] } },
      },
    },
  ],
};

/**
 * Lo que ve el local (SISTEMA-179): un pedido con tarjeta o Mercado Pago le
 * llega recién cuando se paga. Mientras espera el primer pago (o si venció o
 * se canceló sin pagar) no aparece en la lista, en el numerito ni en Pedidos.
 * Los que esperan la confirmación del local (receta, sin stock) sí aparecen:
 * el local los tiene que revisar antes del pago.
 */
export const VISIBLE_PARA_EL_LOCAL: Prisma.CatalogOrderWhereInput = {
  OR: [
    { paymentStatus: null },
    { paymentStatus: { notIn: ["ESPERANDO_PAGO", "VENCIDO"] } },
    // Confirmado por el local y esperando que el cliente pague.
    { decidedAt: { not: null } },
  ],
};

/** Unidades apartadas por producto en esas sucursales (sin contar un pedido). */
export async function unidadesReservadas(
  db: Db,
  datos: {
    organizationId: string;
    branchIds: readonly string[];
    productIds: readonly string[];
    salvoPedido?: string;
  },
): Promise<Map<string, number>> {
  if (!datos.productIds.length) return new Map();
  const grupos = await db.catalogOrderItem.groupBy({
    by: ["productId"],
    where: {
      productId: { in: [...datos.productIds] },
      order: {
        organizationId: datos.organizationId,
        branchId: { in: [...datos.branchIds] },
        ...(datos.salvoPedido ? { id: { not: datos.salvoPedido } } : {}),
        ...PEDIDO_CON_RESERVA,
      },
    },
    _sum: { quantity: true },
  });
  return new Map(grupos.map((g) => [g.productId, g._sum.quantity ?? 0]));
}

/**
 * Lo que falta para cobrar un pedido sin stock suficiente: el primer
 * producto que no alcanza, con lo que queda libre, o null si alcanza.
 */
export function faltanteDeStock(
  items: readonly {
    productId: string;
    productName: string;
    quantity: number;
  }[],
  enStock: ReadonlyMap<string, number>,
  reservadas: ReadonlyMap<string, number>,
): { productName: string; libres: number } | null {
  const pedidas = new Map<string, { productName: string; quantity: number }>();
  for (const item of items) {
    const previo = pedidas.get(item.productId);
    pedidas.set(item.productId, {
      productName: item.productName,
      quantity: (previo?.quantity ?? 0) + item.quantity,
    });
  }
  for (const [productId, { productName, quantity }] of pedidas) {
    const libres = Math.max(
      0,
      (enStock.get(productId) ?? 0) - (reservadas.get(productId) ?? 0),
    );
    if (quantity > libres) return { productName, libres };
  }
  return null;
}
