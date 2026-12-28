import { useId, useState } from "react";
import { AlertTriangle, Check, ChevronDown, Clock3 } from "lucide-react";
import type { PasoDelAlta, PasoDeLaLista } from "./lib/alta-fiscal";

/**
 * Los pasos arriba, en una línea (SISTEMA-215); con poco lugar, una barra que
 * se despliega.
 */
export function PasosDelAlta({
  pasos,
  abierto,
  onAbrir,
}: {
  pasos: PasoDeLaLista[];
  abierto: PasoDelAlta;
  onAbrir: (id: PasoDelAlta) => void;
}) {
  const [desplegado, setDesplegado] = useState(false);
  const id = useId();
  const numero = pasos.findIndex((paso) => paso.id === abierto) + 1;
  return (
    <nav
      aria-label="Pasos para facturar"
      className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm @4xl:px-4 @4xl:py-5"
    >
      <button
        type="button"
        aria-expanded={desplegado}
        aria-controls={id}
        onClick={() => setDesplegado((valor) => !valor)}
        className="flex w-full items-center gap-3 rounded-lg p-1.5 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 @4xl:hidden"
      >
        <span className="min-w-0 flex-1">
          <span className="block text-sm text-slate-500">
            Paso {numero} de {pasos.length}
          </span>
          <span className="block text-base font-semibold text-slate-900">
            {pasos[numero - 1]?.titulo}
          </span>
          <span aria-hidden="true" className="mt-2.5 flex gap-1">
            {pasos.map((paso) => (
              <span
                key={paso.id}
                className={`h-1.5 flex-1 rounded-full ${paso.estado === "listo" ? "bg-teal-600" : paso.id === abierto ? "bg-teal-600/40" : "bg-slate-200"}`}
              />
            ))}
          </span>
        </span>
        <ChevronDown
          size={18}
          aria-hidden="true"
          className={`shrink-0 text-slate-500 transition-transform motion-reduce:transition-none ${desplegado ? "rotate-180" : ""}`}
        />
      </button>
      <ol
        id={id}
        className={`gap-1 max-@4xl:mt-3 max-@4xl:flex-col @4xl:flex @4xl:gap-0 ${desplegado ? "flex" : "hidden"}`}
      >
        {pasos.map((paso, indice) => (
          <Paso
            key={paso.id}
            paso={paso}
            numero={indice + 1}
            abierto={paso.id === abierto}
            llega={indice > 0 && pasos[indice - 1]!.estado === "listo"}
            onAbrir={() => {
              setDesplegado(false);
              onAbrir(paso.id);
            }}
          />
        ))}
      </ol>
    </nav>
  );
}

const CIRCULO: Record<PasoDeLaLista["estado"], string> = {
  listo: "border-marca-535 bg-marca-535 text-white",
  pendiente: "border-teal-700 bg-white text-teal-700",
  espera: "border-sky-300 bg-sky-100 text-sky-800",
  problema: "border-amber-300 bg-amber-100 text-amber-800",
  despues: "border-slate-200 bg-white text-slate-500",
};

function Paso({
  paso: { titulo, estado, detalle },
  numero,
  abierto,
  llega,
  onAbrir,
}: {
  paso: PasoDeLaLista;
  numero: number;
  abierto: boolean;
  /** El anterior está hecho: la línea que los une va pintada. */
  llega: boolean;
  onAbrir: () => void;
}) {
  return (
    <li className="relative min-w-0 @4xl:flex-1">
      {numero > 1 && (
        <span
          aria-hidden="true"
          className={`absolute top-[29px] left-[calc(-50%+28px)] right-[calc(50%+28px)] hidden h-0.5 rounded-full @4xl:block ${llega ? "bg-teal-600" : "bg-slate-200"}`}
        />
      )}
      <button
        type="button"
        disabled={estado === "despues"}
        aria-current={abierto ? "step" : undefined}
        onClick={onAbrir}
        className={`group flex w-full items-center gap-3 rounded-xl p-2.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 disabled:cursor-default @4xl:h-full @4xl:flex-col @4xl:gap-2.5 @4xl:px-2 @4xl:text-center ${abierto ? "max-@4xl:bg-marca-970/60" : "max-@4xl:enabled:hover:bg-slate-50"}`}
      >
        <span
          aria-hidden="true"
          className={`grid size-10 shrink-0 place-items-center rounded-full border-2 transition-shadow ${CIRCULO[estado]} ${abierto ? "ring-4 ring-teal-600/15" : "group-enabled:group-hover:ring-4 group-enabled:group-hover:ring-slate-100"}`}
        >
          {estado === "listo" ? (
            <Check size={18} strokeWidth={2.5} />
          ) : estado === "problema" ? (
            <AlertTriangle size={18} />
          ) : estado === "espera" ? (
            <Clock3 size={18} />
          ) : (
            <span className="text-sm font-bold">{numero}</span>
          )}
        </span>
        <span className="min-w-0">
          <span
            className={`block text-sm leading-5 ${abierto ? "font-semibold text-marca-535" : estado === "despues" ? "font-medium text-slate-500" : "font-medium text-slate-800"}`}
          >
            {titulo}
            {estado === "listo" && <span className="sr-only"> (listo)</span>}
          </span>
          {detalle && (
            <span
              className={`mt-0.5 block break-words text-sm @4xl:sr-only ${estado === "problema" ? "text-amber-800" : "text-slate-500"}`}
            >
              {detalle}
            </span>
          )}
        </span>
      </button>
    </li>
  );
}
