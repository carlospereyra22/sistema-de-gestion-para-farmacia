import type { ThermalTicket } from "@gestion/contracts";
import {
  TITULO_TRANSPARENCIA,
  filasDeIva,
  filasDeTransparencia,
  type DesgloseIva,
} from "@gestion/fiscal";
import { fiscalQrSvg } from "./fiscal-qr-image";
import type { AccountReceipt } from "./api";
import { logoPreview } from "./ticket-logo";
import { usesV24StoreName, v24Logo, v24StoreName } from "./v24/header";

export function accountTicket(receipt: AccountReceipt): ThermalTicket {
  return {
    kind: "account",
    id: receipt.id,
    number: receipt.id.slice(0, 8).toUpperCase(),
    date: receipt.createdAt,
    store: receipt.store ?? { name: "" },
    branch: receipt.branchName,
    cashier: receipt.cashier,
    customer: receipt.customerName,
    items: receipt.items.map((item) => ({
      name: item.name,
      amountMinor: item.amountMinor,
    })),
    totalMinor: receipt.amountMinor,
    payments: receipt.payments?.length
      ? receipt.payments
      : [
          {
            method: receipt.method ?? "Sin especificar",
            amountMinor: receipt.amountMinor,
          },
        ],
    balanceAfterMinor: receipt.balanceAfterMinor,
    note: receipt.note,
    // Puntos que sumó el cobro (SISTEMA-129).
    ...(receipt.points ? { points: receipt.points } : {}),
  };
}

/** Renglón de puntos del pie del ticket (SISTEMA-129); "" si no hubo. */
export function lineaPuntos(points: ThermalTicket["points"]): string {
  if (!points || (!points.earned && !points.redeemed)) return "";
  const partes: string[] = [];
  if (points.earned)
    partes.push(
      `SUMASTE ${points.earned.toLocaleString("es-AR")} ${points.earned === 1 ? "PUNTO" : "PUNTOS"}`,
    );
  if (points.balance != null)
    partes.push(`SALDO ${points.balance.toLocaleString("es-AR")}`);
  return partes.join(" · ");
}
export const paymentName = (method: string) =>
  ({
    CASH: "Efectivo",
    CARD: "Tarjeta",
    TRANSFER: "Transferencia",
    ACCOUNT: "Cuenta corriente",
    OTHER: "Otro",
    MERCADO_PAGO: "Mercado Pago",
  })[method] ?? method;
export function ticketMoney(value: string): string {
  const amount = BigInt(value);
  const absolute = amount < 0n ? -amount : amount;
  return `${amount < 0n ? "- " : ""}$ ${(absolute / 100n).toLocaleString("es-AR")},${String(absolute % 100n).padStart(2, "0")}`;
}
const escape = (value: string) =>
  value.replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ]!,
  );
const money = (value: string) =>
  escape(ticketMoney(value)).replace(
    "$",
    '<span style="font-weight:400">$</span>',
  );
