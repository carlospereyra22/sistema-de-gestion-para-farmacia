import type { CSSProperties } from "react";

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
 * index.css).
 */
export function FranjaAvisos({
  avisos,
  separacion,
}: {
  avisos: readonly string[];
  /** COMPACT | NORMAL | WIDE | EXTRA. */
  separacion?: string;
}) {
  const lista = avisos.filter((aviso) => aviso.trim());
  if (!lista.length) return null;
  const espacio = espacioEntreAvisos(separacion);
  const repeticiones = repeticionesDeCinta(lista, espacio);
  const vuelta = Array.from({ length: repeticiones }, () => lista).flat();
  const estilo = {
    "--duracion-cinta": `${duracionDeCinta(lista, repeticiones, espacio)}s`,
  } as CSSProperties;
  const separado = { gap: `${espacio}rem`, paddingLeft: `${espacio}rem` };
  return (
    <div
      role="region"
      aria-label="Avisos de la farmacia"
      className="franja-avisos overflow-hidden bg-teal-800 text-[13px] font-semibold tracking-wide text-white"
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
                className="flex items-center whitespace-nowrap py-2"
              >
                {aviso}
                <span className="size-1.5 rounded-full bg-white/60" />
              </span>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
