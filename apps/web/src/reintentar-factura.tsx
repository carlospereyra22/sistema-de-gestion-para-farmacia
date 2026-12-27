import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { RotateCcw, UserRound, X } from "lucide-react";
import type { SaleFiscalOptions } from "@gestion/contracts";

import { useTaparDetalle } from "./lib/tapar-detalle";
import { ConsumerFiscalFields } from "./consumer-fiscal-fields";
import { ProductFilterSelect } from "./product-filter-select";
import { requeueSaleInvoice, type Sale } from "./lib/api";
import { defaultSaleFiscalOptions } from "./lib/sale-fiscal-options";

/**
 * Volver a emitir una factura rechazada eligiendo a quién se factura, igual
 * que al vender (SISTEMA-129): consumidor final (con nombre y DNI/CUIT si se
 * quiere) o los datos fiscales del cliente. Misma venta, sin otro cobro.
 */
export function ReintentarFactura({
  token,
  organizationId,
  branchId,
  sale,
  customerName,
  onClose,
  onDone,
}: {
  token: string;
  organizationId: string;
  branchId: string;
  sale: Sale;
  customerName?: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  useTaparDetalle();
  const pending = useRef(false);
  // Con cliente, se propone facturarle a él (sus datos de hoy).
  const [opciones, setOpciones] = useState<SaleFiscalOptions>(
    customerName
      ? { ...defaultSaleFiscalOptions, recipient: "CUSTOMER" }
      : defaultSaleFiscalOptions,
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    const element = dialog.current;
    if (element && !element.open) element.showModal();
    return () => {
      if (element?.open) element.close();
    };
  }, []);
  const reintentar = async () => {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      await requeueSaleInvoice(
        token,
        organizationId,
        branchId,
        sale.id,
        opciones.recipient === "CUSTOMER"
          ? { recipient: "CUSTOMER", voucherType: opciones.voucherType }
          : {
              ...opciones,
              consumerName: opciones.consumerName?.trim() || undefined,
              consumerDocument: opciones.consumerDocument || undefined,
            },
      );
      onDone();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "No se pudo volver a emitir la factura.",
      );
    } finally {
      pending.current = false;
      setBusy(false);
    }
  };
  return createPortal(
    <dialog
      ref={dialog}
      aria-labelledby={`${id}-titulo`}
      onCancel={(event) => {
        event.preventDefault();
        if (!pending.current) onClose();
      }}
      className="m-auto max-h-[90dvh] w-[min(480px,calc(100%-2rem))] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 text-slate-800 shadow-xl backdrop:bg-velo/35"
    >
      <div className="flex items-center justify-between gap-3">
        <h2 id={`${id}-titulo`} className="text-base font-semibold">
          Reintentar facturar
        </h2>
        <button
          type="button"
          onClick={onClose}
          disabled={busy}
          aria-label="Cerrar"
          className="rounded-lg p-2 hover:bg-slate-100 disabled:opacity-50"
        >
          <X size={18} />
        </button>
      </div>
      <p className="mt-3 text-xs leading-relaxed text-slate-600">
        Elegí a quién se factura y se vuelve a enviar a ARCA. Es la misma venta:
        no se registra otro cobro.
      </p>
      <div className="mt-4">
        <ProductFilterSelect
          compact
          flotante
          label="Receptor"
          value={opciones.recipient}
          icon={<UserRound size={16} aria-hidden="true" />}
          options={[
            { value: "FINAL_CONSUMER", label: "Consumidor final" },
            ...(customerName
              ? [
                  {
                    value: "CUSTOMER",
                    label: `Datos fiscales del cliente · ${customerName}`,
                  },
                ]
              : []),
          ]}
          onChange={(value) =>
            setOpciones({
              ...opciones,
              recipient: value as SaleFiscalOptions["recipient"],
            })
          }
        />
      </div>
      {opciones.recipient === "FINAL_CONSUMER" && (
        <ConsumerFiscalFields value={opciones} onChange={setOpciones} />
      )}
      {error && (
        <p
          role="alert"
          className="mt-3 rounded-lg bg-rose-50 p-3 text-sm text-rose-700"
        >
          {error}
        </p>
      )}
      <footer className="mt-5 flex justify-end gap-2">
        <button
          type="button"
          onClick={onClose}
          disabled={busy}
          className="rounded-lg border px-4 py-2 text-sm disabled:opacity-50"
        >
          Cancelar
        </button>
        <button
          type="button"
          onClick={() => void reintentar()}
          disabled={busy}
          className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm text-white disabled:opacity-50"
        >
          <RotateCcw size={15} aria-hidden="true" />
          {busy ? "Enviando…" : "Reintentar facturar"}
        </button>
      </footer>
    </dialog>,
    document.body,
  );
}
