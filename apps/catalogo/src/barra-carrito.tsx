import { ArrowRight, ShoppingBag } from "lucide-react";

import { BarraMinimo } from "./barra-minimo";
import type { PortadaCatalogo } from "./lib/api";
import { pesos } from "./lib/carrito";

/**
 * Carrito abajo a la derecha (SISTEMA-133): una tarjeta pegada al borde de abajo
 * (sin hueco por donde se vean productos) y no una franja de lado a lado. En
 * el celular va a todo el ancho, sobre la barra de navegación. Abre el
 * carrito lateral; el botón Carrito de arriba va a la página. La usan el
 * Catálogo y la lista de Productos (SISTEMA-133).
 *
 * Hasta 1536 px (monitores de 19" a 22", SISTEMA-139) es más compacta: 19 rem
 * de ancho (no pasa del hueco entre la grilla y Ofertas destacadas, de 18 rem)
 * y un botón más bajo. El chat sube según su alto (`alturaDelBoton`).
 */
export function BarraCarrito({
  portada,
  unidades,
  estimado,
  onAbrir,
}: {
  portada: PortadaCatalogo;
  unidades: number;
  estimado: string | null;
  onAbrir: () => void;
}) {
  return (
    <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-20 flex flex-col gap-2.5 border-t border-slate-200 bg-white/95 p-3 shadow-[0_-10px_30px_-18px_rgb(15_23_42/0.35)] backdrop-blur-md md:inset-x-auto md:bottom-0 md:right-8 md:w-[19rem] md:gap-2 md:rounded-t-2xl md:border md:border-b-0 md:bg-white md:p-2.5 2xl:w-[26rem] 2xl:gap-2.5 2xl:px-4 2xl:pb-3 2xl:pt-3.5">
      {portada.minimumOrderMinor ? (
        <BarraMinimo
          totalMinor={estimado}
          minimoMinor={portada.minimumOrderMinor}
          soloEnvio={portada.minimumOrderScope === "DELIVERY"}
          compacta
        />
      ) : null}
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={onAbrir}
        className="flex h-12 w-full items-center gap-3 rounded-xl bg-teal-700 px-4 text-white md:h-10 md:gap-2.5 md:px-3 md:text-sm 2xl:h-12 2xl:gap-3 2xl:px-4 2xl:text-base shadow-sm transition hover:bg-teal-800 active:scale-[0.99]"
      >
        <span className="relative">
          <ShoppingBag size={22} aria-hidden />
          <span className="absolute -right-2 -top-2 min-w-5 rounded-full bg-white px-1 text-center text-[11px] font-bold leading-5 text-teal-800">
            {unidades}
          </span>
        </span>
        <span className="flex-1 text-left font-semibold">Ver carrito</span>
        {estimado !== null ? (
          <span className="font-bold tabular-nums">{pesos(estimado)}</span>
        ) : null}
        <ArrowRight size={18} aria-hidden />
      </button>
    </div>
  );
}
