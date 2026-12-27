import { CheckCircle2, WalletCards, ChevronDown } from "lucide-react";
import { field } from "./dialog";
import { ars, inputMinor, dateLabel } from "./api";
import type {
  ReceiptDebtDraft,
  VencimientoPorPlazo,
} from "./receipt-debt-rules";
import { SelectorFecha } from "../selector-fecha";
export function ReceiptDebtFields({
  value,
  estimated,
  pendingEstimate,
  registered,
  reparto,
  angosto = false,
  onChange,
}: {
  value: ReceiptDebtDraft;
  estimated: string;
  pendingEstimate?: string;
  registered?: boolean;
  /** Un vencimiento por plazo de los productos (SISTEMA-204). */
  reparto?: VencimientoPorPlazo[];
  /** En el panel de Inventario: los campos, uno abajo del otro (SISTEMA-211). */
  angosto?: boolean;
  onChange: (value: ReceiptDebtDraft) => void;
}) {
  if (registered)
    return (
      <p className="mt-4 flex items-center gap-2 text-xs text-slate-500">
        <CheckCircle2 size={15} className="text-teal-600" />
        Deuda ya registrada · Esta recepción no generará otra.
      </p>
    );
  const vence = reparto?.[0]?.dueOn ?? value.dueOn;
  let amount: string | undefined;
  const provisional = pendingEstimate !== undefined;
  const suggested = pendingEstimate ?? estimated;
  try {
    amount = ars(inputMinor(value.amount ?? suggested));
  } catch {
    /* Esperar cantidades válidas. */
  }
  return (
    <section className="mt-4 border-t border-slate-100 pt-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-600">
          <input
            type="checkbox"
            className="accent-teal-600"
            checked={value.enabled}
            onChange={(e) => onChange({ ...value, enabled: e.target.checked })}
          />
          <WalletCards size={15} className="text-teal-600" />
          Registrar deuda de esta entrega
        </label>
        {value.enabled && (
          <span className="text-xs text-slate-500">
            {amount ? (
              <>
                <strong className="text-teal-700">{amount}</strong>
                {provisional && value.amount === undefined
                  ? " estimados"
                  : ""}{" "}
                ·{" "}
                {reparto && reparto.length > 1
                  ? `Vence en ${reparto.length} fechas`
                  : vence
                    ? `Vence ${dateLabel(vence)}`
                    : "Sin vencimiento"}
              </>
            ) : (
              "Se calcula al indicar las cantidades recibidas"
            )}
          </span>
        )}
      </div>
      {value.enabled && reparto && reparto.length > 1 && (
        <ul
          aria-label="Vencimientos según el plazo de cada producto"
          className="mt-2 flex flex-wrap gap-2 text-xs text-slate-600"
        >
          {reparto.map((v) => (
            <li
              key={v.dueOn}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 tabular-nums"
            >
              <strong className="text-slate-800">{ars(v.amountMinor)}</strong>{" "}
              vence {dateLabel(v.dueOn)}
            </li>
          ))}
        </ul>
      )}
      {value.enabled && (
        <details className="mt-2 text-xs">
          <summary className="flex w-fit cursor-pointer list-none items-center gap-1 text-teal-700">
            <ChevronDown size={13} />
            Ajustar importe o vencimiento
          </summary>
          <div
            className={`mt-2 grid max-w-xl gap-3 rounded-lg bg-slate-50 p-3 ${angosto ? "" : "sm:grid-cols-2"}`}
          >
            <label className="text-slate-500">
              Importe a pagar (ARS)
              <input
                className={`${field} mt-1`}
                inputMode="decimal"
                placeholder="Según cantidades recibidas"
                value={value.amount ?? suggested}
                onChange={(e) => onChange({ ...value, amount: e.target.value })}
              />
            </label>
            {value.desde && (
              <label
                className={`flex cursor-pointer items-center gap-2 text-slate-600 ${angosto ? "" : "sm:order-first sm:col-span-2"}`}
              >
                <input
                  type="checkbox"
                  className="accent-teal-600"
                  checked={!value.unaFecha}
                  onChange={(e) =>
                    onChange({ ...value, unaFecha: !e.target.checked })
                  }
                />
                Usar el plazo de cada producto
              </label>
            )}
            {(!value.desde || value.unaFecha) && (
              <div className="text-slate-500">
                Vencimiento (opcional)
                <div className="mt-1">
                  <SelectorFecha
                    compact
                    label="Vencimiento de la deuda"
                    vacio="Sin vencimiento"
                    value={value.dueOn}
                    onChange={(dueOn) => onChange({ ...value, dueOn })}
                  />
                </div>
              </div>
            )}
            <p
              className={`text-[11px] text-slate-400 ${angosto ? "" : "sm:col-span-2"}`}
            >
              {provisional &&
                value.amount === undefined &&
                "Estimado de lo pendiente. Se recalcula al indicar las cantidades recibidas. "}
              No mueve Caja. Desmarcá si ya está pagada o la deuda ya fue
              registrada.
            </p>
          </div>
        </details>
      )}
    </section>
  );
}
