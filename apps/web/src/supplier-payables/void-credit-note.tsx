import { useRef, useState } from "react";
import { Ban, X } from "lucide-react";

import { Boton } from "../boton";
import {
  ars,
  voidCreditNote,
  type CreditNote,
  type Invoice,
  type PayableScope,
} from "./api";
import { field, PayableDialog } from "./dialog";

/** Anular una nota de crédito cargada por error (SISTEMA-163): queda a la vista. */
export function VoidCreditNote({
  invoice,
  nota,
  scope,
  onClose,
  onSaved,
}: {
  invoice: Invoice;
  nota: CreditNote;
  scope: PayableScope;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const gate = useRef(false);
  return (
    <PayableDialog
      title="Anular nota de crédito"
      onClose={() => {
        if (!busy) onClose();
      }}
    >
      <p className="text-base text-slate-600">
        La nota de {invoice.supplierName} por {ars(nota.amountMinor)} queda
        anulada y visible en la deuda.
        {nota.status === "RECEIVED" && nota.appliesToBalance
          ? " El saldo vuelve a subir por ese importe."
          : ""}
      </p>
      <label className="mt-4 block text-sm text-slate-500">
        Motivo de la anulación
        <input
          autoFocus
          className={`${field} mt-1`}
          value={reason}
          maxLength={300}
          disabled={busy}
          onChange={(e) => setReason(e.target.value)}
        />
      </label>
      {error ? (
        <p role="alert" className="mt-3 text-sm text-rose-700">
          {error}
        </p>
      ) : null}
      <footer className="mt-5 flex justify-end gap-2">
        <Boton icono={<X size={15} />} disabled={busy} onClick={onClose}>
          Volver
        </Boton>
        <Boton
          variante="peligro"
          icono={<Ban size={15} />}
          disabled={busy || reason.trim().length < 3}
          onClick={async () => {
            if (gate.current) return;
            gate.current = true;
            setBusy(true);
            try {
              await voidCreditNote(scope, invoice.id, nota.id, reason.trim());
              onSaved();
            } catch (e) {
              setError(e instanceof Error ? e.message : "No se pudo anular.");
            } finally {
              setBusy(false);
              gate.current = false;
            }
          }}
        >
          {busy ? "Anulando…" : "Confirmar anulación"}
        </Boton>
      </footer>
    </PayableDialog>
  );
}
