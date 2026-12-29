import { useState, type ReactElement } from "react";
import { Percent } from "lucide-react";

import { Campo, Numero } from "./campos-de-precio";
import type { AlicuotaIva } from "@gestion/fiscal";
import {
  ALICUOTAS_CON_IVA,
  ayudaDelIva,
  centavosATexto,
  importeACentavos,
  margenSobreCosto,
  porcentajeABps,
  precioDesdeMargen,
  type CostoVigente,
} from "./lib/costo-producto";
import { ProductFilterSelect } from "./product-filter-select";

// Costo, margen sobre costo e IVA del producto (SISTEMA-132, traído de DRO-17
// y DRO-31 de la droguería). El costo es el de la última compra en la sucursal
// o el que se escribe acá, el más nuevo (SISTEMA-222). Escribir el margen
// calcula el precio.

const pesos = (minor: bigint | string) =>
  new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS" }).format(
    Number(minor) / 100,
  );

const sinComa = (texto: string | null) => texto?.replace(",", ".") ?? "";

/** Qué costo se está viendo y, si es a mano, a cuál vuelve al borrarlo. */
function ayudaDelCosto(
  costo: string,
  vigente: CostoVigente | null,
  compra: string | null,
) {
  const minor = importeACentavos(costo);
  if (minor === null)
    return compra === null
      ? "Sin compras: a mano o vacío"
      : `Vacío: vale la última compra, ${pesos(compra)}`;
  if (vigente?.origen === "COMPRA" && BigInt(vigente.minor) === minor)
    return "Última compra";
  return compra === null ? "A mano" : `A mano · Última compra ${pesos(compra)}`;
}

/** Costo (última compra o a mano) y margen sobre costo. */
export function ProductoCosto({
  precioMinor,
  costo,
  onCosto,
  vigente,
  costoUltimaCompra,
  onPrecio,
  margenEditable,
  deshabilitado = false,
}: {
  /** Precio de venta vigente en el formulario, en centavos; null si falta. */
  precioMinor: bigint | null;
  /** Lo que se ve en el campo: el vigente o lo que se está escribiendo. */
  costo: string;
  onCosto: (value: string) => void;
  /** El guardado que vale hoy. */
  vigente: CostoVigente | null;
  /** Costo de la última compra en la sucursal; null si no hay compras. */
  costoUltimaCompra: string | null;
  /** Escribir el margen pone este precio (texto del campo "8440.5"). */
  onPrecio: (value: string) => void;
  /** Con el precio calculado (fraccionar) el margen sólo se lee. */
  margenEditable: boolean;
  deshabilitado?: boolean;
}): ReactElement {
  // Margen mientras se escribe; al salir del campo vuelve a calcularse.
  const [margenTipeado, setMargenTipeado] = useState<string | null>(null);
  const costoMinor =
    importeACentavos(costo) ??
    (!costo.trim() && costoUltimaCompra !== null
      ? BigInt(costoUltimaCompra)
      : null);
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
        ayuda={ayudaDelCosto(costo, vigente, costoUltimaCompra)}
      >
        <Numero
          titulo="Costo"
          value={costo}
          onChange={onCosto}
          disabled={deshabilitado}
          placeholder="Sin costo"
        />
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
