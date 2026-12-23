import { ArrowRight, BadgePercent, Check } from "lucide-react";

import { incluye } from "./lib/filtros";

/**
 * Bloques de la vitrina del catálogo (SISTEMA-124): el encabezado del apartado
 * Ofertas, con una tarjeta por oferta para filtrar.
 */

export function EncabezadoOfertas({
  nombre,
  ofertas,
  lugares = 0,
  elegida,
  onElegir,
}: {
  nombre: string;
  ofertas: { id: string; name: string }[];
  /** Mientras no llegan, cuántas guardarles el lugar (SISTEMA-194). */
  lugares?: number;
  elegida: string;
  onElegir: (id: string) => void;
}) {
  return (
    // En el celular (SISTEMA-133, pedido del usuario): sólo la franja de color;
    // el tipo de oferta se elige en la hoja de filtros, junto al buscador.
    <section className="flex flex-col sm:overflow-hidden sm:rounded-3xl sm:border sm:border-oferta-200 sm:bg-white sm:shadow-sm">
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-oferta-600 via-oferta-500 to-oferta-fin px-4 py-3 text-white sm:rounded-none sm:px-8 sm:py-7">
        <span className="absolute -right-10 -top-16 size-56 rounded-full bg-white/10" />
        <span className="absolute -bottom-20 right-40 size-40 rounded-full bg-white/10" />
        <div className="relative flex items-center gap-3 sm:gap-4">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-white/15 ring-1 ring-white/30 sm:size-14">
            <BadgePercent size={26} aria-hidden />
          </span>
          <div className="min-w-0">
            <h1 className="text-xl font-extrabold tracking-tight sm:text-3xl">
              Ofertas
            </h1>
            <p className="text-xs text-white/85 sm:text-sm">
              Los productos con descuento de {nombre}.
              {ofertas.length > 1 ? (
                <span className="hidden sm:inline">
                  {" "}
                  Elegí una oferta para ver sólo sus productos.
                </span>
              ) : null}
            </p>
          </div>
        </div>
      </div>
      {lugares > 1 ? (
        <div
          aria-hidden
          className="hidden gap-2 p-4 sm:grid sm:grid-cols-2 xl:grid-cols-4"
        >
          {Array.from({ length: lugares + 1 }, (_, i) => (
            <span
              key={i}
              className="h-[62px] animate-pulse rounded-2xl border border-slate-200 bg-slate-50"
            />
          ))}
        </div>
      ) : null}
      {ofertas.length > 1 ? (
        <div className="hidden gap-2 p-4 sm:grid sm:grid-cols-2 xl:grid-cols-4">
          <TarjetaOferta
            titulo="Todas las ofertas"
            activa={!elegida}
            onClick={() => onElegir("")}
          />
          {ofertas.map((oferta) => (
            <TarjetaOferta
              key={oferta.id}
              titulo={oferta.name}
              activa={incluye(elegida, oferta.id)}
              onClick={() => onElegir(elegida === oferta.id ? "" : oferta.id)}
            />
          ))}
        </div>
      ) : null}
    </section>
  );
}

function TarjetaOferta({
  titulo,
  activa,
  onClick,
}: {
  titulo: string;
  activa: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={activa}
      onClick={onClick}
      className={`group flex items-center gap-3 rounded-2xl border px-4 py-3 text-left transition-all ${
        activa
          ? "border-oferta-300 bg-oferta-50 ring-2 ring-oferta-200"
          : "border-slate-200 bg-white hover:border-oferta-200 hover:bg-oferta-50/50"
      }`}
    >
      <span
        className={`flex size-9 shrink-0 items-center justify-center rounded-xl ${
          activa ? "bg-oferta-600 text-white" : "bg-oferta-100 text-oferta-600"
        }`}
      >
        {activa ? (
          <Check size={18} aria-hidden />
        ) : (
          <BadgePercent size={18} aria-hidden />
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 text-sm font-semibold leading-snug text-slate-800">
          {titulo}
        </span>
      </span>
      <ArrowRight
        size={16}
        aria-hidden
        className="shrink-0 text-slate-300 transition-transform group-hover:translate-x-0.5 group-hover:text-oferta-500"
      />
    </button>
  );
}
