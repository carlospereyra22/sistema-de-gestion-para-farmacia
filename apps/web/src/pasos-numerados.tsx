import type { ReactNode } from "react";
import { Check } from "lucide-react";

export type EstadoDePaso = "hecho" | "ahora" | "despues";

const CIRCULO: Record<EstadoDePaso, string> = {
  hecho: "bg-marca-970 text-marca-535",
  ahora: "bg-teal-700 text-white",
  despues: "bg-slate-100 text-slate-500",
};

/** Trámite de arriba hacia abajo: sólo se abre lo que toca ahora. */
export function PasosNumerados({
  etiqueta,
  children,
}: {
  etiqueta: string;
  children: ReactNode;
}) {
  return (
    <ol aria-label={etiqueta} className="space-y-5">
      {children}
    </ol>
  );
}

export function PasoNumerado({
  numero,
  titulo,
  estado,
  children,
}: {
  numero: number;
  titulo: string;
  estado: EstadoDePaso;
  children?: ReactNode;
}) {
  return (
    <li
      aria-current={estado === "ahora" ? "step" : undefined}
      className="flex items-start gap-3"
    >
      <span
        aria-hidden="true"
        className={`grid size-8 shrink-0 place-items-center rounded-full text-sm font-bold ${CIRCULO[estado]}`}
      >
        {estado === "hecho" ? <Check size={16} /> : numero}
      </span>
      <div className="min-w-0 flex-1">
        <h3
          className={`flex min-h-8 items-center text-base font-semibold ${estado === "despues" ? "text-slate-500" : "text-slate-900"}`}
        >
          {titulo}
          {estado === "hecho" && <span className="sr-only"> (listo)</span>}
        </h3>
        {children && <div className="mt-2 space-y-4">{children}</div>}
      </div>
    </li>
  );
}

/** Lo que hay que tocar en la página de ARCA, en orden. */
export function PasosEnArca({ pasos }: { pasos: ReactNode[] }) {
  return (
    <ol className="list-decimal space-y-2 pl-5 text-sm leading-6 text-slate-600 marker:font-semibold marker:text-teal-700">
      {pasos.map((paso, indice) => (
        <li key={indice} className="pl-1">
          {paso}
        </li>
      ))}
    </ol>
  );
}

/** El nombre de un botón o de una opción, tal como se lee en ARCA. */
export function EnArca({ children }: { children: ReactNode }) {
  return <strong className="font-semibold text-slate-800">«{children}»</strong>;
}
