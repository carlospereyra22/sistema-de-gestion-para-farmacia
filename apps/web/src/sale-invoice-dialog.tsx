import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { nombreDelTipo } from "@gestion/fiscal";
import {
  FileCheck2,
  FileText,
  Printer,
  RefreshCw,
  RotateCcw,
  Send,
  X,
} from "lucide-react";
import { A4PreviewDialog } from "./a4-preview-dialog";
import { Boton } from "./boton";
import { Espera } from "./espera";
import { a4DocumentHtml, type A4Template } from "./lib/a4-document";
import { requeueSaleInvoice, saleInvoice, type FiscalTrial } from "./lib/api";
import { printTicketFrame } from "./lib/browser-ticket-print";
import type { PrintFormat } from "./lib/document-template-api";
import { avisoDeLaFactura } from "./lib/estado-de-la-factura";
import { trialTicketData } from "./lib/fiscal-trial-ticket";
import { numeroDeComprobante } from "./lib/puntos-de-venta";
import { thermalTicketHtml } from "./lib/thermal-ticket";
import { PayableDialog } from "./supplier-payables/dialog";
import { HojaA4EnChico } from "./vista-previa-comprobante";

const INVOICE_REFRESH_MS = 20_000;

const fechaVenta = (iso: string) =>
  new Date(iso).toLocaleString("es-AR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });

export function SaleInvoiceDialog({
  token,
  organizationId,
  branchId,
  saleId,
  template,
  onClose,
}: {
  token: string;
  organizationId: string;
  branchId: string;
  saleId: string;
  /** Diseño A4 de la sucursal y en qué formato imprime; sin él, sólo 80 mm. */
  template?: A4Template & { defaultFormat: PrintFormat };
  onClose: () => void;
}) {
  const [trial, setTrial] = useState<FiscalTrial>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmRequeue, setConfirmRequeue] = useState(false);
  const [a4Abierta, setA4Abierta] = useState(false);
  const pending = useRef(false);
  const frame = useRef<HTMLIFrameElement>(null);
  useEffect(() => {
    let active = true;
    void saleInvoice(token, organizationId, branchId, saleId)
      .then((value) => {
        if (active) setTrial(value);
      })
      .catch((cause) => {
        if (active)
          setError(
            cause instanceof Error ? cause.message : "No se pudo consultar.",
          );
      });
    return () => {
      active = false;
    };
  }, [token, organizationId, branchId, saleId]);
  // Mientras la factura espera, la cola fiscal la envía sola: se vuelve a
  // consultar (sólo lectura, nunca envía) para mostrar el resultado.
  const waiting =
    trial?.status === "QUEUED" ||
    trial?.status === "PENDING" ||
    trial?.status === "UNCERTAIN";
  useEffect(() => {
    if (!waiting) return;
    const timer = setInterval(() => {
      if (pending.current) return;
      void saleInvoice(token, organizationId, branchId, saleId)
        .then((value) => {
          if (!pending.current) setTrial(value);
        })
        .catch(() => {});
    }, INVOICE_REFRESH_MS);
    return () => clearInterval(timer);
  }, [waiting, token, organizationId, branchId, saleId]);
  async function refresh(process: boolean | "requeue") {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError("");
    setConfirmRequeue(false);
    try {
      setTrial(
        process === "requeue"
          ? await requeueSaleInvoice(token, organizationId, branchId, saleId)
          : await saleInvoice(token, organizationId, branchId, saleId, process),
      );
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "No se pudo consultar.",
      );
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  const imprimirTicket = () => {
    if (!frame.current) return;
    setError("");
    void printTicketFrame(frame.current).catch((cause) =>
      setError(
        `${trial?.status === "AUTHORIZED" ? `${titulo} autorizada. ` : ""}No se pudo imprimir: ${cause instanceof Error ? cause.message : "la impresora no respondió."}`,
      ),
    );
  };

  const autorizada = trial?.status === "AUTHORIZED";
  const aviso = trial && avisoDeLaFactura(trial);
  // Mientras espera la caja, el cliente se lleva el comprobante interno con la
  // leyenda "no válido como factura" y el aviso de que se emite luego.
  const impreso = autorizada
    ? trialTicketData(trial)
    : trial?.status === "HELD" && trial.ticket
      ? { ticket: trial.ticket, fiscal: undefined }
      : null;
  const enA4 = template?.defaultFormat === "A4";
  const hojaA4 =
    impreso && template
      ? a4DocumentHtml(impreso.ticket, template, impreso.fiscal)
      : null;
  const titulo = trial ? nombreDelTipo(trial.voucherType) : "Factura";

  return createPortal(
    <>
      <PayableDialog
        title={titulo}
        icono={<FileCheck2 size={20} />}
        onClose={onClose}
      >
        <div className="space-y-4 text-sm text-slate-600">
          {!trial && !error && (
            <p role="status" className="min-h-40">
              <Espera>Consultando la factura…</Espera>
            </p>
          )}
          {trial && autorizada && (
            <div>
              <p className="text-base font-semibold text-slate-900">
                {trial.number
                  ? numeroDeComprobante(trial.point, trial.number)
                  : ""}{" "}
                · Autorizada por ARCA
              </p>
              {trial.environment !== "PRODUCTION" && (
                <p className="mt-0.5 text-amber-800">
                  De prueba, sin validez fiscal.
                </p>
              )}
            </div>
          )}
          {aviso && (
            <div
              className={`rounded-xl border p-4 ${aviso.tono === "problema" ? "border-rose-200 bg-rose-50 text-rose-900" : "border-amber-200 bg-amber-50 text-amber-900"}`}
            >
              <p className="text-base font-semibold">{aviso.titulo}</p>
              <p className="mt-1 leading-6">{aviso.texto}</p>
              {aviso.detalle && (
                <p className="mt-2 break-words leading-6">{aviso.detalle}</p>
              )}
            </div>
          )}
          {trial?.deferredReason &&
            trial.ticket &&
            trial.status !== "REJECTED" && (
              <p>
                {trial.kind === "DEBIT_NOTE"
                  ? "Enviada a ARCA después: la nota es del "
                  : "Facturada después: la venta es del "}
                {fechaVenta(trial.ticket.date)}.
              </p>
            )}
          {error && (
            <p
              role="alert"
              className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-rose-800"
            >
              {error}
            </p>
          )}
          {confirmRequeue && (
            <p className="rounded-xl border border-slate-200 bg-slate-50 p-4 leading-6">
              Se pide un número nuevo a ARCA para este mismo comprobante. No se
              registra otra venta ni otro cobro.
            </p>
          )}
          {impreso && (
            <div className="rounded-xl border border-slate-200 bg-slate-100 p-3">
              {enA4 && hojaA4 ? (
                <div className="h-[50dvh] overflow-y-auto">
                  <div className="mx-auto max-w-[480px]">
                    <HojaA4EnChico
                      titulo="Vista previa de la factura A4"
                      html={hojaA4}
                    />
                  </div>
                </div>
              ) : null}
              {/* Con el A4 a la vista queda afuera, a su ancho: es lo que se
                  manda a la impresora de tickets. */}
              <iframe
                ref={frame}
                title="Comprobante de la venta"
                srcDoc={thermalTicketHtml(impreso.ticket, "", impreso.fiscal)}
                className={
                  enA4 && hojaA4
                    ? "pointer-events-none fixed -left-[2000px] top-0 h-[600px] w-[340px]"
                    : "mx-auto h-[50dvh] w-full max-w-[340px] rounded-lg bg-white"
                }
              />
            </div>
          )}
        </div>
        <footer className="mt-5 flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-4">
          {confirmRequeue ? (
            <>
              <Boton
                icono={<X size={15} />}
                disabled={busy}
                onClick={() => setConfirmRequeue(false)}
              >
                Cancelar
              </Boton>
              <Boton
                variante="primario"
                icono={<RotateCcw size={15} />}
                disabled={busy}
                onClick={() => void refresh("requeue")}
              >
                {busy ? "Enviando…" : "Sí, volver a emitir"}
              </Boton>
            </>
          ) : (
            <>
              <Boton icono={<X size={15} />} onClick={onClose}>
                Cerrar
              </Boton>
              {trial && !autorizada && (
                <Boton
                  icono={
                    trial.status === "QUEUED" ? (
                      <Send size={15} />
                    ) : (
                      <RefreshCw size={15} />
                    )
                  }
                  disabled={busy}
                  onClick={() =>
                    void refresh(
                      trial.status !== "REJECTED" && trial.status !== "HELD",
                    )
                  }
                >
                  {busy
                    ? "Consultando…"
                    : trial.status === "QUEUED"
                      ? "Enviar ahora"
                      : waiting
                        ? "Consultar a ARCA"
                        : "Actualizar"}
                </Boton>
              )}
              {trial?.status === "REJECTED" && (
                <Boton
                  variante="primario"
                  icono={<RotateCcw size={15} />}
                  disabled={busy}
                  onClick={() => setConfirmRequeue(true)}
                >
                  Volver a emitir
                </Boton>
              )}
              {impreso && (
                <Boton
                  variante={enA4 ? "secundario" : "primario"}
                  icono={<Printer size={15} />}
                  onClick={imprimirTicket}
                >
                  Imprimir en 80 mm
                </Boton>
              )}
              {hojaA4 && (
                <Boton
                  variante={enA4 ? "primario" : "secundario"}
                  icono={<FileText size={15} />}
                  onClick={() => setA4Abierta(true)}
                >
                  Imprimir en A4
                </Boton>
              )}
            </>
          )}
        </footer>
      </PayableDialog>
      {a4Abierta && hojaA4 && (
        <A4PreviewDialog
          title={titulo}
          html={hojaA4}
          autoPrint
          onClose={() => setA4Abierta(false)}
        />
      )}
    </>,
    document.body,
  );
}
