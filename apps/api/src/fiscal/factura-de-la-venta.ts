import type { Prisma } from "@prisma/client";
import { nombreCortoDelTipo } from "@gestion/fiscal";

// Lo que la web muestra de la factura de una venta. La de prueba y la real van
// por separado (`fiscalTrial` y `fiscalDocuments`): así una prueba nunca se
// muestra como si fuera real (SISTEMA-207).

/**
 * El comprobante de ARCA de una venta. Es su factura o, si la venta es una nota
 * de débito, la nota. Las notas de crédito van aparte: una venta puede tener
 * varias.
 */
export const COMPROBANTE_DE_LA_VENTA = {
  in: ["INVOICE", "DEBIT_NOTE"],
} satisfies Prisma.StringFilter;

/** Por qué una factura que no está autorizada no admite una nota todavía. */
export const porQueNoAdmiteNota = (estado: string) =>
  ["QUEUED", "REJECTED", "HELD"].includes(estado)
    ? "La factura todavía no llegó a ARCA. Si querés deshacer la venta, anulala."
    : estado === "REVIEW"
      ? "La factura está en revisión. El encargado tiene que resolverla antes de hacer la nota."
      : "La factura está esperando la respuesta de ARCA. Probá de nuevo en unos minutos.";

/** «Fact. B 00003-00000012», o null si ARCA todavía no la autorizó. */
export const numeroDelComprobante = (doc: {
  status: string;
  voucherType: number;
  point: number;
  number: number | null;
}) =>
  doc.status === "AUTHORIZED" && doc.number
    ? `${nombreCortoDelTipo(doc.voucherType)} ${String(doc.point).padStart(5, "0")}-${String(doc.number).padStart(8, "0")}`
    : null;

/** La factura de cada venta de una lista, sin la copia de sus renglones. */
export const facturaEnLista = {
  where: { kind: COMPROBANTE_DE_LA_VENTA },
  select: {
    kind: true,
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
