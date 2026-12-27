import type { ThermalTicket } from "@gestion/contracts";
import {
  CONDICIONES_DEL_RECEPTOR,
  leerDesglose,
  letraDelTipo,
  leyendasDelComprobante,
  renglonImpresoSegunLetra,
} from "@gestion/fiscal";
import type { FiscalTrial } from "./api";
import { thermalTicketHtml, type ThermalFiscalDetails } from "./thermal-ticket";

const date = (value: string | null) =>
  value?.length === 8
    ? `${value.slice(6, 8)}/${value.slice(4, 6)}/${value.slice(0, 4)}`
    : "—";
const condicionDelReceptor = (codigo: number) =>
  Object.entries(CONDICIONES_DEL_RECEPTOR).find(
    ([, valor]) => valor === codigo,
  )?.[0];
export function trialTicket(trial: FiscalTrial) {
  const { ticket, fiscal } = trialTicketData(trial);
  return thermalTicketHtml(ticket, "", fiscal);
}

// Datos del comprobante autorizado: los comparten el ticket térmico y el A4.
export function trialTicketData(trial: FiscalTrial): {
  ticket: ThermalTicket;
  fiscal: ThermalFiscalDetails;
} {
  if (trial.status !== "AUTHORIZED" || !trial.cae || !trial.number)
    throw new Error("Sólo se imprimen comprobantes autorizados por ARCA.");
  const production = trial.environment === "PRODUCTION";
  if (production && (!trial.qrUrl || !trial.saleSnapshot?.items.length))
    throw new Error("Faltan datos del comprobante productivo; no se imprime.");
  const items = trial.saleSnapshot?.items;
  const subtotal =
    items?.reduce(
      (sum, item) => sum + BigInt(item.unitPriceMinor) * BigInt(item.quantity),
      0n,
    ) ?? BigInt(trial.totalMinor);
  const discount =
    items?.reduce((sum, item) => sum + BigInt(item.discountMinor), 0n) ?? 0n;
  const ticket: ThermalTicket = trial.ticket ?? {
    kind: "sale",
    id: trial.id,
    number: trial.id.slice(0, 8).toUpperCase(),
    date: `${trial.date.slice(0, 4)}-${trial.date.slice(4, 6)}-${trial.date.slice(6, 8)}T12:00:00-03:00`,
    store: trial.saleSnapshot?.store ?? { name: trial.issuer.legalName },
    branch: trial.saleSnapshot?.branchName ?? "",
    cashier: trial.saleSnapshot?.cashier,
    customer: trial.saleSnapshot?.recipient.name || "Consumidor final",
    items: items?.map((item) => ({
      name: item.name,
      quantity: item.quantity,
      unitPriceMinor: item.unitPriceMinor,
      amountMinor: (
        BigInt(item.unitPriceMinor) * BigInt(item.quantity)
      ).toString(),
    })) ?? [
      {
        name: "Artículo de prueba",
        quantity: 1,
        unitPriceMinor: String(trial.totalMinor),
        amountMinor: String(trial.totalMinor),
      },
    ],
    subtotalMinor: String(subtotal),
    discountMinor: String(discount),
    totalMinor: String(trial.totalMinor),
    payments: [],
    note: production
      ? trial.kind === "CREDIT_NOTE"
        ? `Nota de crédito · ${trial.reason ?? ""}`
        : undefined
      : trial.kind === "CREDIT_NOTE"
        ? `NOTA DE CRÉDITO DE PRUEBA · ${trial.reason ?? ""}`
        : trial.kind === "DEBIT_NOTE"
          ? "NOTA DE DÉBITO DE PRUEBA · COBRO REGISTRADO"
          : trial.sourceSaleId
            ? "VENTA DE PRUEBA · STOCK Y COBROS REGISTRADOS"
            : "PRUEBA · SIN MOVIMIENTOS DE STOCK NI CAJA",
  };
  const document = trial.saleSnapshot?.recipient.docNumber;
  const letra = letraDelTipo(trial.voucherType);
  const receptor =
    trial.saleSnapshot?.recipient.vatId ??
    CONDICIONES_DEL_RECEPTOR["Consumidor final"];
  const fiscal: ThermalFiscalDetails = {
    // La letra sale del tipo de comprobante (SISTEMA-124): una factura A salía "B".
    letter: letra || "C",
    iva: leerDesglose(trial.vatDetail),
    renglones:
      letra === "A"
        ? items?.map((item) => ({
            name: item.name,
            quantity: item.quantity,
            ...renglonImpresoSegunLetra(trial.voucherType, item),
          }))
        : undefined,
    leyendas: leyendasDelComprobante(trial.voucherType, receptor),
    serviceDate: trial.serviceDate ? date(trial.serviceDate) : undefined,
    voucherType: trial.voucherType,
    number: `${String(trial.point).padStart(5, "0")}-${String(trial.number).padStart(8, "0")}`,
    date: date(trial.date),
    legalName: trial.issuer.legalName,
    cuit: trial.issuer.cuit,
    address: [trial.issuer.address, trial.issuer.city, trial.issuer.province]
      .filter(Boolean)
      .join(" · "),
    vatCondition:
      trial.issuer.vatCondition === "MONOTAX"
        ? "Monotributista"
        : trial.issuer.vatCondition === "EXEMPT"
          ? "IVA exento"
          : "Responsable inscripto",
    grossIncomeId: trial.issuer.grossIncomeId,
    activityStart: date(trial.issuer.activityStart.replaceAll("-", "")),
    recipientDocument: document && document !== "0" ? document : undefined,
    recipientAddress: trial.saleSnapshot?.recipient.address || undefined,
    cae: trial.cae,
    caeExpires: date(trial.caeExpires),
    demo: !production,
    qrUrl: trial.qrUrl ?? undefined,
    creditNote: trial.kind === "CREDIT_NOTE",
    debitNote: trial.kind === "DEBIT_NOTE",
    originalNumber: trial.saleSnapshot?.originalNumber,
    recipientVatCondition: condicionDelReceptor(receptor),
  };
  return { ticket, fiscal };
}
