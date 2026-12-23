import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Globito } from "./globito";
import { focoVisible } from "./lib/foco-visible";

/**
 * Aviso flotante con el estilo de la barra lateral del sistema (fondo blanco,
 * borde verde agua): un título y el detalle debajo. Se muestra arriba del
 * elemento al pasar el mouse o al enfocarlo con el teclado.
 *
 * Con el foco sólo aparece si el foco es de teclado: el navegador devuelve el
 * foco al botón al cerrar un popup o al volver a la ventana, y el aviso
 * quedaba abierto sin el mouse encima (SISTEMA-133).
 */
export function useAvisoFlotante() {
  const [posicion, setPosicion] = useState<{
    left: number;
    top: number;
    /** Dentro de un cuadro modal, el cuadro: si no, quedaría tapado por él. */
    donde: Element;
  } | null>(null);
  useEffect(() => {
    if (!posicion) return;
    const ocultar = () => setPosicion(null);
    window.addEventListener("scroll", ocultar, true);
    window.addEventListener("resize", ocultar);
    window.addEventListener("blur", ocultar);
    return () => {
      window.removeEventListener("scroll", ocultar, true);
      window.removeEventListener("resize", ocultar);
      window.removeEventListener("blur", ocultar);
    };
  }, [posicion]);
  const mostrar = (elemento: Element) => {
    const caja = elemento.getBoundingClientRect();
    setPosicion({
      left: caja.left + caja.width / 2,
      top: caja.top - 8,
      donde: elemento.closest("dialog[open]") ?? document.body,
    });
  };
  const ocultar = () => setPosicion(null);
  return {
    disparadores: {
      onMouseEnter: (event: { currentTarget: Element }) =>
        mostrar(event.currentTarget),
      onMouseLeave: ocultar,
      onFocus: (event: { currentTarget: Element }) => {
        if (focoVisible(event.currentTarget)) mostrar(event.currentTarget);
      },
      onBlur: ocultar,
    },
    ocultar,
    aviso: (contenido: ReactNode) =>
      posicion
        ? createPortal(
            <Globito left={posicion.left} top={posicion.top}>
              {contenido}
            </Globito>,
            posicion.donde,
          )
        : null,
  };
}
