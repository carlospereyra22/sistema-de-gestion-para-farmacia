import type { ReactNode } from "react";
import { Boxes, Check, Pencil, Sparkles } from "lucide-react";
import type { MedicineReference } from "./lib/api";
import {
  pesosDeCentavos,
  textoDelBlister,
  type ArmadoDeCaja,
} from "./lib/purchase-bulk-products";

/** Cómo viene armada la caja, como lo muestra la revisión. */
export type ArmadoEnPantalla = {
  /** null: lo escrito no sirve o falta. */
  armado: ArmadoDeCaja | null;
  unidades: number | null;
  /** De dónde salió: reglas, IA o lo corrigió el usuario. */
  como: "reglas" | "ia" | "escrito" | undefined;
  blisteresTexto: string;
  porBlisterTexto: string;
};

export type BlisterEnPantalla = {
  blisteres: number;
  sinRecargo: number;
  texto: string;
  recargo: number | null;
  queda: number | null;
};

/** Campo de importe o número de la revisión. */
export const campoRevision =
  "h-9 rounded-lg border bg-white px-3 text-right text-sm text-slate-800 tabular-nums transition-colors focus:outline-2 focus:outline-teal-600 disabled:opacity-60";

/**
 * Un importe con "$" adentro del campo y, si se pide, el lápiz que avisa que
 * se puede cambiar (rediseño SISTEMA-158).
 */
export function CampoDePesos({
  ariaLabel,
  value,
  onChange,
  mal,
  disabled,
  placeholder,
  lapiz = false,
  ancho = "w-32",
}: {
  ariaLabel: string;
  value: string;
  onChange: (texto: string) => void;
  mal: boolean;
  disabled: boolean;
  placeholder?: string;
  lapiz?: boolean;
  ancho?: string;
}) {
  return (
    <span className="relative inline-block">
      <span className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-slate-400">
        $
      </span>
      <input
        aria-label={ariaLabel}
        inputMode="decimal"
        disabled={disabled}
        placeholder={placeholder}
        className={`${campoRevision} ${ancho} pl-6 ${lapiz ? "pr-8" : ""} ${mal ? "border-red-400" : "border-slate-300"}`}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      {lapiz && (
        <Pencil
          size={14}
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-slate-400"
        />
      )}
    </span>
  );
}

/** Botón de ícono de la columna Acciones, con su nombre al pasar el mouse. */
export function BotonDeAccion({
  etiqueta,
  ayuda,
  onClick,
  disabled,
  tono = "normal",
  children,
}: {
  etiqueta: string;
  ayuda: string;
  onClick: () => void;
  disabled?: boolean;
  tono?: "normal" | "principal" | "peligro";
  children: ReactNode;
}) {
  const estilo = {
    normal:
      "border-slate-200 bg-white text-teal-700 hover:border-teal-300 hover:bg-teal-50",
    principal: "border-teal-700 bg-teal-700 text-white hover:bg-teal-800",
    peligro:
      "border-rose-200 bg-white text-rose-600 hover:border-rose-300 hover:bg-rose-50",
  }[tono];
  return (
    <button
      type="button"
      aria-label={etiqueta}
      title={ayuda}
      disabled={disabled}
      onClick={onClick}
      className={`grid size-9 shrink-0 place-items-center rounded-lg border transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${estilo}`}
    >
      {children}
    </button>
  );
}

/**
 * El medicamento de la base sugerido para un renglón (SISTEMA-157): qué es y
 * si se vende también por blíster. Las acciones van en su columna y el
 * armado de la caja en Presentación (rediseño SISTEMA-158).
 */
export function SugerenciaDeLaBase({
  rowNumber,
  referencia,
  como,
  tieneArmado,
  conBlister,
  onConBlister,
  ocupado,
}: {
  rowNumber: number;
  referencia: MedicineReference & { priceMinor: number };
  como: "reglas" | "ia";
  tieneArmado: boolean;
  conBlister: boolean;
  onConBlister: (si: boolean) => void;
  ocupado: boolean;
}) {
  return (
    <div className="grid gap-1.5 rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2 text-sm">
      <span className="inline-flex w-fit items-center gap-1.5 rounded-md bg-amber-100/80 px-2 py-0.5 text-xs font-medium whitespace-nowrap text-amber-800">
        <Sparkles size={13} aria-hidden="true" />
        {como === "ia" ? "Sugerido con IA, de la base" : "Sugerido de la base"}
      </span>
      <span className="leading-snug">
        <strong className="font-semibold text-slate-900">
          {referencia.name} {referencia.presentation}
        </strong>
        {referencia.laboratory && (
          <span className="text-slate-500"> · {referencia.laboratory}</span>
        )}
      </span>
      {tieneArmado && (
        <label className="inline-flex w-fit cursor-pointer items-center gap-2 text-slate-700">
          <input
            type="checkbox"
            className="size-4 accent-teal-700"
            aria-label={`Vender también por blíster el renglón ${rowNumber}`}
            disabled={ocupado}
            checked={conBlister}
            onChange={(e) => onConBlister(e.target.checked)}
          />
          Vender también por blíster
        </label>
      )}
    </div>
  );
}

