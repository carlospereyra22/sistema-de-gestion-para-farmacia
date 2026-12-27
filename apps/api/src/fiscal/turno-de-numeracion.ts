import type { Prisma } from "@prisma/client";

// Numeración (SISTEMA-207). Una serie es un tipo de comprobante en un punto de
// venta de un CUIT, dentro de un ambiente: cada una lleva su propia cuenta.

export type PuntoFiscal = {
  environment: string;
  issuerCuit: string;
  point: number;
};
export type Serie = PuntoFiscal & { voucherType: number };

/** Se envió y no hay respuesta segura: la serie no puede seguir numerando. */
export const SIN_CONFIRMAR = ["PENDING", "UNCERTAIN", "REVIEW"];

/**
 * Turno para numerar en un punto de venta; dura lo que la transacción. El de
 * producción conserva el nombre de siempre: mientras se publica conviven la
 * versión anterior y la nueva, y tienen que esperarse.
 */
export async function tomarTurno(
  tx: Prisma.TransactionClient,
  { environment, issuerCuit, point }: PuntoFiscal,
) {
  const turno = `${environment === "PRODUCTION" ? "fiscal-production" : "fiscal-homologation"}:${issuerCuit}:${point}`;
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${turno},0))`;
}

/**
 * ¿Hay en la serie un comprobante enviado que ARCA todavía no confirmó? En
 * homologación también cuentan las pruebas sueltas de la configuración, que
 * usan los mismos números.
 */
export async function serieTrabada(
  tx: Prisma.TransactionClient,
  serie: Serie,
): Promise<boolean> {
  const { environment, issuerCuit, point, voucherType } = serie;
  if (
    await tx.fiscalDocument.findFirst({
      where: {
        environment,
        issuerCuit,
        point,
        voucherType,
        status: { in: SIN_CONFIRMAR },
      },
      select: { id: true },
    })
  )
    return true;
  if (environment === "PRODUCTION") return false;
  return Boolean(
    await tx.fiscalTrial.findFirst({
      where: {
        sourceSaleId: null,
        creditSaleId: null,
        point,
        voucherType,
        status: { in: SIN_CONFIRMAR },
        issuer: { path: ["cuit"], equals: issuerCuit },
      },
      select: { id: true },
    }),
  );
}
