import type { CSSProperties } from "react";
import type {
  AvisosDiseno,
  DestinoPublicoDiseno,
  SeparacionCinta,
} from "@gestion/contracts";

import { EnlaceDeDestino } from "./destino-diseno";
import {
  duracionDeCinta,
  espacioEntreAvisos,
  repeticionesDeCinta,
  TAMANO_CINTA,
} from "./lib/avisos";

export type ElementoDeCinta = {
  texto: string;
  /** En negrita: resalta entre los demás. */
  fuerte?: boolean;
  destino?: DestinoPublicoDiseno;
};

/** Los bordes se desvanecen: el texto no aparece ni se corta de golpe. */
const BORDES =
  "linear-gradient(to right, transparent, black 1.5rem, black calc(100% - 1.5rem), transparent)";

/**
 * Textos que pasan de derecha a izquierda sin fin. Es la misma para la franja
 * de avisos y para la barra de arriba en movimiento (SISTEMA-200). Sigue
 * andando con el mouse encima (pedido del usuario), salvo que haya algo para
 * tocar: ahí se frena. Se repite para llenar el ancho; las copias se pueden
 * tocar, pero el teclado y el lector de pantalla pasan una sola vez.
 */
export function CintaCorrida({
  elementos,
  separacion,
  velocidad = "NORMAL",
  tamano = "NORMAL",
  punto = "bg-current/50",
  desvanecer = false,
  onAbrir,
}: {
  elementos: readonly ElementoDeCinta[];
  separacion?: SeparacionCinta | string;
  velocidad?: AvisosDiseno["velocidad"];
  tamano?: AvisosDiseno["tamano"];
  /** Color del punto que separa los textos. */
  punto?: string;
  /** La cinta no llega a los bordes de la pantalla. */
  desvanecer?: boolean;
  onAbrir?: (destino: DestinoPublicoDiseno) => void;
}) {
  const textos = elementos.map(({ texto }) => texto);
  const espacio = espacioEntreAvisos(separacion);
  const repeticiones = repeticionesDeCinta(textos, espacio);
  const seToca = elementos.some(({ destino }) => destino);
  const { letra, alto } = TAMANO_CINTA[tamano];
  const estilo = {
    "--duracion-cinta": `${duracionDeCinta(textos, repeticiones, espacio, velocidad)}s`,
  } as CSSProperties;
  const separado = { gap: `${espacio}rem`, paddingLeft: `${espacio}rem` };
  return (
    <div
      className={`min-w-0 flex-1 overflow-hidden ${letra} ${seToca ? "cinta-marcas-marco" : ""}`}
      style={desvanecer ? { maskImage: BORDES } : undefined}
    >
      <div
        className={`flex w-max ${seToca ? "cinta-marcas" : "cinta-avisos"}`}
        style={estilo}
      >
        {Array.from({ length: repeticiones * 2 }, (_, vuelta) => (
          <div
            key={vuelta}
            aria-hidden={vuelta > 0 || undefined}
            className="flex shrink-0"
          >
            {elementos.map(({ texto, fuerte, destino }, indice) => (
              <span
                key={indice}
                style={separado}
                className="flex items-center whitespace-nowrap"
              >
                <EnlaceDeDestino
                  destino={destino ?? null}
                  onAbrir={(elegido) => onAbrir?.(elegido)}
                  tabIndex={vuelta > 0 ? -1 : undefined}
                  className={`${alto} ${fuerte ? "font-semibold" : ""} ${
                    destino ? "underline-offset-4 hover:underline" : ""
                  }`}
                >
                  {texto}
                </EnlaceDeDestino>
                <span
                  aria-hidden
                  className={`size-1.5 shrink-0 rounded-full ${punto}`}
                />
              </span>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
