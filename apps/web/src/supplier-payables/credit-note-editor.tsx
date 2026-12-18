import { useRef, useState } from "react";
import { Clock, FileCheck2, Save, X } from "lucide-react";

import { Boton } from "../boton";
import { MoneyInput } from "../money-input";
import { Interruptor } from "../preventa-ui";
import { ProductFilterSelect } from "../product-filter-select";
import { SelectorFecha } from "../selector-fecha";
import {
  ars,
  createCreditNote,
  creditReasonLabels,
  moneyAmount,
  moneyInputMinor,
  receiveCreditNote,
  type CreditNote,
  type CreditReason,
  type Invoice,
  type PayableScope,
} from "./api";
import { explicacionDelDescuento, notaInicial } from "./credit-note-rules";
import { field, moneyLabel, PayableDialog } from "./dialog";

/**
 * Cargar una nota de crédito de un proveedor (SISTEMA-163), o completar una
 * esperada que ya llegó (`llego`): número, fecha e importe final.
 */
export function CreditNoteEditor({
  invoice,
  scope,
  today,
  llego,
  esperando = false,
  onClose,
  onSaved,
}: {
  invoice: Invoice;
  scope: PayableScope;
  today: string;
  llego?: CreditNote;
  /** Abre en "La estoy esperando" (todavía no llegó). */
  esperando?: boolean;
  onClose: () => void;
  onSaved: (mensaje: string) => void;
}) {
  const inicial = notaInicial(invoice);
  const [operationId] = useState(() => crypto.randomUUID());
  const [yaLlego, setYaLlego] = useState(Boolean(llego) || !esperando);
  const [reason, setReason] = useState<CreditReason>(
    llego?.reason ?? inicial.reason,
  );
  const [amount, setAmount] = useState(
    moneyAmount(llego?.amountMinor ?? (inicial.amountMinor || undefined)),
  );
  const [descuenta, setDescuenta] = useState(
    llego?.appliesToBalance ?? inicial.appliesToBalance,
  );
  const [issuedOn, setIssuedOn] = useState(today);
  const [punto, setPunto] = useState("");
  const [numero, setNumero] = useState("");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const gate = useRef(false);
  const items = reason === "MISSING" ? inicial.items : [];

  const guardar = async () => {
    if (gate.current) return;
    gate.current = true;
    setBusy(true);
    setError("");
    try {
      const amountMinor = moneyInputMinor(amount);
      const documento = {
        ...(punto.trim() ? { pointOfSale: punto.trim() } : {}),
        ...(numero.trim() ? { documentNumber: numero.trim() } : {}),
      };
      if (llego) {
        await receiveCreditNote(scope, invoice.id, llego.id, {
          amountMinor,
          issuedOn,
          ...documento,
        });
        onSaved("Nota de crédito cargada.");
        return;
      }
      await createCreditNote(scope, invoice.id, {
        operationId,
        status: yaLlego ? "RECEIVED" : "EXPECTED",
        reason,
        appliesToBalance: descuenta,
        amountMinor,
        expectedBalanceMinor: invoice.balanceMinor,
        ...(yaLlego ? { issuedOn, ...documento } : {}),
        ...(notes.trim() ? { notes: notes.trim() } : {}),
        ...(items.length ? { items } : {}),
      });
      onSaved(
        yaLlego
          ? "Nota de crédito cargada."
          : "Anotada como esperada: te la recordamos en la deuda hasta que llegue.",
      );
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "No se pudo guardar la nota de crédito.",
      );
    } finally {
      setBusy(false);
      gate.current = false;
    }
  };

  return (
    <PayableDialog
      title={llego ? "Llegó la nota de crédito" : "Nota de crédito"}
      onClose={() => {
        if (!busy) onClose();
      }}
    >
      <p className="text-sm text-slate-500">
        {invoice.supplierName} · saldo de la deuda {ars(invoice.balanceMinor)}
      </p>

      {llego ? null : (
        <div
          role="group"
          aria-label="¿Ya te llegó?"
          className="mt-4 grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 text-sm"
        >
          {[
            {
              valor: true,
              texto: "Ya la tengo",
              icono: <FileCheck2 size={15} aria-hidden />,
            },
            {
              valor: false,
              texto: "La estoy esperando",
              icono: <Clock size={15} aria-hidden />,
            },
          ].map(({ valor, texto, icono }) => (
            <button
              key={texto}
              type="button"
              aria-pressed={yaLlego === valor}
              disabled={busy}
              onClick={() => setYaLlego(valor)}
              className={`inline-flex items-center justify-center gap-2 rounded-lg px-3 py-2 font-medium ${yaLlego === valor ? "bg-white text-marca-535 shadow-sm" : "text-slate-600 hover:text-slate-900"}`}
            >
              {icono}
              {texto}
            </button>
          ))}
        </div>
      )}

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <div className="text-sm text-slate-500">
          <p className="mb-1">Motivo</p>
          <ProductFilterSelect
            compact
            label="Motivo"
            icon={null}
            value={reason}
            disabled={busy || Boolean(llego)}
            options={Object.entries(creditReasonLabels).map(
              ([value, label]) => ({ value, label }),
            )}
            onChange={(valor) => {
              const nuevo = valor as CreditReason;
              setReason(nuevo);
              if (nuevo === "MISSING" && inicial.reason === "MISSING") {
                setAmount(moneyAmount(inicial.amountMinor));
                setDescuenta(inicial.appliesToBalance);
              } else if (nuevo !== "MISSING") setDescuenta(true);
            }}
          />
        </div>
        <MoneyInput
          label="Importe de la nota"
          labelClassName={moneyLabel}
          value={amount}
          onChange={setAmount}
        />
        {yaLlego ? (
          <>
            <div className="text-sm text-slate-500">
              <p className="mb-1">Fecha de la nota</p>
              <SelectorFecha
                compact
                label="Fecha de la nota"
                min={invoice.issuedOn}
                max={today}
                value={issuedOn}
                permitirVacio={false}
                disabled={busy}
                onChange={setIssuedOn}
              />
            </div>
            <div className="grid grid-cols-[6rem_1fr] gap-2">
              <label className="text-sm text-slate-500">
                Punto
                <input
                  className={`${field} mt-1`}
                  value={punto}
                  maxLength={5}
                  inputMode="numeric"
                  placeholder="0003"
                  disabled={busy}
                  onChange={(e) => setPunto(e.target.value)}
                />
              </label>
              <label className="text-sm text-slate-500">
                Número (opcional)
                <input
                  className={`${field} mt-1`}
                  value={numero}
                  maxLength={60}
                  placeholder="00001234"
                  disabled={busy}
                  onChange={(e) => setNumero(e.target.value)}
                />
              </label>
            </div>
          </>
        ) : null}
      </div>

      {items.length ? (
        <div className="mt-4 rounded-xl border border-amber-100 bg-amber-50/60 p-3">
          <p className="text-sm font-medium text-amber-800">
            Acredita lo que no llegó
          </p>
          <ul className="mt-1 space-y-0.5 text-sm text-amber-900">
            {items.map((item) => (
              <li key={item.productId ?? item.productName}>
                {item.quantity} × {item.productName} ·{" "}
                {ars(
                  (
                    BigInt(item.unitCostMinor) * BigInt(item.quantity)
                  ).toString(),
                )}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {llego ? null : (
        <>
          <div className="mt-3 border-t border-slate-100 pt-1">
            <Interruptor
              label="Descuenta del saldo de la deuda"
              hint={explicacionDelDescuento(invoice, reason, descuenta)}
              checked={descuenta}
              disabled={busy}
              onChange={setDescuenta}
            />
          </div>
          <label className="mt-2 block text-sm text-slate-500">
            Observaciones (opcional)
            <input
              className={`${field} mt-1`}
              value={notes}
              maxLength={500}
              disabled={busy}
              onChange={(e) => setNotes(e.target.value)}
            />
          </label>
        </>
      )}

      {error ? (
        <p role="alert" className="mt-3 text-sm text-rose-700">
          {error}
        </p>
      ) : null}
      <footer className="mt-5 flex justify-end gap-2 border-t border-slate-100 pt-4">
        <Boton icono={<X size={15} />} disabled={busy} onClick={onClose}>
          Volver
        </Boton>
        <Boton
          variante="primario"
          icono={<Save size={15} />}
          disabled={busy || !amount.trim()}
          onClick={() => void guardar()}
        >
          {busy
            ? "Guardando…"
            : yaLlego
              ? "Cargar nota de crédito"
              : "Anotarla como esperada"}
        </Boton>
      </footer>
    </PayableDialog>
  );
}
