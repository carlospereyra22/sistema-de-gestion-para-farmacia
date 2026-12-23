import { useEffect, useRef, type ReactNode } from "react";
import { SlidersHorizontal, X } from "lucide-react";

import { ColumnaFiltros } from "./columna-filtros";
import type { Filtros } from "./lib/filtros";

/** Un interruptor de arriba de la hoja: "Sólo con stock", "Favoritos". */
export type Interruptor = {
  texto: string;
  detalle: string;
  icono: ReactNode;
  activo: boolean;
  onCambiar: (valor: boolean) => void;
};

/** El botón de filtros junto al buscador, con cuántos hay puestos. */
export function BotonFiltros({
  activos,
  onAbrir,
  className = "",
}: {
  activos: number;
  onAbrir: () => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      aria-label={activos ? `Filtros (${activos} puestos)` : "Filtros"}
      aria-haspopup="dialog"
      onClick={onAbrir}
      className={`relative flex size-11 shrink-0 items-center justify-center rounded-2xl border bg-white shadow-sm hover:border-teal-300 ${
        activos
          ? "border-teal-300 text-teal-700"
          : "border-slate-200 text-slate-600"
      } ${className}`}
    >
      <SlidersHorizontal size={19} aria-hidden />
      {activos ? (
        <span className="absolute -right-1.5 -top-1.5 flex size-5 items-center justify-center rounded-full bg-teal-600 text-[11px] font-bold tabular-nums text-white ring-2 ring-white">
          {activos}
        </span>
      ) : null}
    </button>
  );
}

/**
 * Filtros del catálogo en el celular (SISTEMA-133, pedido del usuario: los
 * selectores de la barra quedaban cortados, "To…"). Junto al buscador queda
 * un botón de filtros; al tocarlo sube esta hoja con el interruptor de stock
 * y los mismos grupos de la columna de las pantallas anchas. Cada filtro se
 * aplica al tocarlo y el botón de abajo dice cuántos productos quedan.
 */
export function HojaFiltros({
  filtros,
  onFiltros,
  categorias,
  laboratorios,
  ofertas,
  interruptores,
  onLimpiar,
  total,
  cargando,
  onCerrar,
}: {
  filtros: Filtros;
  onFiltros: (filtros: Filtros) => void;
  categorias: { id: string; name: string }[];
  laboratorios: { id: string; name: string; productos: number }[];
  ofertas: { id: string; name: string }[];
  interruptores: Interruptor[];
  /** Saca todos los filtros (la búsqueda queda). */
  onLimpiar: () => void;
  total: number;
  cargando: boolean;
  onCerrar: () => void;
}) {
  const cerrar = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const sinAnillo: FocusOptions & { focusVisible?: boolean } = {
      focusVisible: false,
    };
    cerrar.current?.focus(sinAnillo);
    const tecla = (event: KeyboardEvent) => {
      if (event.key === "Escape") onCerrar();
    };
    const desborde = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", tecla);
    return () => {
      document.body.style.overflow = desborde;
      document.removeEventListener("keydown", tecla);
    };
  }, [onCerrar]);

  const algunFiltro =
    interruptores.some((i) => i.activo) ||
    !!filtros.categoria ||
    !!filtros.laboratorio ||
    !!filtros.oferta ||
    !!filtros.productos;

  return (
    <div className="fixed inset-0 z-50 flex items-end">
      <button
        type="button"
        aria-label="Cerrar los filtros"
        tabIndex={-1}
        onClick={onCerrar}
        className="velo-carrito absolute inset-0 cursor-default bg-slate-900/40"
      />
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="titulo-hoja-filtros"
        className="hoja-filtros pie-seguro relative flex max-h-[88dvh] w-full flex-col rounded-t-3xl bg-slate-100 shadow-2xl"
      >
        <header className="relative flex items-center gap-3 rounded-t-3xl border-b border-slate-200 bg-white px-5 pb-3 pt-5">
          <span
            aria-hidden
            className="absolute left-1/2 top-2 h-1 w-10 -translate-x-1/2 rounded-full bg-slate-300"
          />
          <h2
            id="titulo-hoja-filtros"
            className="text-lg font-bold text-slate-900"
          >
            Filtros
          </h2>
          {algunFiltro ? (
            <button
              type="button"
              onClick={onLimpiar}
              className="rounded-lg px-2 py-1 text-sm font-medium text-teal-700 hover:bg-teal-50"
            >
              Limpiar
            </button>
          ) : null}
          <button
            ref={cerrar}
            type="button"
            aria-label="Cerrar"
            onClick={onCerrar}
            className="ml-auto rounded-xl p-2 text-slate-500 outline-none hover:bg-slate-100 hover:text-slate-800 focus-visible:ring-2 focus-visible:ring-teal-500"
          >
            <X size={20} aria-hidden />
          </button>
        </header>

        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto overscroll-contain p-3">
          {interruptores.length ? (
            <div className="shrink-0 divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white">
              {interruptores.map((i) => (
                <button
                  key={i.texto}
                  type="button"
                  role="switch"
                  aria-checked={i.activo}
                  onClick={() => i.onCambiar(!i.activo)}
                  className="flex w-full items-center gap-2.5 px-4 py-2.5 text-left"
                >
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-teal-50 text-teal-700">
                    {i.icono}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-slate-800">
                      {i.texto}
                    </span>
                    <span className="block text-xs text-slate-500">
                      {i.detalle}
                    </span>
                  </span>
                  <span
                    aria-hidden
                    className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${i.activo ? "bg-teal-600" : "bg-slate-300"}`}
                  >
                    <span
                      className={`absolute top-0.5 size-5 rounded-full bg-white shadow transition-[left] ${i.activo ? "left-[1.375rem]" : "left-0.5"}`}
                    />
                  </span>
                </button>
              ))}
            </div>
          ) : null}

          <div className="shrink-0">
            <ColumnaFiltros
              filtros={filtros}
              onFiltros={onFiltros}
              categorias={categorias}
              laboratorios={laboratorios}
              ofertas={ofertas}
              enHoja
            />
          </div>
        </div>

        <footer className="border-t border-slate-200 bg-white px-4 py-3">
          <button
            type="button"
            onClick={onCerrar}
            className="flex h-12 w-full items-center justify-center rounded-2xl bg-teal-600 text-base font-semibold text-white shadow-sm hover:bg-teal-700"
          >
            {cargando && !total
              ? "Buscando…"
              : total === 1
                ? "Ver 1 producto"
                : `Ver ${total} productos`}
          </button>
        </footer>
      </section>
    </div>
  );
}
