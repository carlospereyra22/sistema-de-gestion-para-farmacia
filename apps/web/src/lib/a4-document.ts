import {
  comprobanteHtml,
  hojaComprobante,
  type ComprobanteParaImprimir,
  type Plantilla,
} from "@gestion/documentos";
import type { ThermalTicket } from "@gestion/contracts";

import { fuenteDocumentos } from "./fuente-documentos";
import { paymentName, type ThermalFiscalDetails } from "./thermal-ticket";

// Comprobante A4 (SISTEMA-17). Desde SISTEMA-124 se dibuja con el diseño único de
// documentos (@gestion/documentos), el mismo del remito y del catálogo. Toma
// los datos del ticket térmico; no calcula importes.
export type A4Template = {
  accentColor: string;
  footerText: string;
  logo: string | null;
};

/** Código de ARCA del comprobante ("001" factura A, "013" nota de crédito C...). */
function codigoDeArca(fiscal: ThermalFiscalDetails) {
  if (fiscal.voucherType) return String(fiscal.voucherType).padStart(3, "0");
  const base = { A: 1, B: 6, C: 11 }[fiscal.letter];
  return String(
    base + (fiscal.creditNote ? 2 : fiscal.debitNote ? 1 : 0),
  ).padStart(3, "0");
}

/** Los datos del ticket (y su parte fiscal) en el modelo del documento único. */
export function comprobanteDeTicket(
  ticket: ThermalTicket,
  fiscal?: ThermalFiscalDetails,
): ComprobanteParaImprimir {
  const offers = ticket.offers ?? [];
  const otroDescuento =
    BigInt(ticket.discountMinor ?? "0") -
    BigInt(ticket.offerDiscountMinor ?? "0");
  const clase: ComprobanteParaImprimir["clase"] = fiscal
    ? fiscal.creditNote
      ? "NOTA_CREDITO"
      : fiscal.debitNote
        ? "NOTA_DEBITO"
        : "FACTURA"
    : ticket.kind === "account"
      ? "RECIBO"
      : ticket.kind === "credit"
        ? "NOTA_CREDITO"
        : ticket.debitNote
          ? "NOTA_DEBITO"
          : "INTERNO";
  return {
    clase,
    letra: fiscal?.letter ?? "X",
    codigo: fiscal ? codigoDeArca(fiscal) : null,
    numero: fiscal?.number ?? ticket.number,
    fecha: fiscal?.date ?? ticket.date,
    emisor: {
      nombre: ticket.store.name,
      razonSocial: fiscal?.legalName ?? null,
      cuit: fiscal?.cuit ?? null,
      condicionIva: fiscal?.vatCondition ?? null,
      domicilio: fiscal?.address ?? ticket.store.address ?? null,
      contacto: fiscal ? null : (ticket.store.contact ?? null),
      ingresosBrutos: fiscal?.grossIncomeId ?? null,
      inicioActividades: fiscal?.activityStart ?? null,
    },
    cliente: {
      nombre: ticket.customer,
      documento: fiscal?.recipientDocument ?? null,
      condicionIva: fiscal?.recipientVatCondition ?? null,
      domicilio: fiscal?.recipientAddress ?? null,
    },
    operacion: [
      ["Sucursal", ticket.branch],
      ["Atendió", ticket.cashier],
      ["Fecha del servicio", fiscal?.serviceDate],
    ],
    // La A trae sus renglones con los precios sin IVA (SISTEMA-207).
    renglones:
      fiscal?.renglones?.map((r) => ({
        descripcion: r.name,
        detalle: r.alicuota,
        cantidad: r.quantity,
        precioUnitarioMinor: r.unitPriceMinor,
        descuentoMinor: r.discountMinor,
        importeMinor: r.amountMinor,
      })) ??
      ticket.items.map((item) => ({
        descripcion: item.name,
        cantidad: item.quantity ?? null,
        precioUnitarioMinor: item.unitPriceMinor ?? null,
        importeMinor: item.amountMinor,
      })),
    iva: fiscal?.iva ?? null,
    leyendas: fiscal?.leyendas ?? [],
    totales: [
      ...(ticket.subtotalMinor != null
        ? [{ etiqueta: "Subtotal", minor: ticket.subtotalMinor }]
        : []),
      // Ofertas (SISTEMA-103): un renglón por oferta; el resto es "Descuento".
      ...offers.map((o) => ({
        etiqueta: `Oferta ${o.label} · ${o.name}`,
        minor: o.amountMinor,
        resta: true,
      })),
      ...(otroDescuento > 0n
        ? [
            {
              etiqueta: "Descuento",
              minor: otroDescuento.toString(),
              resta: true,
            },
          ]
        : []),
      { etiqueta: "Total", minor: ticket.totalMinor, fuerte: true },
      ...(BigInt(ticket.savingsMinor ?? "0") > 0n
        ? [{ etiqueta: "Usted ahorró", minor: ticket.savingsMinor! }]
        : []),
    ],
    pagos: ticket.payments.map((p) => ({
      medio: paymentName(p.method),
      importeMinor: p.amountMinor,
    })),
    saldoDespuesMinor: ticket.balanceAfterMinor ?? null,
    nota: ticket.note ?? null,
    fiscal: fiscal
      ? {
          cae: fiscal.cae,
          vencimientoCae: fiscal.caeExpires,
          qrUrl: fiscal.qrUrl ?? null,
          prueba: fiscal.demo,
          asociado: fiscal.originalNumber ?? null,
        }
      : null,
    anulado: Boolean(ticket.cancelled),
  };
}

const plantillaDe = (template: A4Template): Plantilla => ({
  accentColor: template.accentColor,
  logo: template.logo,
  footerText: template.footerText,
});

/** El comprobante como documento A4 completo. */
export function a4DocumentHtml(
  ticket: ThermalTicket,
  template: A4Template,
  fiscal?: ThermalFiscalDetails,
): string {
  return comprobanteHtml(comprobanteDeTicket(ticket, fiscal), {
    plantilla: plantillaDe(template),
    fuente: fuenteDocumentos(),
  });
}

/** Sólo la hoja, para sumarla a otro documento (la factura después de su remito). */
export function a4Hoja(
  ticket: ThermalTicket,
  template: A4Template,
  fiscal?: ThermalFiscalDetails,
): string {
  return hojaComprobante(
    comprobanteDeTicket(ticket, fiscal),
    plantillaDe(template),
  );
}
