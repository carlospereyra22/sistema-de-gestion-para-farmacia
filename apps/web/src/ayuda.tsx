import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { CircleHelp } from "lucide-react";

import { ContenidoAviso } from "./contenido-aviso";
import { focoVisible } from "./lib/foco-visible";

/** Ancho máximo del aviso y margen contra el borde de la pantalla. */
const ANCHO = 288;
const MARGEN = 8;

/**
 * Un "?" que explica un campo al pasar el mouse, al enfocarlo con el teclado o
 * al tocarlo en el celular (SISTEMA-132). Usa el mismo aviso del sistema que
 * los botones con ayuda (`aviso-flotante.tsx`): fondo blanco, borde de la
 * marca, título y detalle. Va en `document.body` (o en su diálogo), así ninguna
 * tabla lo recorta.
 */
export function Ayuda({
  children,
  titulo,
}: {
  /** El detalle de la explicación (puede tener un ejemplo). */
  children: ReactNode;
  /** El nombre del campo: es el título del aviso. */
  titulo: string;
}) {
  const id = useId();
  const boton = useRef<HTMLButtonElement>(null);
  const globo = useRef<HTMLDivElement>(null);
  // El "?" que se está explicando, y dónde queda el aviso una vez medido.
  const [ancla, setAncla] = useState<DOMRect>();
  const [lugar, setLugar] = useState<{
    left: number;
    flecha: number;
    top: number;
    arriba: boolean;
  }>();
  const cerrar = () => {
    setAncla(undefined);
    setLugar(undefined);
  };
  // Como los demás avisos: al desplazar o cambiar el tamaño, se cierra.
  useEffect(() => {
    if (!lugar) return;
    window.addEventListener("scroll", cerrar, true);
    window.addEventListener("resize", cerrar);
    return () => {
      window.removeEventListener("scroll", cerrar, true);
      window.removeEventListener("resize", cerrar);
    };
  }, [lugar]);
  // Se mide el aviso ya dibujado: centrado en el "?" sin salirse de la
  // pantalla, arriba si hay lugar y si no abajo.
  useLayoutEffect(() => {
    if (!ancla) return;
    const caja = ancla;
    const centro = caja.left + caja.width / 2;
    const ancho = globo.current?.offsetWidth ?? ANCHO;
    const left = Math.min(
      Math.max(MARGEN, centro - ancho / 2),
      window.innerWidth - ancho - MARGEN,
    );
    const arriba = caja.top > 160;
    setLugar({
      left,
      flecha: centro - left,
      top: arriba ? caja.top - 8 : caja.bottom + 8,
      arriba,
    });
  }, [ancla]);
  const abrir = () => setAncla(boton.current?.getBoundingClientRect());
  return (
    <>
      <button
        ref={boton}
        type="button"
        aria-label={`Qué es ${titulo}`}
        aria-describedby={ancla ? id : undefined}
        onMouseEnter={abrir}
        onMouseLeave={cerrar}
        onFocus={(event) => {
          // Sólo con teclado (SISTEMA-133): ver lib/foco-visible.ts.
          if (focoVisible(event.currentTarget)) abrir();
        }}
        onBlur={cerrar}
        onKeyDown={(event) => {
          if (event.key === "Escape") cerrar();
        }}
        onClick={(event) => {
          event.preventDefault();
          if (ancla) cerrar();
          else abrir();
        }}
        className="inline-grid size-4 shrink-0 place-items-center rounded-full align-middle text-slate-400 hover:text-teal-700 focus-visible:text-teal-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-300"
      >
        <CircleHelp size={14} aria-hidden />
      </button>
      {ancla
        ? createPortal(
            <div
              ref={globo}
              id={id}
              role="tooltip"
              style={{
                left: lugar?.left ?? 0,
                top: lugar?.top ?? 0,
                visibility: lugar ? "visible" : "hidden",
                maxWidth: Math.min(ANCHO, window.innerWidth - MARGEN * 2),
              }}
              className={`pointer-events-none fixed z-[1000] w-max rounded-[9px] border border-marca-907 bg-white px-3 py-2 text-left normal-case tracking-normal shadow-[0_4px_16px_rgb(15_23_42_/_12%)] ${lugar?.arriba ? "-translate-y-full" : ""}`}
            >
              <ContenidoAviso titulo={titulo}>{children}</ContenidoAviso>
              <span
                aria-hidden
                style={{ left: lugar?.flecha ?? 0 }}
                className={`absolute size-2.5 -translate-x-1/2 rotate-45 bg-white ${lugar?.arriba ? "top-full -translate-y-1/2 border-b border-r border-marca-907" : "bottom-full translate-y-1/2 border-l border-t border-marca-907"}`}
              />
            </div>,
            // Un diálogo abierto tapa todo lo que está fuera de él, sin importar
            // el z-index: ahí el aviso va adentro (SISTEMA-184).
            boton.current?.closest("dialog") ?? document.body,
          )
        : null}
    </>
  );
}
