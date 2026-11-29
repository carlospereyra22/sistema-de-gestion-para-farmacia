import { ArrowRight, BadgePercent, Check } from "lucide-react";

import { incluye } from "./lib/filtros";

/**
 * Bloques de la vitrina del catálogo (SISTEMA-124): el encabezado del apartado
 * Ofertas, con una tarjeta por oferta para filtrar.
 */

export function EncabezadoOfertas({
  nombre,
  ofertas,
  elegida,
  onElegir,
}: {
  nombre: string;
  ofertas: { id: string; name: string }[];
  elegida: string;
  onElegir: (id: string) => void;
}) {
  return (
    <section className="overflow-hidden rounded-3xl border border-oferta-200 bg-white shadow-sm">
      <div className="relative overflow-hidden bg-gradient-to-r from-oferta-600 via-oferta-500 to-oferta-fin px-6 py-6 text-white sm:px-8 sm:py-7">
        <span className="absolute -right-10 -top-16 size-56 rounded-full bg-white/10" />
        <span className="absolute -bottom-20 right-40 size-40 rounded-full bg-white/10" />
        <div className="relative flex items-center gap-4">
          <span className="flex size-14 shrink-0 items-center justify-center rounded-2xl bg-white/15 ring-1 ring-white/30">
            <BadgePercent size={30} aria-hidden />
          </span>
          <div className="min-w-0">
            <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
              Ofertas
            </h1>
            <p className="text-sm text-white/85">
              Los productos con descuento de {nombre}.
              {ofertas.length > 1
                ? ` Elegí una oferta para ver sólo sus productos.`
                : ""}
            </p>
          </div>
        </div>
      </div>
      {ofertas.length > 1 ? (
        <div className="grid gap-2 p-3 sm:grid-cols-2 sm:p-4 xl:grid-cols-4">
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