// Code 39 narrow/wide patterns; same real reference used by the RAW renderer.
const patterns = [
  "nnnwwnwnn",
  "wnnwnnnnw",
  "nnwwnnnnw",
  "wnwwnnnnn",
  "nnnwwnnnw",
  "wnnwwnnnn",
  "nnwwwnnnn",
  "nnnwnnwnw",
  "wnnwnnwnn",
  "nnwwnnwnn",
  "wnnnnwnnw",
  "nnwnnwnnw",
  "wnwnnwnnn",
  "nnnnwwnnw",
  "wnnnwwnnn",
  "nnwnwwnnn",
  "nnnnnwwnw",
  "wnnnnwwnn",
  "nnwnnwwnn",
  "nnnnwwwnn",
  "wnnnnnnww",
  "nnwnnnnww",
  "wnwnnnnwn",
  "nnnnwnnww",
  "wnnnwnnwn",
  "nnwnwnnwn",
  "nnnnnnwww",
  "wnnnnnwwn",
  "nnwnnnwwn",
  "nnnnwnwwn",
  "wwnnnnnnw",
  "nwwnnnnnw",
  "wwwnnnnnn",
  "nwnnwnnnw",
  "wwnnwnnnn",
  "nwwnwnnnn",
  "nwnnnnwnw",
  "wwnnnnwnn",
  "nwwnnnwnn",
  "nwnwnwnnn",
  "nwnwnnnwn",
  "nwnnnwnwn",
  "nnnwnwnwn",
  "nwnnwnwnn",
];
function barcode(value: string): string {
  let x = 10;
  const bars: string[] = [];
  for (const c of `*${value}*`) {
    const pattern =
      patterns["0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ-. $/+%*".indexOf(c)];
    if (!pattern) return "";
    [...pattern].forEach((width, index) => {
      const w = width === "w" ? 3 : 1;
      if (index % 2 === 0)
        bars.push(`<rect x="${x}" width="${w}" height="40"/>`);
      x += w;
    });
    x++;
  }
  return `<svg role="img" aria-label="Código ${escape(value)}" viewBox="0 0 ${x + 10} 40" preserveAspectRatio="none" style="width:${(x + 10) * 0.25}mm;height:7.5mm;max-width:100%;margin-top:3.75mm">${bars.join("")}</svg>`;
}
export interface ThermalFiscalDetails {
  qrUrl?: string;
  creditNote?: boolean;
  debitNote?: boolean;
  originalNumber?: string;
  recipientVatCondition?: string;
  letter: "A" | "B" | "C";
  /** Tipo de comprobante de ARCA (1 = factura A, 3 = nota de crédito A...). */
  voucherType?: number;
  number: string;
  date: string;
  legalName: string;
  cuit: string;
  address: string;
  vatCondition: string;
  grossIncomeId: string;
  activityStart: string;
  recipientDocument?: string;
  recipientAddress?: string;
  cae: string;
  caeExpires: string;
  demo: boolean;
  /** Con servicios, el día en que se prestaron. */
  serviceDate?: string;
  /** IVA de una A o una B. */
  iva?: DesgloseIva | null;
  /** Renglones de una A: precios sin IVA y con su alícuota. */
  renglones?: {
    name: string;
    alicuota: string | null;
    quantity: number;
    unitPriceMinor: string;
    discountMinor: string;
    amountMinor: string;
  }[];
  leyendas?: string[];
}
/** 30-71234567-8 */
const conGuiones = (cuit: string) =>
  cuit.replace(/^(\d{2})(\d{8})(\d)$/, "$1-$2-$3");
