import { useState, type ReactElement, type ReactNode } from "react";
import { Percent } from "lucide-react";

import type { AlicuotaIva } from "./lib/api";
import {
  ALICUOTAS_CON_IVA,
  ayudaDelIva,
  centavosATexto,
  importeACentavos,
  margenSobreCosto,
  porcentajeABps,
  precioDesdeMargen,
} from "./lib/costo-producto";
import { ProductFilterSelect } from "./product-filter-select";

// Costo, margen sobre costo e IVA del producto (SISTEMA-132, traído de DRO-17
// y DRO-31 de la droguería). El costo es el de la última compra en la
// sucursal; sin compras se carga a mano. Escribir el margen calcula el precio.

const pesos = (minor: bigint | string) =>
  new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS" }).format(
    Number(minor) / 100,
  );

const campo =
  "mt-1 h-10 w-full rounded-md border border-slate-300 px-3 text-sm font-normal text-slate-800 placeholder:text-slate-400 disabled:bg-slate-50 disabled:text-slate-600";

/** Etiqueta arriba, la caja y una ayuda chica debajo, como "Precio de venta". */
function Campo({
  titulo,
  ayuda,
  children,
}: {
  titulo: string;
  ayuda?: ReactNode;
  children: ReactNode;
}): ReactElement {
  return (
    <div className="min-w-0 text-xs font-semibold text-slate-600">
      <span className="block">{titulo}</span>
      {children}
      {ayuda && (
        <span className="mt-1 block text-[11px] font-normal text-slate-500">
          {ayuda}
        </span>
      )}
    </div>
  );
}

function Numero({
  titulo,
  value,
  onChange,
  onBlur,
  disabled = false,
  porcentaje = false,
  placeholder,
}: {
  titulo: string;
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  disabled?: boolean;
  /** "%" al final; si no, "$" adelante. */
  porcentaje?: boolean;
  placeholder?: string;
}): ReactElement {
  return (
    <span className="relative block">
      {!porcentaje && (
        <span
          aria-hidden
          className="pointer-events-none absolute left-3 top-1/2 mt-0.5 -translate-y-1/2 text-sm font-medium text-slate-500"
        >
          $
        </span>
      )}
      <input
        type="number"
        step="any"
        inputMode="decimal"
        aria-label={titulo}
        disabled={disabled}
        value={value}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
        onBlur={onBlur}
        className={`${campo} ${porcentaje ? "pr-8" : "pl-7"}`}
      />
      {porcentaje && (
        <span
          aria-hidden
          className="pointer-events-none absolute right-3 top-1/2 mt-0.5 -translate-y-1/2 text-sm font-medium text-slate-500"
        >
          %
        </span>
      )}
    </span>
  );
}

const sinComa = (texto: string | null) => texto?.replace(",", ".") ?? "";

