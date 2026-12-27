import type { Prisma } from "@prisma/client";

const DATOS = {
  status: true,
  point: true,
  number: true,
  cae: true,
  createdAt: true,
} as const;

/**
 * Facturas hechas en la ARCA de prueba: la última y si alguna se autorizó.
 * Cuentan las de una venta y las sueltas del asistente de alta.
 */
export async function facturasDePrueba(
  db: Pick<Prisma.TransactionClient, "fiscalDocument" | "fiscalTrial">,
  organizationId: string,
) {
  const [deVenta, suelta, ventaAutorizada, sueltaAutorizada] =
    await Promise.all([
      db.fiscalDocument.findFirst({
        where: { organizationId, environment: "HOMOLOGATION" },
        orderBy: { createdAt: "desc" },
        select: DATOS,
      }),
      db.fiscalTrial.findFirst({
        where: { organizationId },
        orderBy: { createdAt: "desc" },
        select: DATOS,
      }),
      db.fiscalDocument.findFirst({
        where: {
          organizationId,
          environment: "HOMOLOGATION",
          status: "AUTHORIZED",
        },
        select: { id: true },
      }),
      db.fiscalTrial.findFirst({
        where: { organizationId, status: "AUTHORIZED" },
        select: { id: true },
      }),
    ]);
  const [ultima] = [deVenta, suelta]
    .flatMap((factura) => factura ?? [])
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  return {
    ultima: ultima ?? null,
    autorizada: Boolean(ventaAutorizada ?? sueltaAutorizada),
  };
}
