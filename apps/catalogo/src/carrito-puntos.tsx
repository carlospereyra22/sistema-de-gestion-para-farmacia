import { useEffect, useState } from "react";
import { Gift } from "lucide-react";

import type { PuntosDelCarrito } from "./lib/api";
import { pesos } from "./lib/carrito";
import { textoPuntos } from "./lib/puntos";

/**
 * Puntos en el resumen del carrito (SISTEMA-129): cuántos va a sumar con esta
 * compra y, si tiene, cuántos quiere usar. Los usados quedan apartados en el
 * pedido y se descuentan cuando la farmacia lo cobra.
 */
export function CarritoPuntos({
  puntos,
  usar,
  onUsar,
}: {
  puntos: PuntosDelCarrito;
  usar: number;
  onUsar: (puntos: number) => void;
}) {
  const [texto, setTexto] = useState(usar ? String(usar) : "");
  useEffect(() => {
    setTexto(usar ? String(usar) : "");
  }, [usar]);
  const puedeUsar = puntos.maximo > 0;
  const aplicar = (valor: string) => {
    const numero = valor ? Number(valor) : 0;
    onUsar(Number.isInteger(numero) ? Math.min(numero, puntos.maximo) : 0);
  };
  return (
    <div className="flex flex-col gap-2 rounded-xl bg-teal-50/60 p-3 text-sm">
      <p className="flex items-center gap-2 font-semibold text-teal-900">
        <Gift size={16} aria-hidden className="shrink-0 text-teal-700" />
        {puntos.aSumar > 0
          ? `Con esta compra vas a sumar ${textoPuntos(puntos.aSumar)}`
          : "Esta compra todavía no suma puntos"}
      </p>
      {puntos.disponible > 0 ? (
        <>
          <p className="text-slate-600">
            Tenés {textoPuntos(puntos.disponible)}.{" "}
            {puedeUsar
              ? `Podés usar hasta ${textoPuntos(puntos.maximo)} (${pesos(
                  puntos.maximoMinor ??
                    BigInt(puntos.maximo) * BigInt(puntos.valorPuntoMinor),
                )}).`
              : puntos.minimo > puntos.disponible
                ? `Se usan desde ${textoPuntos(puntos.minimo)}.`
                : "En esta compra no se pueden usar."}
          </p>
          {puedeUsar ? (
            <div className="flex items-center gap-2">
              <label className="flex h-10 w-28 items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 tabular-nums focus-within:border-teal-500">
                <input
                  aria-label="Puntos a usar"
                  inputMode="numeric"
                  value={texto}
                  placeholder="0"
                  onChange={(event) =>
                    setTexto(event.target.value.replace(/\D/g, ""))
                  }
                  onBlur={() => aplicar(texto)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      aplicar(texto);
                    }
                  }}
                  className="min-w-0 flex-1 bg-transparent text-right outline-none"
                />
                <span aria-hidden className="text-xs text-slate-500">
                  pts
                </span>
              </label>
              {usar !== puntos.maximo ? (
                <button
                  type="button"
                  onClick={() => onUsar(puntos.maximo)}
                  className="h-10 rounded-xl px-3 font-semibold text-teal-700 hover:bg-teal-100"
                >
                  Usar todos
                </button>
              ) : null}
              {usar ? (
                <button
                  type="button"
                  onClick={() => onUsar(0)}
                  className="h-10 rounded-xl px-3 text-slate-600 hover:bg-slate-100"
                >
                  Quitar
                </button>
              ) : null}
            </div>
          ) : null}
          {puntos.error ? (
            <p role="alert" className="text-rose-700">
              {puntos.error}
            </p>
          ) : usar ? (
            <p className="text-xs text-slate-500">
              Quedan apartados en el pedido y se descuentan cuando la farmacia
              te lo cobra.
            </p>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
