import { useEffect, useRef, useState } from "react";
import { CheckCircle2, WalletCards } from "lucide-react";
import {
  ars,
  dateLabel,
  moneyAmount,
  moneyInputMinor,
  PayableError,
  paySupplier,
  paymentMethods,
  type Invoice,
  type PayableScope,
  type SupplierPaymentInput,
} from "./api";
import { ProductFilterSelect } from "../product-filter-select";
import { MoneyInput } from "../money-input";
import { SelectorFecha } from "../selector-fecha";
import { obtenerCuentasParaPagar, type CuentaParaPagar } from "../finanzas/api";
import { field, moneyLabel, primary, secondary, PayableDialog } from "./dialog";
import { PaymentConfirm } from "./payment-confirm";
import type { DondeQuedo } from "../lib/api";

export function PaymentEditor({
  invoice,
  scope,
  today,
  storageKey,
  onClose,
  onSaved,
}: {
  invoice: Invoice;
  scope: PayableScope;
  today: string;
  storageKey: string;
  onClose: () => void;
  onSaved: (donde: DondeQuedo) => void;
}) {
  const [locked, setLocked] = useState<SupplierPaymentInput | undefined>(() => {
    const raw = sessionStorage.getItem(storageKey);
    if (!raw) return;
    try {
      return JSON.parse(raw) as SupplierPaymentInput;
    } catch {
      return;
    }
  });
  const [amount, setAmount] = useState(
      locked
        ? moneyAmount(locked.amountMinor)
        : moneyAmount(invoice.balanceMinor),
    ),
    [paidOn, setPaidOn] = useState(locked?.paidOn ?? today),
    [method, setMethod] = useState(locked?.method ?? ""),
    [reference, setReference] = useState(locked?.reference ?? ""),
    [cuentaId, setCuentaId] = useState(locked?.cuentaTesoreriaId ?? ""),
    // Sin permiso de Tesorería o sin conexión no se ofrece: el pago va a la
    // cuenta que corresponde a su medio, como antes.
    [cuentas, setCuentas] = useState<CuentaParaPagar[]>(),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [confirming, setConfirming] = useState(false);
  const gate = useRef(false);
  const { token, organizationId } = scope;
  useEffect(() => {
    let vigente = true;
    obtenerCuentasParaPagar({ token, organizationId })
      .then((lista) => vigente && setCuentas(lista))
      .catch(() => vigente && setCuentas(undefined));
    return () => {
      vigente = false;
    };
  }, [token, organizationId]);
  // El efectivo puede salir de una caja abierta de esta sucursal; los demás
  // medios, de cualquier cuenta que no sea una caja.
  const cuentasDelMedio = (cuentas ?? []).filter((cuenta) =>
    cuenta.tipo === "CAJA"
      ? method === "CASH" && cuenta.branchId === scope.branchId
      : true,
  );
  const cuenta = cuentasDelMedio.find((item) => item.id === cuentaId);
  let entered = 0n;
  try {
    entered = BigInt(moneyInputMinor(amount));
  } catch {
    /* Input still incomplete. */
  }
  const balance = BigInt(invoice.balanceMinor),
    remaining = balance - entered;
  let unassigned = entered;
  const allocations = [...invoice.dues]
    .sort(
      (a, b) =>
        (a.dueOn ?? "9999-12-31").localeCompare(b.dueOn ?? "9999-12-31") ||
        a.sequence - b.sequence,
    )
    .flatMap((d) => {
      const available = BigInt(d.balanceMinor),
        applied = unassigned < available ? unassigned : available;
      if (applied <= 0n) return [];
      unassigned -= applied;
      return [{ date: d.dueOn, amount: applied }];
    });
  const problem = () => {
    if (!method) return "Elegí el medio con el que realizaste el pago.";
    if (!locked && (entered <= 0n || entered > balance))
      return "El importe debe ser positivo y no superar el saldo.";
    if (!paidOn || paidOn < invoice.issuedOn || paidOn > today)
      return "Revisá la fecha del pago.";
    if (cuenta?.tipo === "CAJA" && !cuenta.cajaAbierta)
      return `${cuenta.nombre} está cerrada: abrila en Caja o elegí otra cuenta.`;
    return "";
  };
  const review = () => {
    const message = problem();
    setError(message);
    if (message) return;
    // Un reintento repite lo ya confirmado: solo el primer intento pregunta.
    if (locked) void send();
    else setConfirming(true);
  };
  const send = async () => {
    if (gate.current) return;
    try {
      const body = locked ?? {
        operationId: crypto.randomUUID(),
        amountMinor: moneyInputMinor(amount),
        expectedBalanceMinor: invoice.balanceMinor,
        paidOn,
        method,
        reference,
        ...(cuenta ? { cuentaTesoreriaId: cuenta.id } : {}),
      };
      sessionStorage.setItem(storageKey, JSON.stringify(body));
      setLocked(body);
      gate.current = true;
      setBusy(true);
      setError("");
      const donde = await paySupplier(scope, invoice, body);
      sessionStorage.removeItem(storageKey);
      onSaved(donde);
    } catch (e) {
      if (
        e instanceof PayableError &&
        ([400, 402, 403, 404].includes(e.status) ||
          e.code === "BALANCE_CHANGED")
      ) {
        sessionStorage.removeItem(storageKey);
        setLocked(undefined);
      }
      setConfirming(false);
      setError(
        e instanceof Error ? e.message : "No se pudo registrar el pago.",
      );
    } finally {
      gate.current = false;
      setBusy(false);
    }
  };
  return (
    <PayableDialog
      title="Registrar pago"
      onClose={() => {
        if (busy) return;
        if (confirming) setConfirming(false);
        else onClose();
      }}
      confirmationLabel="Confirmar pago"
      confirmation={
        confirming && (
          <PaymentConfirm
            supplierName={invoice.supplierName}
            amount={ars(entered.toString())}
            method={`${paymentMethods[method] ?? method}${cuenta ? ` · sale de ${cuenta.nombre}` : ""}`}
            date={dateLabel(paidOn)}
            outcome={
              remaining === 0n
                ? "La deuda quedará pagada."
                : `Quedará pendiente ${ars(remaining.toString())}.`
            }
            busy={busy}
            onBack={() => setConfirming(false)}
            onConfirm={() => void send()}
          />
        )
      }
    >
      <div className="mb-4 flex items-center justify-between gap-4 rounded-xl bg-slate-50 p-4">
        <div>
          <p className="text-base font-semibold">{invoice.supplierName}</p>
          <p className="mt-1 text-sm text-slate-500">
            {invoice.reference ||
              invoice.documentNumber ||
              "Deuda sin comprobante"}
          </p>
        </div>
        <div className="text-right">
          <p className="text-sm text-slate-500">Saldo pendiente</p>
          <strong className="text-lg text-teal-700">
            {ars(invoice.balanceMinor)}
          </strong>
        </div>
      </div>
      {error && (
        <p
          role="alert"
          className="mb-3 rounded-lg bg-rose-50 p-3 text-sm text-rose-700"
        >
          {error}
        </p>
      )}
      {locked && (
        <p className="mb-3 text-sm text-amber-700">
          Solicitud conservada. Reintentá los mismos datos para verificar el
          resultado sin duplicar el pago.
        </p>
      )}
      <fieldset
        disabled={busy || Boolean(locked)}
        className="grid gap-3 sm:grid-cols-2"
      >
        <MoneyInput
          label="Importe pagado"
          labelClassName={moneyLabel}
          value={amount}
          onChange={setAmount}
        />
        <div className="text-sm text-slate-500">
          <p className="mb-1">Fecha del pago</p>
          <SelectorFecha
            compact
            label="Fecha del pago"
            min={invoice.issuedOn}
            max={today}
            value={paidOn}
            permitirVacio={false}
            disabled={busy || Boolean(locked)}
            onChange={setPaidOn}
          />
        </div>
        <div className="text-sm text-slate-500">
          <p className="mb-1">Medio de pago</p>
          <ProductFilterSelect
            compact
            label="Medio de pago"
            icon={null}
            value={method}
            disabled={busy || Boolean(locked)}
            options={[
              { value: "", label: "Seleccionar…" },
              ...Object.entries(paymentMethods).map(([value, label]) => ({
                value,
                label,
              })),
            ]}
            onChange={(valor) => {
              setMethod(valor);
              // Una caja sólo sirve para efectivo.
              if (valor !== "CASH" && cuenta?.tipo === "CAJA") setCuentaId("");
            }}
          />
        </div>
        {cuentas && cuentas.length > 0 && (
          <div className="text-sm text-slate-500">
            <p className="mb-1">Sale de</p>
            <ProductFilterSelect
              compact
              label="Cuenta de donde sale el pago"
              icon={null}
              value={cuenta ? cuenta.id : ""}
              disabled={busy || Boolean(locked)}
              options={[
                { value: "", label: "La cuenta de su medio" },
                ...cuentasDelMedio.map((item) => ({
                  value: item.id,
                  label:
                    item.tipo === "CAJA" && !item.cajaAbierta
                      ? `${item.nombre} (cerrada)`
                      : item.nombre,
                })),
              ]}
              onChange={setCuentaId}
            />
          </div>
        )}
        <label className="text-sm text-slate-500">
          Referencia (opcional)
          <input
            className={`${field} mt-1`}
            maxLength={160}
            placeholder="Nº de transferencia, recibo…"
            value={reference}
            onChange={(e) => setReference(e.target.value)}
          />
        </label>
      </fieldset>
      {entered > 0n && remaining >= 0n && (
        <div className="mt-4 flex items-center gap-2 rounded-lg bg-teal-50 p-3 text-sm text-teal-800">
          <CheckCircle2 size={17} />
          {remaining === 0n
            ? "La deuda quedará pagada."
            : `Quedará pendiente ${ars(remaining.toString())}.`}
        </div>
      )}
      {invoice.dues.length > 1 && (
        <details className="mt-3 text-sm text-slate-500">
          <summary className="cursor-pointer">
            Aplicación a vencimientos · Primero los más antiguos
          </summary>
          <div className="mt-2 space-y-1">
            {allocations.map((a, i) => (
              <p key={i} className="flex justify-between">
                <span>{dateLabel(a.date)}</span>
                <span>{ars(a.amount.toString())}</span>
              </p>
            ))}
          </div>
        </details>
      )}
      <footer className="mt-5 border-t border-slate-100 pt-4">
        <p className="mb-3 text-sm text-slate-500">
          {cuenta?.tipo === "CAJA"
            ? `Confirmás un pago ya realizado: el efectivo sale de ${cuenta.nombre} y se descuenta de lo esperado al cerrarla.`
            : "Confirmás un pago ya realizado. No envía dinero: queda registrado en Tesorería."}
        </p>
        <div className="flex justify-end gap-2">
          <button className={secondary} disabled={busy} onClick={onClose}>
            {locked ? "Cerrar y conservar solicitud" : "Cancelar"}
          </button>
          <button className={primary} disabled={busy} onClick={review}>
            <WalletCards size={16} />
            {busy
              ? "Registrando…"
              : locked
                ? "Reintentar pago"
                : "Confirmar pago"}
          </button>
        </div>
      </footer>
    </PayableDialog>
  );
}