export function thermalTicketHtml(
  ticket: ThermalTicket,
  _origin: string,
  fiscal?: ThermalFiscalDetails,
): string {
  // Retained for callers of the previous template; all assets are now embedded.
  void _origin;
  const row = (label: string, value: string) =>
    `<div class="row"><span>${escape(label)}</span><span>${escape(value)}</span></div>`;
  const monetary = (label: string, value: string) =>
    `<div class="row amount"><span>${escape(label)}</span><span>${money(value)}</span></div>`;
  // Con importe, el número nunca se parte: el texto es el que baja de línea
  // (SISTEMA-104). Ofertas y descuento restan: van con «- » como en la impresora térmica.
  const deduction = (label: string, value: string) =>
    `<div class="row amount"><span>${escape(label)}</span><span>- ${money(value)}</span></div>`;
  if (
    fiscal &&
    (!/^\d{14}$/.test(fiscal.cae) || (!fiscal.demo && !fiscal.qrUrl))
  )
    throw new Error(
      "El comprobante fiscal requiere autorización y QR para imprimir.",
    );
  const fiscalTitle = fiscal?.creditNote
    ? "NOTA DE CRÉDITO "
    : fiscal?.debitNote
      ? "NOTA DE DÉBITO "
      : "FACTURA ";
  const fiscalHeader = fiscal
    ? `<p>${fiscalTitle}${fiscal.letter}${fiscal.demo ? " · PRUEBA</p><p>SIN VALIDEZ FISCAL" : ""}</p>${row("Razón social", fiscal.legalName)}${row("CUIT", conGuiones(fiscal.cuit))}${row("Domicilio fiscal", fiscal.address)}${row("IVA", fiscal.vatCondition)}${fiscal.grossIncomeId ? row("IIBB", fiscal.grossIncomeId) : ""}${row("Inicio de actividades", fiscal.activityStart)}${fiscal.serviceDate ? row("Fecha del servicio", fiscal.serviceDate) : ""}${fiscal.recipientVatCondition === "Consumidor final" ? "<p>A CONSUMIDOR FINAL</p>" : fiscal.recipientVatCondition ? row("IVA receptor", fiscal.recipientVatCondition) : ""}${fiscal.originalNumber ? row("Factura asociada", fiscal.originalNumber) : ""}`
    : "";
  const fiscalFooter = fiscal
    ? `${row(fiscal.demo ? "CAE de prueba" : "CAE", fiscal.cae)}${row("Vencimiento CAE", fiscal.caeExpires)}${fiscal.demo ? "<p>SIN VALIDEZ FISCAL</p>" : fiscalQrSvg(fiscal.qrUrl!)}`
    : "";
  const leyendas = (fiscal?.leyendas ?? [])
    .map((texto) => `<p>${escape(texto)}</p>`)
    .join("");
  const transparencia =
    fiscal?.letter === "B" && fiscal.iva
      ? `<p>${escape(TITULO_TRANSPARENCIA)}</p>${filasDeTransparencia(
          fiscal.iva,
        )
          .map((f) => monetary(f.etiqueta, f.minor))
          .join("")}`
      : "";
  // La A va con precios sin IVA y lo discrimina antes del total.
  const renglonesDeLaA = (fiscal?.renglones ?? [])
    .map(
      (r) =>
        `<div class="item"><div class="name">${escape(r.name)}</div>${r.alicuota ? `<div>${escape(r.alicuota)}</div>` : ""}<div class="row"><span>${r.quantity} x ${money(r.unitPriceMinor)}</span><span>${money(r.amountMinor)}</span></div>${r.discountMinor !== "0" ? `<div>Incluye descuento de ${money(r.discountMinor)}</div>` : ""}</div>`,
    )
    .join("");
  const ivaDeLaA =
    fiscal?.renglones && fiscal.iva
      ? filasDeIva(fiscal.iva)
          .map((f) => monetary(f.etiqueta.toUpperCase(), f.minor))
          .join("")
      : null;
  const rule = `<div class="rule" aria-hidden="true">${"-".repeat(48)}</div>`;
  // Nota de crédito interna (SISTEMA-110): devuelve, no cobra.
  const credit = ticket.kind === "credit";
  // Un cargo que se suma a otra venta (SISTEMA-207): no es una compra.
  const debit = Boolean(fiscal?.debitNote || ticket.debitNote);
  const title = fiscal
    ? fiscalTitle + fiscal.letter
    : credit
      ? "NOTA DE CRÉDITO"
      : debit
        ? "NOTA DE DÉBITO"
        : ticket.kind === "account"
          ? "RECIBO"
          : "TICKET";
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><style>
  *{box-sizing:border-box}html,body{margin:0;padding:0;background:white;color:#000}.ticket{width:80mm;margin:0 auto;padding:0 4mm 15mm;background:white;font:700 2.5mm/3.75mm "Courier New",Courier,monospace;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}header,footer{text-align:center}header{margin-bottom:3.75mm}h1{font:800 5mm/6mm Arial,sans-serif;margin:3.75mm 0}p{margin:0}.logo{display:block;height:19mm;width:18mm;object-fit:contain;margin:0 auto 3.75mm;image-rendering:pixelated}.logo.custom{width:16mm;height:16mm}.store-name{display:block;width:64mm;height:5.5mm;margin:0 auto 3.75mm;image-rendering:pixelated}.rule{white-space:pre;line-height:3.75mm;margin:0;break-inside:avoid}.row{display:grid;grid-template-columns:max-content minmax(0,1fr);align-items:start;gap:1.5mm;break-inside:avoid}.row>span:last-child{text-align:right;min-width:0}.row.amount{grid-template-columns:minmax(0,1fr) max-content}.row.amount>span:last-child{white-space:nowrap}.item{margin:3.75mm 0;break-inside:avoid}.name{text-transform:uppercase}.columns{margin:3.75mm 0}.total{font-size:5mm;line-height:7.5mm}.payment-title{text-align:center}.savings{text-align:center;margin-top:3.75mm;font-size:3.2mm}.total .row{gap:0}.reference{margin-top:3.75mm} @page{size:auto;margin:0}@media print{html,body{width:80mm;print-color-adjust:exact;-webkit-print-color-adjust:exact}.ticket{margin:0}.logo{filter:grayscale(1)}}
  </style></head><body><main class="ticket"><header><img class="logo${ticket.store.logoRaster ? " custom" : ""}" src="${escape(ticket.store.logoRaster ? logoPreview(ticket.store.logoRaster) : v24Logo)}" alt="">${usesV24StoreName(ticket.store.name) ? `<img class="store-name" src="${escape(v24StoreName)}" alt="${escape(ticket.store.name)}">` : `<h1>${escape(ticket.store.name)}</h1>`}${ticket.store.address ? `<p>${escape(ticket.store.address)}</p>` : ""}${ticket.store.contact ? `<p>${escape(ticket.store.contact)}</p>` : ""}</header>${rule}
  ${ticket.kind === "account" ? "<p>RECIBO DE CUENTA CORRIENTE</p>" : ""}${credit ? "<p>NOTA DE CRÉDITO INTERNA</p><p>NO VÁLIDO COMO FACTURA</p>" : ""}${ticket.cancelled ? "<p>*** VENTA ANULADA ***</p>" : ""}
  ${fiscalHeader}${row(title, fiscal ? fiscal.number : "#" + ticket.number)}${row("FECHA", fiscal ? fiscal.date : new Date(ticket.date).toLocaleString("es-AR", { hourCycle: "h23", timeZone: "America/Argentina/Buenos_Aires" }))}${ticket.cashier ? row("ATENDIÓ", ticket.cashier) : ""}${ticket.branch ? row("SUCURSAL", ticket.branch) : ""}${row("CLIENTE", ticket.customer)}${fiscal?.recipientDocument ? row("DOCUMENTO", fiscal.recipientDocument) : ""}${fiscal?.recipientAddress ? row("DOMICILIO", fiscal.recipientAddress) : ""}${rule}<div class="row columns"><span>PRODUCTO</span><span>${ticket.kind === "account" ? "PAGADO" : "IMPORTE"}</span></div>
  ${renglonesDeLaA || ticket.items.map((item) => `<div class="item"><div class="name">${escape(item.name)}</div><div class="row"><span>${item.quantity == null ? "Pagado" : `${item.quantity} x ${money(item.unitPriceMinor!)}`}</span><span>${money(item.amountMinor)}</span></div></div>`).join("")}${!ticket.items.length && ticket.kind === "account" ? "<p>Pago a cuenta corriente</p>" : ""}${rule}
  ${ivaDeLaA ?? `${ticket.subtotalMinor != null ? monetary("SUBTOTAL", ticket.subtotalMinor) : ""}${(ticket.offers ?? []).map((offer) => deduction(`Oferta ${offer.label} ${offer.name}`, offer.amountMinor)).join("")}${BigInt(ticket.discountMinor ?? "0") - BigInt(ticket.offerDiscountMinor ?? "0") - BigInt(ticket.pointsDiscountMinor ?? "0") > 0n ? deduction("DESCUENTO", (BigInt(ticket.discountMinor ?? "0") - BigInt(ticket.offerDiscountMinor ?? "0") - BigInt(ticket.pointsDiscountMinor ?? "0")).toString()) : ""}${BigInt(ticket.pointsDiscountMinor ?? "0") > 0n ? deduction(`PUNTOS CANJEADOS${ticket.points?.redeemed ? ` (${ticket.points.redeemed.toLocaleString("es-AR")})` : ""}`, ticket.pointsDiscountMinor!) : ""}`}${rule}<div class="total">${monetary(ticket.kind === "account" ? "RECIBIDO" : credit ? "TOTAL ACREDITADO" : "TOTAL", ticket.totalMinor)}</div>${rule}<p class="payment-title">${credit ? "DEVOLUCIÓN" : "FORMA DE PAGO"}</p>
  ${ticket.payments.map((p) => monetary(paymentName(p.method), p.amountMinor)).join("")}${ticket.receivedMinor != null ? monetary("Recibido efectivo", ticket.receivedMinor) : ""}${ticket.changeMinor != null ? monetary("Vuelto", ticket.changeMinor) : ""}${BigInt(ticket.savingsMinor ?? "0") > 0n ? `<p class="savings">${escape("USTED AHORRÓ")} ${money(ticket.savingsMinor!)}</p>` : ""}${ticket.balanceAfterMinor != null ? monetary("Saldo pendiente al cobrar", ticket.balanceAfterMinor) : ""}${lineaPuntos(ticket.points) ? `<p class="savings">${escape(lineaPuntos(ticket.points))}</p>` : ""}${ticket.note ? `<p>${escape(ticket.note)}</p>` : ""}${transparencia || leyendas ? `${rule}${leyendas}${transparencia}` : ""}${rule}
  <footer>${fiscalFooter}${credit || debit ? "" : `<p>¡GRACIAS POR TU ${ticket.kind === "account" ? "PAGO" : "COMPRA"}!</p>`}<p>Conservá este comprobante.</p>${barcode(ticket.number)}<p class="reference">#${escape(ticket.number)}</p></footer></main></body></html>`;
}
