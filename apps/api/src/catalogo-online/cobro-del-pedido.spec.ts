import type { PuntosService } from "../accounts/puntos.service";
import type { PrismaService } from "../prisma/prisma.service";
import { pagosConPuntos } from "./cobro-del-pedido";

const pedido = (id: string, status: string, pointsReserved = 1430) => ({
  id,
  organizationId: "o",
  customerId: "c",
  status,
  pointsReserved,
  totalMinor: 667689n,
});

const puntos = (saldo: number) =>
  ({
    reglasDelCanal: jest.fn(async () => ({
      pointsPerValue: 1,
      pointValueMinor: 100n,
      minRedeemPoints: 0,
      maxRedeemPercentBps: 10000,
    })),
    saldoDe: jest.fn(async () => ({ saldo, disponible: 0 })),
  }) as unknown as PuntosService;

const base = (ventas: unknown[] = []) =>
  ({
    sale: { findMany: jest.fn(async () => ventas) },
  }) as unknown as PrismaService;

describe("pagosConPuntos (SISTEMA-216)", () => {
  it("sin vender, descuenta los puntos apartados: es lo que se va a cobrar", async () => {
    const pagos = await pagosConPuntos(base(), puntos(1430), [
      pedido("p", "CONFIRMED"),
    ]);
    expect(pagos.get("p")).toEqual({
      puntos: 1430,
      descuentoMinor: "143000",
      aCobrarMinor: "524689",
      usados: false,
    });
  });

  it("si el saldo bajó, los que alcancen, como al cobrar", async () => {
    const pagos = await pagosConPuntos(base(), puntos(1000), [
      pedido("p", "RECEIVED"),
    ]);
    expect(pagos.get("p")).toMatchObject({
      puntos: 1000,
      aCobrarMinor: "567689",
    });
  });

  it("ya vendido, los de la venta", async () => {
    const pagos = await pagosConPuntos(
      base([
        {
          catalogOrderId: "p",
          pointsRedeemed: 1200,
          pointsDiscountMinor: 120000n,
        },
      ]),
      puntos(0),
      [pedido("p", "DELIVERED")],
    );
    expect(pagos.get("p")).toEqual({
      puntos: 1200,
      descuentoMinor: "120000",
      aCobrarMinor: "547689",
      usados: true,
    });
  });

  it("cancelado, rechazado o sin puntos no cambia el total ni consulta nada", async () => {
    const db = base();
    const pagos = await pagosConPuntos(db, puntos(1430), [
      pedido("a", "CANCELLED"),
      pedido("b", "REJECTED"),
      pedido("c", "RECEIVED", 0),
    ]);
    expect(pagos.size).toBe(0);
    expect(db.sale.findMany).not.toHaveBeenCalled();
  });
});
