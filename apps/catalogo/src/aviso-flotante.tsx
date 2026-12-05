import { useEffect, useLayoutEffect, useRef, useState } from "react";

import type { Aviso } from "./lib/aviso";

const MARGEN = 8;

/**
 * El aviso flotante del catálogo (SISTEMA-133), con el diseño del de la gestión:
 * fondo blanco, borde del color de la farmacia y flechita. Se monta una sola
 * vez y atiende a todo lo marcado con `conAviso`.
 */
export function AvisoFlotante() {
  const [elemento, setElemento] = useState<Element | null>(null);
  const caja = useRef<HTMLDivElement>(null);
  const flecha = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const buscar = (destino: EventTarget | null) =>
      destino instanceof Element ? destino.closest("[data-aviso]") : null;
    const ocultar = () => setElemento(null);
    // Con el dedo no hay "pasar por arriba": el aviso quedaría colgado.
    const pasar = (event: PointerEvent) =>
      setElemento(event.pointerType === "touch" ? null : buscar(event.target));
    const salir = (event: PointerEvent) => {
      if (!event.relatedTarget) ocultar();
    };
    const enfocar = (event: FocusEvent) => {
      const destino = event.target;
      if (destino instanceof Element && destino.matches(":focus-visible"))
        setElemento(buscar(destino));
    };
    const tecla = (event: KeyboardEvent) => {
      if (event.key === "Escape") ocultar();
    };
    document.addEventListener("pointerover", pasar);
    document.addEventListener("pointerout", salir);
    document.addEventListener("pointerdown", ocultar);
    document.addEventListener("focusin", enfocar);
    document.addEventListener("focusout", ocultar);
    document.addEventListener("keydown", tecla);
    window.addEventListener("scroll", ocultar, true);
    window.addEventListener("resize", ocultar);
    return () => {
      document.removeEventListener("pointerover", pasar);
      document.removeEventListener("pointerout", salir);
      document.removeEventListener("pointerdown", ocultar);
      document.removeEventListener("focusin", enfocar);
      document.removeEventListener("focusout", ocultar);
      document.removeEventListener("keydown", tecla);
      window.removeEventListener("scroll", ocultar, true);
      window.removeEventListener("resize", ocultar);
    };
  }, []);

  // Arriba y centrado; si no entra, abajo, y nunca fuera de la pantalla.
  useLayoutEffect(() => {
    if (!elemento || !caja.current || !flecha.current) return;
    const destino = elemento.getBoundingClientRect();
    const { offsetWidth: ancho, offsetHeight: alto } = caja.current;
    const centro = destino.left + destino.width / 2;
    const izquierda = Math.max(
      MARGEN,
      Math.min(centro - ancho / 2, window.innerWidth - ancho - MARGEN),
    );
    const abajo = destino.top - alto - MARGEN < MARGEN;
    caja.current.style.left = `${izquierda}px`;
    caja.current.style.top = `${abajo ? destino.bottom + MARGEN : destino.top - alto - MARGEN}px`;
    flecha.current.style.left = `${centro - izquierda}px`;
    flecha.current.style.top = abajo ? "0" : "100%";
    flecha.current.style.rotate = abajo ? "225deg" : "45deg";
  }, [elemento]);

  const texto = elemento?.getAttribute("data-aviso");
  if (!texto) return null;
  const { titulo, renglones } = JSON.parse(texto) as Aviso;
  return (
    <div
      ref={caja}
      role="tooltip"
      className="pointer-events-none fixed left-0 top-0 z-[100] w-max max-w-80 rounded-[9px] border border-teal-200 bg-white px-3 py-2 text-left shadow-[0_4px_16px_rgb(15_23_42_/_12%)]"
    >
      <p className="text-[13px] font-semibold leading-[18px] text-teal-800">
        {titulo}
      </p>
      {renglones?.length ? (
        <dl className="mt-1 grid grid-cols-[auto_auto] gap-x-5 gap-y-0.5 text-xs leading-[18px]">
          {renglones.map(([nombre, valor]) => (
            <div key={nombre} className="col-span-2 grid grid-cols-subgrid">
              <dt className="text-slate-500">{nombre}</dt>
              <dd className="text-right font-medium tabular-nums text-slate-800">
                {valor}
              </dd>
            </div>
          ))}
        </dl>
      ) : null}
      <span
        ref={flecha}
        aria-hidden
        className="absolute size-2.5 -translate-x-1/2 -translate-y-1/2 border-b border-r border-teal-200 bg-white"
      />
    </div>
  );
}
