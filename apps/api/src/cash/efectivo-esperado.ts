import { CashMovementType, type Prisma } from "@prisma/client";

/**
 * Efectivo que debería haber en una sesión de caja: fondo inicial, cobros en
 * efectivo de ventas vigentes y movimientos. Lo usan Caja y Tesorería
 * (SISTEMA-151) para no permitir sacar más de lo que hay.
 */
export async function efectivoEsperado(
  tx: Prisma.TransactionClient,
  session: { id: string; openingAmountMinor: bigint },
): Promise<bigint> {
  const cash = await tx.salePayment.aggregate({
    where: {
      cashSessionId: session.id,
      method: "CASH",
      sale: { status: "COMPLETED" },
    },
    _sum: { amountMinor: true },
  });
  const movements = await tx.cashMovement.groupBy({
    by: ["type"],
    where: { cashSessionId: session.id },
    _sum: { amountMinor: true },
  });
  const movementTotal = movements.reduce(
    (sum, movement) =>
      sum +
      (movement.type === CashMovementType.IN ? 1n : -1n) *
        (movement._sum.amountMinor ?? 0n),
    0n,
  );
  return (
    session.openingAmountMinor + (cash._sum.amountMinor ?? 0n) + movementTotal
  );
}
