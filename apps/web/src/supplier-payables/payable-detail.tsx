import type { ReactNode } from "react";
import {
  CalendarClock,
  CheckCircle2,
  Clock,
  FilePlus2,
  FileText,
  PackageCheck,
  PackageX,
  ReceiptText,
  ShoppingCart,
  WalletCards,
} from "lucide-react";

import { Boton } from "../boton";
import { ProductThumbnail } from "../product-image";
import {
  ars,
  creditReasonLabels,
  dateLabel,
  paymentLabels,
  paymentMethods,
  type CreditNote,
  type Invoice,
  type PayableScope,
} from "./api";
import { saldoDescontandoEsperadas } from "./credit-note-rules";

const cuenta = (n: number, uno: string, varios: string) =>
  `${n.toLocaleString("es-AR")} ${n === 1 ? uno : varios}`;

function Dato({
  titulo,
  valor,
  detalle,
  destacado = false,
  icono,
}: {
  titulo: string;
  valor: string;
  detalle?: string;
  destacado?: boolean;
  icono: ReactNode;
}) {
  return (
    <div
      className={`rounded-xl border p-3 ${destacado ? "border-marca-908 bg-marca-970" : "border-slate-200 bg-white"}`}
    >
      <p
        className={`flex items-center gap-1.5 text-xs font-medium ${destacado ? "text-marca-535" : "text-slate-500"}`}
      >
        <span aria-hidden className={destacado ? "" : "text-teal-600"}>
          {icono}
        </span>
        {titulo}
      </p>
      <p
        className={`mt-1 text-lg font-semibold ${destacado ? "text-marca-535" : "text-slate-900"}`}
      >
        {valor}
      </p>
      {detalle ? <p className="text-xs text-slate-500">{detalle}</p> : null}
    </div>
  );
}

function Titulo({
  icono,
  children,
}: {
  icono: ReactNode;
  children: ReactNode;
}) {
  return (
    <h3 className="mb-2 flex items-center gap-2 text-base font-semibold text-slate-800">
      <span aria-hidden className="text-teal-600">
        {icono}
      </span>
      {children}
    </h3>
  );
}

function EstadoNota({ nota }: { nota: CreditNote }) {
  if (nota.voidedAt)
    return (
      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-500">
        Anulada
      </span>
    );
  return nota.status === "RECEIVED" ? (
    <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700">
      Cargada
    </span>
  ) : (
    <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700">
      Esperando que llegue
    </span>
  );
}

/**
 * Detalle de una deuda con proveedor (SISTEMA-163): cuánto se facturó, pagó y
 * acreditó, qué productos son, qué faltó y si el proveedor hizo la nota de
 * crédito; vencimientos y pagos. Las acciones las resuelve la pantalla.
 */
