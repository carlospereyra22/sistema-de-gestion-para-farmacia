import type { Prisma } from "@prisma/client";

import type { PuntosService } from "../accounts/puntos.service";
import {
  descuentoDePuntos,
  maximoCanjeable,
  repartirDescuento,
} from "../accounts/puntos-reglas";
import type { PrismaService } from "../prisma/prisma.service";

type Db = Prisma.TransactionClient | PrismaService;

/**
 * Puntos apartados de un pedido que se pueden usar hoy y su descuento
 * (SISTEMA-129): los que todavía se pueden (si el programa se pausó o el saldo
 * bajó, los que alcancen). Lo usan la venta al entregar y, antes, el cobro
 * online (SISTEMA-179), que cobra el total ya descontado: con la misma cuenta
 * los dos llegan al mismo importe.
 */
export async function puntosDelPedido(
  db: Db,
  puntos: PuntosService | undefined,
  pedido: {
    organizationId: string;
    customerId: string;
    pointsReserved: number;
  },
  subtotalMinor: bigint,
): Promise<{ puntos: number; descuentoMinor: bigint }> {
  if (pedido.pointsReserved <= 0 || !puntos)
    return { puntos: 0, descuentoMinor: 0n };
  const reglas = await puntos.reglasDelCanal(
    db,
    pedido.organizationId,
    "CATALOG",
  );
  if (!reglas) return { puntos: 0, descuentoMinor: 0n };
  const saldo = await puntos.saldoDe(
    db,
    pedido.organizationId,
    pedido.customerId,
  );
  const usar = Math.min(
    pedido.pointsReserved,
    maximoCanjeable(
      reglas,
      Math.min(saldo.saldo, saldo.disponible + pedido.pointsReserved),
      subtotalMinor,
    ),
  );
  return usar > 0
    ? { puntos: usar, descuentoMinor: descuentoDePuntos(reglas, usar) }
    : { puntos: 0, descuentoMinor: 0n };
}

/** Lo que se paga de un pedido con puntos apartados. */
export type PagoConPuntos = {
  puntos: number;
  descuentoMinor: string;
  aCobrarMinor: string;
  /** Ya se vendió: los puntos se usaron. */
  usados: boolean;
};

/**
 * Cuánto se paga de cada pedido con puntos apartados (SISTEMA-216), para que lo
 * que ven el local y el cliente (y lo que se transfiere) sea lo que se cobra.
 * Vendido, lo de la venta; vivo, la misma cuenta que va a hacer el cobro; de
 * uno rechazado o cancelado, nada: los puntos quedaron libres.
 */
export async function pagosConPuntos(
  db: Db,
  puntos: PuntosService | undefined,
  pedidos: readonly {
    id: string;
    organizationId: string;
    customerId: string;
    pointsReserved: number;
    status: string;
    totalMinor: bigint;
  }[],
): Promise<Map<string, PagoConPuntos>> {
  const pagos = new Map<string, PagoConPuntos>();
  const conPuntos = pedidos.filter(
    (p) =>
      p.pointsReserved > 0 &&
      p.status !== "REJECTED" &&
      p.status !== "CANCELLED",
  );
  if (!conPuntos.length || !puntos) return pagos;
  const ventas = await db.sale.findMany({
    where: { catalogOrderId: { in: conPuntos.map((p) => p.id) } },
    select: {
      catalogOrderId: true,
      pointsRedeemed: true,
      pointsDiscountMinor: true,
    },
  });
  const ventaDe = new Map(ventas.map((v) => [v.catalogOrderId, v]));
  for (const pedido of conPuntos) {
    const venta = ventaDe.get(pedido.id);
    const { puntos: cantidad, descuentoMinor } = venta
      ? {
          puntos: venta.pointsRedeemed,
          descuentoMinor: venta.pointsDiscountMinor,
        }
      : pedido.status === "DELIVERED"
        ? { puntos: 0, descuentoMinor: 0n }
        : await puntosDelPedido(db, puntos, pedido, pedido.totalMinor);
    if (cantidad > 0)
      pagos.set(pedido.id, {
        puntos: cantidad,
        descuentoMinor: descuentoMinor.toString(),
        aCobrarMinor: (pedido.totalMinor - descuentoMinor).toString(),
        usados: Boolean(venta),
      });
  }
  return pagos;
}

/**
 * Reparte el descuento inmediato de un convenio entre los renglones que
 * participan (SISTEMA-179), para que la venta sume exactamente lo cobrado.
 * Los excluidos van con 0.
 */
export function repartirDescuentoDelConvenio(
  renglones: readonly { netoMinor: bigint; participa: boolean }[],
  descuentoMinor: bigint,
): bigint[] {
  return repartirDescuento(
    renglones.map((r) => (r.participa ? r.netoMinor : 0n)),
    descuentoMinor,
  );
}
