import { useState, type ReactElement } from "react";
import { Lock, LockOpen } from "lucide-react";

import { Campo, Numero } from "./campos-de-precio";
import {
  aumentoABps,
  aumentoSobrePvp,
  precioDesdeAumento,
} from "./lib/aumento-pvp";
import { centavosATexto, importeACentavos } from "./lib/costo-producto";

// Precio de venta de un producto vinculado (SISTEMA-205, pedido del usuario).
// Si es distinto del PVP, un renglón debajo muestra el PVP y cuánto se le
// aumentó; el % y el precio son dos formas de escribir lo mismo.

const pesos = (minor: bigint) =>
  new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS" }).format(
    Number(minor) / 100,
  );

export function PrecioConPvp({
  pvpMinor,
  precio,
  onPrecio,
  fijo,
  onFijo,
  sinActualizacion,
}: {
  pvpMinor: bigint;
  /** Texto del campo Precio de venta ("8440.5"). */
  precio: string;
  onPrecio: (value: string) => void;
  /** Precio fijo: el PVP cambia y el precio no. */
  fijo: boolean;
  onFijo: (fijo: boolean) => void;
  /** Su fuente ya no se puede consultar: el PVP no cambia solo (SISTEMA-165). */
  sinActualizacion: boolean;
}): ReactElement {
  // El % mientras se escribe; al salir del campo se vuelve a calcular.
  const [tipeado, setTipeado] = useState<string | null>(null);
  const calculado =
    aumentoSobrePvp(importeACentavos(precio), pvpMinor)?.replace(",", ".") ??
    "";
  // Mientras se escribe el % no se esconde: "0" es el principio de "0,5".
  const distinto = importeACentavos(precio) !== pvpMinor || tipeado !== null;
  const accion = fijo
    ? "Precio fijo: no cambia con el PVP. Tocá para que lo acompañe."
    : "El precio acompaña al PVP. Tocá para dejarlo fijo.";
  return (
    <Campo titulo="Precio de venta">
      <Numero
        titulo="Precio de venta"
        value={precio}
        onChange={onPrecio}
        placeholder="Ej. 9900"
        requerido
      />
      {distinto && (
        <div className="mt-1 flex items-center gap-1.5 font-normal text-slate-500">
          <span className="flex min-w-0 flex-1">
            <button
              type="button"
              title={
                sinActualizacion
                  ? "Poner este precio. No está en el padrón: este PVP no cambia solo."
                  : "Poner el precio del PVP"
              }
              onClick={() => {
                onPrecio(centavosATexto(pvpMinor));
                onFijo(false);
              }}
              className="min-h-7 truncate rounded tabular-nums hover:text-teal-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
            >
              PVP {pesos(pvpMinor)}
            </button>
          </span>
          {!sinActualizacion && (
            <button
              type="button"
              aria-pressed={fijo}
              aria-label={fijo ? "Precio fijo" : "Dejar el precio fijo"}
              title={accion}
              onClick={() => onFijo(!fijo)}
              className={`grid size-7 shrink-0 place-items-center rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 ${fijo ? "bg-teal-50 text-teal-800" : "text-slate-400 hover:bg-slate-100 hover:text-slate-600"}`}
            >
              {fijo ? <Lock size={14} /> : <LockOpen size={14} />}
            </button>
          )}
          <span aria-hidden>%</span>
          <input
            type="number"
            step="any"
            inputMode="decimal"
            aria-label="Aumento sobre el PVP, en porcentaje"
            title="Aumento sobre el PVP"
            value={tipeado ?? calculado}
            placeholder="0"
            onChange={(event) => {
              setTipeado(event.target.value);
              const bps = aumentoABps(event.target.value);
              if (bps !== null)
                onPrecio(centavosATexto(precioDesdeAumento(pvpMinor, bps)));
            }}
            onBlur={() => setTipeado(null)}
            className="h-7 w-20 shrink-0 rounded-md border border-slate-300 px-2 text-right text-xs font-semibold tabular-nums text-slate-800"
          />
        </div>
      )}
    </Campo>
  );
}
