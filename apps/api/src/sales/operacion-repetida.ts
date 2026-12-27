import { createHash } from "node:crypto";
import { ConflictException } from "@nestjs/common";
import type { SaleInput } from "./sales.service";

// La misma venta mandada dos veces (doble clic, corte de internet) devuelve la
// que ya se registró. Si la segunda trae otros productos u otros pagos, no es la
// misma: devolver la primera escondería que lo nuevo no se cobró (SISTEMA-207).

/** Código con el que la API avisa que esa operación ya es otra venta. */
export const VENTA_CON_OTROS_DATOS = "VENTA_CON_OTROS_DATOS";

export const esVentaConOtrosDatos = (causa: unknown) =>
  causa instanceof ConflictException &&
  (causa.getResponse() as { error?: unknown }).error === VENTA_CON_OTROS_DATOS;

/**
 * Huella de qué se vende, a quién y cómo se paga. No cuenta lo que puede cambiar
 * entre un intento y el siguiente sin que cambie la venta: los precios que vio
 * la cajera, la caja y el cobro de Mercado Pago que la respalda.
 */
export function huellaDeVenta(input: SaleInput): string {
  const renglones = input.items.map((item) =>
    JSON.stringify([
      item.productId ?? null,
      item.description?.trim() ?? null,
      item.quantity,
      item.packQuantity ?? null,
      item.unitPriceMinor ?? null,
      item.requestedUnitPriceMinor ?? null,
      item.surchargeUnitMinor ?? 0,
      item.discountMinor ?? 0,
      // Concepto a mano: con otro IVA es otra venta.
      ...(item.vatRate || item.isService
        ? [item.vatRate ?? null, item.isService ?? false]
        : []),
    ]),
  );
  const pagos = input.payments.map(({ method, amountMinor }) =>
    JSON.stringify([method, amountMinor]),
  );
  const { recipient, voucherType, consumerName, consumerDocument } =
    input.fiscalOptions ?? {};
  const { optica } = input;
  return createHash("sha256")
    .update(
      JSON.stringify([
        input.documentType ?? "INTERNAL",
        input.documentType === "INVOICE"
          ? [
              input.fiscalEnvironment ?? "HOMOLOGATION",
              recipient ?? null,
              voucherType ?? null,
              consumerName?.trim() || null,
              consumerDocument || null,
            ]
          : null,
        input.customerId ?? null,
        renglones.sort(),
        pagos.sort(),
        input.pointsToRedeem ?? 0,
        input.prizeCode?.trim() || null,
        // Los trabajos de óptica que cobra: con otros, es otra venta.
        optica ? [optica.parte, [...optica.trabajoIds].sort()] : null,
      ]),
    )
    .digest("hex");
}

/** Corta si la operación ya se registró con otro contenido. */
export function exigirMismaVenta(
  registrada: string | null,
  huella: string | null,
) {
  // Las ventas anteriores a este control y las que no son del mostrador no
  // tienen huella: valen como la misma.
  if (!huella || !registrada || registrada === huella) return;
  throw new ConflictException({
    error: VENTA_CON_OTROS_DATOS,
    message:
      "Esta venta ya quedó registrada con otros productos o pagos. Buscala en el historial antes de volver a cobrar. Si falta algo, vaciá el carrito y hacé una venta nueva.",
  });
}
