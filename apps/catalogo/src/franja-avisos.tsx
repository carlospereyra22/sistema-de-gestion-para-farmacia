import type { CSSProperties } from "react";
import type { AvisosDiseno, FondoMenuDiseno } from "@gestion/contracts";

import {
  duracionDeCinta,
  espacioEntreAvisos,
  repeticionesDeCinta,
} from "./lib/avisos";

/**
 * Franjas de aviso de la farmacia arriba del catálogo (SISTEMA-124): pasan en una
 * cinta corrida de derecha a izquierda, sin fin, con la separación que elige
 * la farmacia en Vitrina. Sigue andando con el mouse encima (pedido del
 * usuario), también si el sistema pide menos animaciones (SISTEMA-137,
 * index.css). Con diseño propio (SISTEMA-139) la farmacia elige su color.
 */
const COLOR_FRANJA: Record<FondoMenuDiseno, { clase: string; punto: string }> =
  {
    BLANCO: {
      clase: "border-b border-slate-200 bg-white text-slate-800",
      punto: "bg-slate-400",
    },
    SUAVE: { clase: "bg-teal-50 text-teal-900", punto: "bg-teal-700/50" },
    MARCA: { clase: "bg-teal-800 text-white", punto: "bg-white/60" },
    DEGRADE: {
      clase:
        "bg-gradient-to-r from-degrade-1 via-degrade-2 to-degrade-3 text-white",
      punto: "bg-white/60",
    },
    ACENTO: { clase: "bg-oferta-600 text-white", punto: "bg-white/60" },
    OSCURO: { clase: "bg-slate-900 text-white", punto: "bg-white/60" },
  };

const TAMANO_FRANJA: Record<
  AvisosDiseno["tamano"],
  { letra: string; alto: string }
> = {
  CHICO: { letra: "text-[12px]", alto: "py-1.5" },
  NORMAL: { letra: "text-[13px]", alto: "py-2" },
  GRANDE: { letra: "text-[15px]", alto: "py-2.5" },
};

export function FranjaAvisos({
  avisos,
  separacion,
  color = "MARCA",
  velocidad = "NORMAL",
  tamano = "NORMAL",
}: {
  avisos: readonly string[];
  /** COMPACT | NORMAL | WIDE | EXTRA. */
  separacion?: string;
  /** Color de la franja (diseño propio); sin diseño, el de siempre. */
  color?: FondoMenuDiseno;
  velocidad?: AvisosDiseno["velocidad"];
  tamano?: AvisosDiseno["tamano"];
}) {
  const lista = avisos.filter((aviso) => aviso.trim());
  if (!lista.length) return null;
  const espacio = espacioEntreAvisos(separacion);
  const repeticiones = repeticionesDeCinta(lista, espacio);
  const vuelta = Array.from({ length: repeticiones }, () => lista).flat();
  const estilo = {
    "--duracion-cinta": `${duracionDeCinta(lista, repeticiones, espacio, velocidad)}s`,
  } as CSSProperties;
  const separado = { gap: `${espacio}rem`, paddingLeft: `${espacio}rem` };
  return (
    <div
      role="region"
      aria-label="Avisos de la farmacia"
      className={`franja-avisos overflow-hidden font-semibold tracking-wide ${TAMANO_FRANJA[tamano].letra} ${COLOR_FRANJA[color].clase}`}
    >
      {/* Para lectores de pantalla, los avisos una sola vez. */}
      <ul className="sr-only">
        {lista.map((aviso, indice) => (
          <li key={indice}>{aviso}</li>
        ))}
      </ul>
      <div aria-hidden className="cinta-avisos flex w-max" style={estilo}>
        {[0, 1].map((mitad) => (
          <div key={mitad} className="flex shrink-0">
            {vuelta.map((aviso, indice) => (
              <span
                key={`${mitad}-${indice}`}
                style={separado}
                className={`flex items-center whitespace-nowrap ${TAMANO_FRANJA[tamano].alto}`}
              >
                {aviso}
                <span
                  className={`size-1.5 rounded-full ${COLOR_FRANJA[color].punto}`}
                />
              </span>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
