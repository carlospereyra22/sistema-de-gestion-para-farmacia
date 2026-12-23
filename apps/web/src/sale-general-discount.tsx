import { useEffect, useRef, useState } from "react";
import { discountDraft, parseDiscountDraft } from "./lib/discount-editor";
import { useEnPantalla } from "./lib/en-pantalla";
import { amountTypingSuffix, formatAmountTyping } from "./lib/amount-typing";

// "1.000,50" con puntos de miles; vacío si no hay descuento.
const amountText = (minor: number) =>
  minor ? formatAmountTyping(discountDraft(minor)) : "";
import {
  descuentoAlAbrir,
  percentToDiscountMinor,
  type DescuentoEscrito,
} from "./lib/sale-discount-percent";

import {
  MAXIMO_AUMENTO_CENTESIMOS,
  type SignoDeAjuste,
} from "./lib/product-discount";

type Mode = "percent" | "amount";

const money = (minor: number) =>
  new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS" }).format(
    minor / 100,
  );

// El backend recibe siempre un importe: el porcentaje se convierte antes de aplicar.
// Se aplica mientras se escribe; un texto inválido espera y se corrige al salir.
export function SaleGeneralDiscount({
  subtotalMinor,
  discountMinor,
  totalDiscountMinor,
  surchargeMinor = 0,
  totalSurchargeMinor = 0,
  puedeDescontar = true,
  puedeAumentar = true,
  disabled,
  onApply,
  onInvalid,
}: {
  subtotalMinor: number;
  discountMinor: number;
  totalDiscountMinor: number;
  /** Aumento general pedido (SISTEMA-184): no se informa en el ticket. */
  surchargeMinor?: number;
  totalSurchargeMinor?: number;
  puedeDescontar?: boolean;
  puedeAumentar?: boolean;
  disabled: boolean;
  /** Devuelve false si no se pudo aplicar (por ejemplo, por un pago cargado). */
  onApply: (minor: number, signo: SignoDeAjuste) => boolean | void;
  onInvalid: (message: string) => void;
}) {
  // Arranca en − (descuento); + aumenta el precio sólo en esta venta.
  const signoInicial: SignoDeAjuste = puedeDescontar ? "-" : "+";
  const [escrito, setEscrito] = useEnPantalla<DescuentoEscrito | undefined>(
    "venta.descuento-general",
    undefined,
  );
  const [alAbrir] = useState(() =>
    descuentoAlAbrir({
      escrito,
      subtotalMinor,
      descuentoMinor: discountMinor,
      aumentoMinor: surchargeMinor,
      signoInicial,
    }),
  );
  const [mode, setMode] = useState<Mode>(alAbrir.mode);
  const [draft, setDraft] = useState(alAbrir.draft);
  const [signo, setSigno] = useState<SignoDeAjuste>(alAbrir.signo);
  useEffect(
    () => setEscrito({ mode, draft, signo }),
    [mode, draft, signo, setEscrito],
  );
  const aplicado = signo === "-" ? discountMinor : surchargeMinor;
  const [editing, setEditing] = useState(false);
  const beforeEditing = useRef("");
  const cancelling = useRef(false);
  const target = (value: string, conSigno = signo) => {
    const next =
      mode === "percent"
        ? percentToDiscountMinor(
            value,
            subtotalMinor,
            conSigno === "+" ? MAXIMO_AUMENTO_CENTESIMOS : undefined,
          )
        : parseDiscountDraft(value);
    return next !== undefined && (conSigno === "+" || next <= subtotalMinor)
      ? next
      : undefined;
  };
  const cambiarSigno = (nuevo: SignoDeAjuste) => {
    if (nuevo === signo) return;
    // Lo escrito pasa de descuento a aumento (o al revés); si no vale, se borra.
    const next = target(draft, nuevo);
    if (next === undefined) setDraft("");
    if (onApply(next ?? 0, nuevo) !== false) setSigno(nuevo);
  };
  useEffect(() => {
    if (editing) return;
    if (mode === "amount") setDraft(amountText(aplicado));
    else if (!aplicado) setDraft("");
  }, [aplicado, mode, editing]);
  // Carrito vacío: la próxima venta vuelve a arrancar en descuento.
  useEffect(() => {
    if (!subtotalMinor) setSigno(signoInicial);
  }, [subtotalMinor, signoInicial]);
  // En % también se recalcula si cambia el subtotal (se agregan o quitan productos).
  useEffect(() => {
    const next = target(draft);
    if (next !== undefined && next !== aplicado) onApply(next, signo);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft, mode, subtotalMinor]);
  const nombre = signo === "-" ? "Descuento" : "Aumento";
  return (
    <div className="sale-general-discount">
      <p
        className="text-xs font-semibold text-slate-700"
        title={
          signo === "+"
            ? "Sólo en esta venta. El ticket muestra los precios finales, sin informar el aumento."
            : undefined
        }
      >
        {nombre} general
      </p>
      {/* Pie angosto: el total va abajo, para que Cobrar siga al lado. */}
      <div className="mt-1.5 flex items-center gap-1.5 @max-[39rem]/pie:flex-col @max-[39rem]/pie:items-start @max-[39rem]/pie:gap-1">
        <div className="flex items-center gap-1.5">
          <div className="sale-general-discount-field flex h-9 w-[118px] items-center rounded-lg border border-slate-200 bg-white pr-2 text-sm tabular-nums focus-within:border-marca-550">
            {puedeDescontar && puedeAumentar ? (
              <button
                type="button"
                disabled={disabled}
                aria-label={
                  signo === "-"
                    ? "Descuento general; cambiar a aumento"
                    : "Aumento general; cambiar a descuento"
                }
                title={
                  signo === "-"
                    ? "Descuento. Tocá para aumentar el precio"
                    : "Aumento. Tocá para hacer un descuento"
                }
                // Sin sacar el foco del importe mientras se escribe.
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => cambiarSigno(signo === "-" ? "+" : "-")}
                className="sale-general-discount-sign"
              >
                {signo === "-" ? "−" : "+"}
              </button>
            ) : null}
            <input
              aria-label={
                mode === "percent"
                  ? `Porcentaje de ${nombre.toLowerCase()} general`
                  : `Importe de ${nombre.toLowerCase()} general`
              }
              type="text"
              inputMode="decimal"
              disabled={disabled}
              value={draft}
              placeholder={mode === "amount" ? "0,00" : "0"}
              onFocus={(event) => {
                beforeEditing.current = draft;
                setEditing(true);
                event.currentTarget.select();
              }}
              onBlur={() => {
                setEditing(false);
                if (cancelling.current) {
                  cancelling.current = false;
                  return;
                }
                if (target(draft) !== undefined) return;
                onInvalid(
                  mode === "percent"
                    ? `Indicá un porcentaje entre 0 y ${signo === "+" ? 1000 : 100}.`
                    : signo === "+"
                      ? "Indicá un aumento válido."
                      : "Indicá un descuento válido que no supere el subtotal.",
                );
                setDraft(beforeEditing.current);
              }}
              onChange={(event) =>
                setDraft(
                  mode === "amount"
                    ? formatAmountTyping(event.target.value)
                    : event.target.value,
                )
              }
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.ctrlKey) {
                  event.preventDefault();
                  event.stopPropagation();
                  event.currentTarget.blur();
                }
                // Escape vuelve al valor que había antes de editar.
                if (event.key === "Escape") {
                  event.preventDefault();
                  event.stopPropagation();
                  cancelling.current = true;
                  setDraft(beforeEditing.current);
                  setEditing(false);
                  event.currentTarget.blur();
                }
              }}
              className="min-w-0 flex-1 bg-transparent pl-1.5 text-right outline-none disabled:opacity-50"
            />
            {mode === "amount" && (
              <span aria-hidden className="text-slate-300">
                {amountTypingSuffix(draft)}
              </span>
            )}
          </div>
          <div
            role="group"
            aria-label={`Tipo de ${nombre.toLowerCase()}`}
            className="flex h-9 rounded-lg bg-slate-100 p-0.5"
          >
            {(
              [
                ["percent", "%"],
                ["amount", "$"],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={mode === value}
                aria-label={
                  value === "percent"
                    ? `${nombre} en porcentaje`
                    : `${nombre} en pesos`
                }
                disabled={disabled}
                onClick={() => {
                  setMode(value);
                  setDraft(value === "amount" ? amountText(aplicado) : "");
                }}
                className={`w-7 rounded-md text-sm font-semibold ${mode === value ? "bg-white text-teal-800 shadow-sm" : "text-slate-500"}`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        {totalDiscountMinor > 0 ? (
          <span
            aria-live="polite"
            className="ml-1 whitespace-nowrap text-sm @max-[39rem]/pie:ml-0 @max-[39rem]/pie:text-xs font-semibold tabular-nums text-teal-700"
            title="Descuento total de la venta (general y por producto)"
          >
            <span className="font-normal text-slate-500">Total </span>−
            {money(totalDiscountMinor)}
          </span>
        ) : null}
        {totalSurchargeMinor > 0 ? (
          <span
            aria-live="polite"
            className="ml-1 whitespace-nowrap text-sm @max-[39rem]/pie:ml-0 @max-[39rem]/pie:text-xs font-semibold tabular-nums text-amber-700"
            title="Aumento total de la venta (general y por producto). No sale en el ticket."
          >
            <span className="font-normal text-slate-500">Total </span>+
            {money(totalSurchargeMinor)}
          </span>
        ) : null}
      </div>
    </div>
  );
}