export function PayableDetail({
  detail,
  scope,
  branchName,
  canPay,
  canManage,
  pagoGuardado,
  porEnviar,
  onPay,
  onVoidPayment,
  onCreditNote,
  onCreditNoteArrived,
  onVoidCreditNote,
  onPurchase,
}: {
  detail: Invoice;
  scope: PayableScope;
  branchName: string;
  canPay: boolean;
  canManage: boolean;
  /** Hay un pago sin confirmar guardado en la sesión. */
  pagoGuardado: boolean;
  porEnviar: ReactNode;
  onPay: () => void;
  onVoidPayment: (paymentId: string) => void;
  onCreditNote: (esperando: boolean) => void;
  onCreditNoteArrived: (nota: CreditNote) => void;
  onVoidCreditNote: (nota: CreditNote) => void;
  onPurchase: () => void;
}) {
  const notas = detail.creditNotes ?? [];
  const productos = detail.productos ?? [];
  const faltantes = detail.faltantes;
  const notaFaltantes = faltantes?.nota
    ? notas.find((n) => n.id === faltantes.nota!.id)
    : undefined;
  const esperado = BigInt(detail.expectedCreditMinor ?? "0");
  const unidadesFaltantes =
    faltantes?.items.reduce((total, item) => total + item.quantity, 0) ?? 0;
  const pagosVigentes = detail.payments.filter((p) => !p.voidedAt).length;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-lg font-semibold text-slate-900">
            {detail.supplierName}
            {porEnviar}
          </h3>
          <p className="mt-0.5 text-sm text-slate-500">
            Emitida el {dateLabel(detail.issuedOn)} · {branchName}
            {detail.nextDueOn && detail.balanceMinor !== "0"
              ? ` · vence el ${dateLabel(detail.nextDueOn)}`
              : ""}
          </p>
        </div>
        <span
          className={`rounded-full px-2.5 py-1 text-sm font-medium ${detail.paymentStatus === "PAID" ? "bg-emerald-50 text-emerald-700" : detail.dueStatus === "OVERDUE" ? "bg-rose-50 text-rose-700" : "bg-amber-50 text-amber-700"}`}
        >
          {detail.dueStatus === "OVERDUE" && detail.paymentStatus !== "PAID"
            ? "Vencida"
            : (paymentLabels[detail.paymentStatus] ?? detail.paymentStatus)}
        </span>
      </div>

      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <Dato
          titulo="Facturado"
          icono={<ReceiptText size={14} />}
          valor={ars(detail.amountMinor)}
          {...(detail.purchaseEstimatedMinor
            ? {
                detalle: `${detail.receiptId ? "Lo recibido" : "El pedido"} vale ${ars(detail.purchaseEstimatedMinor)}`,
              }
            : {})}
        />
        <Dato
          titulo="Pagado"
          icono={<WalletCards size={14} />}
          valor={ars(detail.paidMinor)}
          detalle={cuenta(pagosVigentes, "pago", "pagos")}
        />
        <Dato
          titulo="Notas de crédito"
          icono={<FileText size={14} />}
          valor={ars(detail.creditedMinor ?? "0")}
          {...(esperado > 0n
            ? { detalle: `Y esperás ${ars(esperado.toString())} más` }
            : {})}
        />
        <Dato
          destacado
          titulo="Saldo"
          icono={<CalendarClock size={14} />}
          valor={ars(detail.balanceMinor)}
          {...(esperado > 0n
            ? {
                detalle: `${ars(saldoDescontandoEsperadas(detail).toString())} cuando llegue la nota`,
              }
            : {})}
        />
      </div>

      {canPay || canManage ? (
        <div className="flex flex-wrap justify-end gap-2">
          {canManage ? (
            <Boton
              icono={<FilePlus2 size={15} />}
              onClick={() => onCreditNote(false)}
            >
              Cargar nota de crédito
            </Boton>
          ) : null}
          {canPay && (detail.balanceMinor !== "0" || pagoGuardado) ? (
            <Boton
              variante="primario"
              icono={<WalletCards size={15} />}
              onClick={onPay}
            >
              {pagoGuardado ? "Verificar pago" : "Registrar pago"}
            </Boton>
          ) : null}
        </div>
      ) : null}

      {faltantes ? (
        <section
          className={`rounded-xl border p-4 ${notaFaltantes?.status === "RECEIVED" ? "border-emerald-200 bg-emerald-50/50" : "border-amber-200 bg-amber-50/60"}`}
        >
          <div className="flex flex-wrap items-start gap-3">
            <span
              aria-hidden
              className={`grid size-10 shrink-0 place-items-center rounded-xl bg-white ${notaFaltantes?.status === "RECEIVED" ? "text-emerald-600" : "text-amber-600"}`}
            >
              {notaFaltantes?.status === "RECEIVED" ? (
                <CheckCircle2 size={20} />
              ) : (
                <PackageX size={20} />
              )}
            </span>
            <div className="min-w-0 flex-1 basis-40">
              <p className="font-semibold text-slate-900">
                Faltaron {cuenta(unidadesFaltantes, "unidad", "unidades")} por{" "}
                {ars(faltantes.totalMinor)}
              </p>
              <p className="text-sm text-slate-600">
                {faltantes.items
                  .map((item) => `${item.quantity} × ${item.name}`)
                  .join(" · ")}
              </p>
              <p className="mt-1 text-sm text-slate-700">
                {notaFaltantes?.status === "RECEIVED"
                  ? `El proveedor hizo la nota de crédito${notaFaltantes.documentNumber ? ` ${notaFaltantes.documentNumber}` : ""} por ${ars(notaFaltantes.amountMinor)}.`
                  : notaFaltantes
                    ? `Estás esperando la nota de crédito por ${ars(notaFaltantes.amountMinor)}. Cuando llegue, cargala acá.`
                    : faltantes.nota
                      ? "La nota de crédito por los faltantes está en otra deuda de esta compra."
                      : faltantes.incluidosEnLaDeuda
                        ? "La factura incluye lo que no llegó. ¿El proveedor te hizo la nota de crédito?"
                        : "La deuda se cargó por lo recibido. ¿El proveedor igual te mandó nota de crédito por lo que faltó?"}
              </p>
            </div>
            {canManage && !faltantes.nota ? (
              <div className="flex flex-wrap gap-2">
                <Boton
                  variante="suave"
                  icono={<Clock size={15} />}
                  onClick={() => onCreditNote(true)}
                >
                  Todavía no, la espero
                </Boton>
                <Boton
                  variante="primario"
                  icono={<FilePlus2 size={15} />}
                  onClick={() => onCreditNote(false)}
                >
                  Sí, cargarla
                </Boton>
              </div>
            ) : null}
            {canManage && notaFaltantes?.status === "EXPECTED" ? (
              <Boton
                variante="primario"
                icono={<FilePlus2 size={15} />}
                onClick={() => onCreditNoteArrived(notaFaltantes)}
              >
                Ya llegó: cargarla
              </Boton>
            ) : null}
          </div>
        </section>
      ) : null}

      {productos.length ? (
        <section>
          <Titulo icono={<PackageCheck size={16} />}>
            {detail.receiptId
              ? "Productos de esta entrega"
              : "Productos de la compra"}
          </Titulo>
          <div className="overflow-auto rounded-xl border border-slate-200">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs text-slate-500">
                <tr>
                  <th className="p-3 font-medium">Producto</th>
                  <th className="p-3 text-right font-medium">Pedido</th>
                  <th className="p-3 text-right font-medium">Recibido</th>
                  <th className="p-3 text-right font-medium">Faltó</th>
                  <th className="p-3 text-right font-medium">Costo</th>
                  <th className="p-3 text-right font-medium">Subtotal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {productos.map((p) => (
                  <tr key={`${p.productId}-${p.quantity}`}>
                    <td className="p-2.5">
                      <div className="flex min-w-0 items-center gap-3">
                        <ProductThumbnail
                          token={scope.token}
                          organizationId={scope.organizationId}
                          productId={p.productId}
                          name={p.name}
                          {...(p.imageUpdatedAt
                            ? { version: p.imageUpdatedAt }
                            : {})}
                        />
                        <div className="min-w-0">
                          <p className="truncate font-medium text-slate-900">
                            {p.name}
                          </p>
                          {p.presentation ? (
                            <p className="truncate text-xs text-slate-500">
                              {p.presentation}
                            </p>
                          ) : null}
                        </div>
                      </div>
                    </td>
                    <td className="p-3 text-right">{p.orderedQuantity}</td>
                    <td className="p-3 text-right font-medium text-slate-900">
                      {p.quantity}
                    </td>
                    <td
                      className={`p-3 text-right ${p.cancelledQuantity ? "font-medium text-rose-700" : "text-slate-400"}`}
                    >
                      {p.cancelledQuantity || "—"}
                    </td>
                    <td className="p-3 text-right">{ars(p.unitCostMinor)}</td>
                    <td className="p-3 text-right font-medium">
                      {ars(p.totalMinor)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {notas.length ? (
        <section>
          <Titulo icono={<FileText size={16} />}>Notas de crédito</Titulo>
          <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
            {notas.map((nota) => (
              <li
                key={nota.id}
                className="flex flex-wrap items-center gap-3 p-3"
              >
                <div className="min-w-0 flex-1 basis-40">
                  <p
                    className={`flex flex-wrap items-center gap-2 font-medium ${nota.voidedAt ? "text-slate-400 line-through" : "text-slate-900"}`}
                  >
                    {ars(nota.amountMinor)} · {creditReasonLabels[nota.reason]}
                    <EstadoNota nota={nota} />
                    {!nota.appliesToBalance && !nota.voidedAt ? (
                      <span className="text-xs font-normal text-slate-500">
                        No descuenta del saldo
                      </span>
                    ) : null}
                  </p>
                  <p className="text-xs text-slate-500">
                    {[
                      nota.documentNumber
                        ? `N° ${nota.pointOfSale ? `${nota.pointOfSale}-` : ""}${nota.documentNumber}`
                        : "",
                      nota.issuedOn ? dateLabel(nota.issuedOn) : "",
                      nota.receivedByName ?? nota.createdByName,
                      nota.items.length
                        ? nota.items
                            .map((i) => `${i.quantity} × ${i.productName}`)
                            .join(", ")
                        : "",
                      nota.notes ?? "",
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                  {nota.voidedAt ? (
                    <p className="text-xs text-rose-600">
                      Anulada por {nota.voidedByName}: {nota.voidReason}
                    </p>
                  ) : null}
                </div>
                {canManage && !nota.voidedAt ? (
                  <div className="flex gap-2">
                    {nota.status === "EXPECTED" ? (
                      <Boton
                        variante="suave"
                        icono={<FilePlus2 size={15} />}
                        onClick={() => onCreditNoteArrived(nota)}
                      >
                        Ya llegó
                      </Boton>
                    ) : null}
                    <button
                      type="button"
                      className="text-sm text-slate-400 hover:text-rose-600"
                      onClick={() => onVoidCreditNote(nota)}
                    >
                      Anular
                    </button>
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <div className="grid gap-5 lg:grid-cols-2">
        <section>
          <Titulo icono={<CalendarClock size={16} />}>Vencimientos</Titulo>
          <div className="overflow-auto rounded-xl border border-slate-200">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs text-slate-500">
                <tr>
                  <th className="p-3 font-medium">Fecha</th>
                  <th className="p-3 text-right font-medium">Original</th>
                  <th className="p-3 text-right font-medium">Pendiente</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {detail.dues.map((d) => (
                  <tr key={d.id}>
                    <td className="p-3">{dateLabel(d.dueOn)}</td>
                    <td className="p-3 text-right text-slate-500">
                      {ars(d.amountMinor)}
                    </td>
                    <td className="p-3 text-right font-medium">
                      {ars(d.balanceMinor)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
        <section>
          <Titulo icono={<WalletCards size={16} />}>Pagos</Titulo>
          {!detail.payments.length ? (
            <p className="rounded-xl border border-dashed border-slate-200 p-4 text-sm text-slate-500">
              Todavía no se registraron pagos.
            </p>
          ) : (
            <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
              {detail.payments.map((p) => (
                <li key={p.id} className="p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span
                      className={`font-medium ${p.voidedAt ? "text-slate-400 line-through" : "text-slate-900"}`}
                    >
                      {ars(p.amountMinor)}
                      {p.porEnviar ? porEnviar : null}
                    </span>
                    <span className="text-sm text-slate-500">
                      {dateLabel(p.paidOn)} · {paymentMethods[p.method]}
                    </span>
                    {canPay && !p.voidedAt ? (
                      <button
                        type="button"
                        className="text-sm text-slate-400 hover:text-rose-600"
                        onClick={() => onVoidPayment(p.id)}
                      >
                        Anular pago
                      </button>
                    ) : null}
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {p.createdByName}
                    {p.reference ? ` · ${p.reference}` : ""}
                  </p>
                  {p.voidedAt ? (
                    <p className="mt-0.5 text-xs text-rose-600">
                      Anulado por {p.voidedByName}: {p.voidReason}
                    </p>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {detail.purchaseId || detail.reference || detail.notes ? (
        <section className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 p-3 text-sm text-slate-600">
          {detail.purchaseId ? (
            <Boton
              variante="suave"
              icono={<ShoppingCart size={15} />}
              onClick={onPurchase}
            >
              Ver compra{" "}
              {detail.purchaseReference ||
                detail.purchaseId.slice(0, 8).toUpperCase()}
            </Boton>
          ) : null}
          <div className="min-w-0 flex-1 basis-40 space-y-0.5">
            {detail.reference ? <p>Referencia: {detail.reference}</p> : null}
            {detail.notes ? <p>{detail.notes}</p> : null}
            {detail.differenceMinor && detail.differenceMinor !== "0" ? (
              <p className="text-amber-700">
                El comprobante difiere de la compra en{" "}
                {ars(detail.differenceMinor)}. La compra conserva sus importes.
              </p>
            ) : null}
          </div>
        </section>
      ) : null}

      <p className="text-xs text-slate-500">
        Registrada por {detail.createdByName} ·{" "}
        {new Date(detail.createdAt).toLocaleString("es-AR", {
          hourCycle: "h23",
          timeZone: "America/Argentina/Buenos_Aires",
        })}
      </p>
    </div>
  );
}
