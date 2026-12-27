import type { Prisma } from "@prisma/client";

// Lo que la web muestra de la factura de una venta. La de prueba y la real van
// por separado (`fiscalTrial` y `fiscalDocuments`): así una prueba nunca se
// muestra como si fuera real (SISTEMA-207).

/** La factura de cada venta de una lista, sin la copia de sus renglones. */
export const facturaEnLista = {
  where: { kind: "INVOICE" },
  select: {
    environment: true,
    status: true,
    point: true,
    number: true,
    voucherType: true,
    deferredReason: true,
    // Motivo de un rechazo de ARCA (SISTEMA-129).
    detail: true,
  },
} satisfies Prisma.Sale$fiscalDocumentsArgs;

export const facturaPorAmbiente = <T extends { environment: string }>(
  facturas: T[],
) => ({
  fiscalTrial: facturas.find((f) => f.environment !== "PRODUCTION") ?? null,
  fiscalDocuments: facturas.filter((f) => f.environment === "PRODUCTION"),
});
