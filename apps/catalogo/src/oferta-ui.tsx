import { BadgePercent } from "lucide-react";

import type { OfertaDelProducto } from "./lib/api";
import { pesos } from "./lib/carrito";
import { cortaParaTarjeta } from "./lib/oferta-corta";

/** Píldora de la oferta: corta y con ícono ("-15%", "3x2", "Llevando 2: -5%"). */
export function PildoraOferta({
  oferta,
  chica = false,
  solida = false,
}: {
  oferta: Pick<OfertaDelProducto, "corta">;
  chica?: boolean;
  /** Grande y con el color pleno de las ofertas (SISTEMA-189). */
  solida?: boolean;
}) {
  if (solida)
    return (
      <span className="inline-flex max-w-full items-center rounded-full bg-oferta-600 px-2.5 py-1 text-[15px] font-extrabold leading-tight tracking-tight text-white shadow-sm sm:text-lg">
        <span className="min-w-0 truncate">
          {cortaParaTarjeta(oferta.corta)}
        </span>
      </span>
    );
  return (
    <span
      className={`inline-flex max-w-full items-center gap-1 rounded-2xl text-left leading-tight bg-oferta-100 font-bold text-oferta-700 shadow-sm ring-1 ring-oferta-200 ${
        chica ? "px-2 py-0.5 text-[11px]" : "px-2.5 py-1 text-xs"
      }`}
    >
      <BadgePercent size={chica ? 13 : 15} className="shrink-0" aria-hidden />
      {chica ? (
        <span className="min-w-0 truncate">
          {cortaParaTarjeta(oferta.corta)}
        </span>
      ) : (
        <span className="min-w-0 break-words">{oferta.corta}</span>
      )}
    </span>
  );
}

/**
 * Precio con la oferta: si vale desde 1 unidad, el de lista tachado y el
 * nuevo; si es por cantidad, cuánto sale cada una llevando esa cantidad.
 */
export function PrecioConOferta({
  priceMinor,
  oferta,
  grande = false,
  enLinea = false,
}: {
  priceMinor: string | null;
  oferta: OfertaDelProducto | undefined;
  grande?: boolean;
  /** El precio nuevo y, al lado, el de antes tachado (SISTEMA-189). */
  enLinea?: boolean;
}) {
  if (priceMinor === null) return null;
  if (enLinea && oferta?.precioOfertaMinor)
    return (
      <p className="flex flex-wrap items-baseline justify-center gap-x-1.5 leading-tight tabular-nums">
        <span className="text-lg font-semibold text-oferta-700">
          {pesos(oferta.precioOfertaMinor)}
        </span>
        <span className="text-xs text-slate-500 line-through">
          {pesos(priceMinor)}
        </span>
      </p>
    );
  const tamano = grande ? "text-3xl" : "text-lg";
  if (oferta?.precioOfertaMinor)
    return (
      <div className="leading-tight">
        <p
          className={`text-slate-400 line-through ${grande ? "text-base" : "text-xs"}`}
        >
          {pesos(priceMinor)}
        </p>
        <p className={`${tamano} font-bold tabular-nums text-oferta-700`}>
          {pesos(oferta.precioOfertaMinor)}
        </p>
      </div>
    );
  return (
    <div className="leading-tight">
      <p className={`${tamano} font-bold tabular-nums text-slate-900`}>
        {pesos(priceMinor)}
      </p>
      {oferta?.porCantidad && grande ? (
        <p className="text-sm font-semibold text-oferta-700">
          Llevando {oferta.porCantidad.cantidad}:{" "}
          {pesos(oferta.porCantidad.precioUnitarioMinor)} c/u
        </p>
      ) : oferta?.porCantidad ? (
        // En la tarjeta, dos líneas fijas: en el celular el "c/u" quedaba
        // solo en otro renglón (SISTEMA-133).
        <p className="mt-0.5 text-xs font-semibold leading-snug text-oferta-700">
          <span className="block text-[11px] font-medium">
            Llevando {oferta.porCantidad.cantidad}
          </span>
          <span className="block tabular-nums">
            {pesos(oferta.porCantidad.precioUnitarioMinor)} c/u
          </span>
        </p>
      ) : null}
    </div>
  );
}