/** Costo (última compra o a mano) y margen sobre costo. */
export function ProductoCosto({
  precioMinor,
  costoUltimaCompra,
  costoManual,
  onCostoManual,
  onPrecio,
  margenEditable,
  deshabilitado = false,
}: {
  /** Precio de venta vigente en el formulario, en centavos; null si falta. */
  precioMinor: bigint | null;
  /** Costo de la última compra en la sucursal; null si no hay compras. */
  costoUltimaCompra: string | null;
  costoManual: string;
  onCostoManual: (value: string) => void;
  /** Escribir el margen pone este precio (texto del campo "8440.5"). */
  onPrecio: (value: string) => void;
  /** Con el precio calculado (fraccionar) el margen sólo se lee. */
  margenEditable: boolean;
  deshabilitado?: boolean;
}): ReactElement {
  // Margen mientras se escribe; al salir del campo vuelve a calcularse.
  const [margenTipeado, setMargenTipeado] = useState<string | null>(null);
  const costoMinor =
    costoUltimaCompra !== null
      ? BigInt(costoUltimaCompra)
      : importeACentavos(costoManual);
  const conCosto = costoMinor !== null && costoMinor > 0n;
  const margenVisto =
    margenTipeado ??
    (precioMinor !== null
      ? sinComa(margenSobreCosto(precioMinor, costoMinor))
      : "");
  const cambiarMargen = (value: string) => {
    setMargenTipeado(value);
    const bps = porcentajeABps(value);
    if (!conCosto || bps === null) return;
    onPrecio(centavosATexto(precioDesdeMargen(costoMinor, bps)));
  };
  return (
    <>
      <Campo
        titulo="Costo"
        ayuda={
          costoUltimaCompra !== null
            ? "Última compra"
            : "Sin compras: a mano o vacío"
        }
      >
        {costoUltimaCompra !== null ? (
          <span className="mt-1 flex h-10 w-full items-center rounded-md border border-slate-200 bg-slate-50 px-3 text-sm font-semibold text-slate-700">
            {pesos(costoUltimaCompra)}
          </span>
        ) : (
          <Numero
            titulo="Costo"
            value={costoManual}
            onChange={onCostoManual}
            disabled={deshabilitado}
            placeholder="Sin costo"
          />
        )}
      </Campo>
      <Campo
        titulo="Margen sobre costo"
        ayuda={
          !conCosto
            ? "Falta el costo"
            : margenEditable
              ? "Cambiarlo calcula el precio"
              : "Con el precio fraccionado sólo se lee"
        }
      >
        <Numero
          titulo="Margen sobre costo"
          porcentaje
          value={conCosto ? margenVisto : ""}
          onChange={cambiarMargen}
          onBlur={() => setMargenTipeado(null)}
          disabled={deshabilitado || !conCosto || !margenEditable}
          placeholder="—"
        />
      </Campo>
    </>
  );
}

/** Con IVA (21 % o 10,5 %) o Sin IVA (exento), en un mismo renglón. */
export function ProductoIva({
  iva,
  onIva,
  deshabilitado = false,
}: {
  iva: AlicuotaIva;
  onIva: (iva: AlicuotaIva) => void;
  deshabilitado?: boolean;
}): ReactElement {
  return (
    <div className="mt-0 block min-w-0 text-xs font-semibold text-slate-600">
      <span className="block" id="iva-del-producto">
        IVA
      </span>
      <div className="mt-1 flex items-center gap-2">
        <div
          role="group"
          aria-labelledby="iva-del-producto"
          className="inline-flex h-10 shrink-0 items-center gap-0.5 rounded-md border border-slate-300 bg-slate-50 p-0.5"
        >
          {(
            [
              ["con", "Con IVA"],
              ["sin", "Sin IVA"],
            ] as const
          ).map(([id, texto]) => {
            const activo = (iva === "EXENTO") === (id === "sin");
            return (
              <button
                key={id}
                type="button"
                disabled={deshabilitado}
                aria-pressed={activo}
                onClick={() =>
                  onIva(
                    id === "sin" ? "EXENTO" : iva === "EXENTO" ? "IVA_21" : iva,
                  )
                }
                className={`h-full whitespace-nowrap rounded px-2.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 disabled:opacity-50 ${activo ? "bg-white text-teal-900 shadow-sm ring-1 ring-teal-500" : "text-slate-600 hover:bg-white/70"}`}
              >
                {texto}
              </button>
            );
          })}
        </div>
        {iva !== "EXENTO" && (
          <div className="min-w-0 flex-1">
            <ProductFilterSelect
              label="Alícuota del IVA"
              value={iva}
              compact
              disabled={deshabilitado}
              icon={<Percent size={16} />}
              options={ALICUOTAS_CON_IVA}
              onChange={(value) => onIva(value as AlicuotaIva)}
            />
          </div>
        )}
      </div>
      <span className="mt-1 block text-[11px] font-normal text-slate-500">
        {ayudaDelIva(iva)}
      </span>
    </div>
  );
}
