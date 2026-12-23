import { useEffect } from "react";
import { X } from "lucide-react";

import { parrafos } from "./lib/diseno";

/** Un texto largo separado en párrafos. */
export function Parrafos({
  texto,
  oscuro,
}: {
  texto: string;
  oscuro: boolean;
}) {
  return (
    <div
      className={`flex flex-col gap-3 text-[15px] leading-relaxed ${oscuro ? "text-white/90" : "text-slate-700"}`}
    >
      {parrafos(texto).map((parrafo, i) => (
        <p key={i} className="whitespace-pre-line">
          {parrafo}
        </p>
      ))}
    </div>
  );
}

/** Ventanita con un texto (métodos de pago, envíos, preguntas frecuentes). */
export function VentanaTexto({
  titulo,
  texto,
  onCerrar,
}: {
  titulo: string;
  texto: string;
  onCerrar: () => void;
}) {
  useEffect(() => {
    const tecla = (event: KeyboardEvent) => {
      if (event.key === "Escape") onCerrar();
    };
    document.addEventListener("keydown", tecla);
    const antes = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", tecla);
      document.body.style.overflow = antes;
    };
  }, [onCerrar]);
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={titulo}
      onClick={onCerrar}
      className="velo-carrito fixed inset-0 z-[60] flex items-end justify-center bg-slate-900/60 sm:items-center sm:p-6"
    >
      <div
        onClick={(event) => event.stopPropagation()}
        className="pie-seguro flex max-h-[85dvh] w-full flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:max-w-lg sm:rounded-3xl"
      >
        <header className="flex items-center gap-3 border-b border-teal-100 bg-gradient-to-r from-teal-50 to-white px-5 py-4">
          <h2 className="titulo-diseno min-w-0 flex-1 text-lg font-semibold text-slate-900">
            {titulo}
          </h2>
          <button
            type="button"
            aria-label="Cerrar"
            onClick={onCerrar}
            className="flex size-9 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 hover:text-slate-800"
          >
            <X size={18} aria-hidden />
          </button>
        </header>
        <div className="overflow-y-auto px-5 py-4">
          <Parrafos texto={texto} oscuro={false} />
        </div>
        <footer className="border-t border-slate-100 px-5 py-3">
          <button
            type="button"
            onClick={onCerrar}
            className="flex h-11 w-full items-center justify-center rounded-xl bg-teal-700 text-sm font-semibold text-white hover:bg-teal-800"
          >
            Entendido
          </button>
        </footer>
      </div>
    </div>
  );
}