/**
 * La columna Presentación (SISTEMA-158): cómo viene la caja y, si se vende
 * por blíster, lo que sale el blíster. Se corrige ahí mismo.
 */
export function PresentacionDeLaCaja({
  rowNumber,
  armado,
  conBlister,
  editando,
  onCorregir,
  onListo,
  onArmado,
  blister,
  onPrecioBlister,
  ocupado,
}: {
  rowNumber: number;
  armado: ArmadoEnPantalla;
  conBlister: boolean;
  editando: boolean;
  onCorregir: () => void;
  onListo: () => void;
  onArmado: (blisteres: string, porBlister: string) => void;
  blister: BlisterEnPantalla | undefined;
  onPrecioBlister: (texto: string) => void;
  ocupado: boolean;
}) {
  // Leído y sin corregir: se muestra como texto, con el lápiz.
  const leido = !editando ? armado.armado : null;
  return (
    <div className="grid gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm shadow-sm">
      {leido ? (
        <div className="flex items-start justify-between gap-2">
          <div className="grid min-w-0 gap-0.5 leading-tight">
            <span className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
              <Boxes size={14} aria-hidden="true" />
              Caja
            </span>
            <span className="font-semibold whitespace-nowrap text-slate-900 tabular-nums">
              {leido.blisteres} × {leido.porBlister} blísteres
            </span>
            <span className="text-xs whitespace-nowrap text-slate-500 tabular-nums">
              {leido.total} unidades ·{" "}
              <span
                className={
                  armado.como === "ia" ? "text-amber-700" : "text-emerald-700"
                }
              >
                {armado.como === "ia"
                  ? "con IA, revisalo"
                  : armado.como === "escrito"
                    ? "corregido a mano"
                    : "de la factura"}
              </span>
            </span>
          </div>
          <button
            type="button"
            aria-label={`Corregir cómo viene la caja del renglón ${rowNumber}`}
            title="Corregir"
            disabled={ocupado}
            onClick={onCorregir}
            className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-teal-700 disabled:opacity-50"
          >
            <Pencil size={14} aria-hidden="true" />
          </button>
        </div>
      ) : (
        <div className="grid gap-1">
          <span className="text-xs font-medium text-slate-500">
            Blísteres × unidades
          </span>
          <div className="flex items-center gap-1 whitespace-nowrap tabular-nums">
            <input
              aria-label={`Cuántos blísteres trae la caja del renglón ${rowNumber}`}
              inputMode="numeric"
              disabled={ocupado}
              className={`h-8 w-10 rounded-lg border bg-white text-center text-sm font-semibold text-slate-800 focus:outline-2 focus:outline-teal-600 ${armado.armado ? "border-slate-300" : "border-red-400"}`}
              value={armado.blisteresTexto}
              onChange={(e) => onArmado(e.target.value, armado.porBlisterTexto)}
            />
            <span className="text-slate-400">×</span>
            <input
              aria-label={`Cuántas unidades trae cada blíster del renglón ${rowNumber}`}
              inputMode="numeric"
              disabled={ocupado}
              className={`h-8 w-10 rounded-lg border bg-white text-center text-sm font-semibold text-slate-800 focus:outline-2 focus:outline-teal-600 ${armado.armado ? "border-slate-300" : "border-red-400"}`}
              value={armado.porBlisterTexto}
              onChange={(e) => onArmado(armado.blisteresTexto, e.target.value)}
            />
            {armado.unidades ? (
              <span className="whitespace-nowrap text-slate-500">
                = {armado.unidades}
              </span>
            ) : null}
            {editando && (
              <button
                type="button"
                aria-label={`Listo, guardar cómo viene la caja del renglón ${rowNumber}`}
                title="Listo"
                disabled={ocupado || !armado.armado}
                onClick={onListo}
                className="ml-auto grid size-7 shrink-0 place-items-center rounded-md border border-teal-600 bg-white text-teal-700 hover:bg-teal-50 disabled:border-slate-200 disabled:text-slate-300"
              >
                <Check size={14} aria-hidden="true" />
              </button>
            )}
          </div>
          {!armado.armado && (
            <span role="alert" className="text-xs text-red-700">
              {armado.unidades
                ? `Tiene que dar ${armado.unidades} en total.`
                : "Completá los dos números."}
            </span>
          )}
        </div>
      )}
      {conBlister && blister && (
        <div className="grid gap-1 border-t border-slate-100 pt-1.5">
          <label className="flex items-center justify-between gap-2">
            <span className="text-slate-600">Blíster</span>
            <CampoDePesos
              ariaLabel={`Precio del blíster del renglón ${rowNumber}`}
              value={blister.texto}
              onChange={onPrecioBlister}
              mal={blister.recargo === null}
              disabled={ocupado}
              ancho="w-28"
            />
          </label>
          <span className="text-right text-xs text-slate-500 tabular-nums">
            {textoDelBlister(blister)}
          </span>
          {blister.recargo === null && (
            <span role="alert" className="text-xs text-red-700">
              No puede salir menos que la caja ÷ {blister.blisteres} (
              {pesosDeCentavos(blister.sinRecargo)}).
            </span>
          )}
        </div>
      )}
    </div>
  );
}
