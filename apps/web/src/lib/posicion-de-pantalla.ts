import { useCallback, useLayoutEffect, useRef, useState } from "react";

type Punto = { arriba: number; costado: number };
type Lugar = { pagina: Punto; listas: Map<HTMLElement, Punto> };

/** Cuánto se espera a que la pantalla tenga alto suficiente para volver. */
export const ESPERA_DE_POSICION_MS = 4000;

/** La altura en la que quedó cada pantalla. */
export function crearPosiciones() {
  const lugares = new Map<string, Lugar>();
  return {
    /** Se entró a una pantalla: la acomoda y anota. Devuelve cómo soltarla. */
    entrar(lugar: string) {
      const antes = lugares.get(lugar);
      const puesto: Lugar = antes ?? {
        pagina: { arriba: 0, costado: 0 },
        listas: new Map(),
      };
      lugares.set(lugar, puesto);

      const volver = () => {
        window.scrollTo({
          top: puesto.pagina.arriba,
          left: puesto.pagina.costado,
          behavior: "instant",
        });
        let falta = Math.abs(window.scrollY - puesto.pagina.arriba) > 1;
        for (const [anotada, punto] of [...puesto.listas]) {
          let lista: HTMLElement | null = anotada;
          if (!anotada.isConnected) {
            // La pantalla se armó de nuevo: es la que lleva el mismo nombre.
            const { posicion } = anotada.dataset;
            lista = posicion
              ? document.querySelector<HTMLElement>(
                  `[data-posicion="${posicion}"]`,
                )
              : null;
            if (!lista) {
              if (posicion) falta = true;
              else puesto.listas.delete(anotada);
              continue;
            }
            puesto.listas.delete(anotada);
            puesto.listas.set(lista, punto);
          }
          if (lista.scrollTop !== punto.arriba) lista.scrollTop = punto.arriba;
          if (lista.scrollLeft !== punto.costado)
            lista.scrollLeft = punto.costado;
          falta ||= Math.abs(lista.scrollTop - punto.arriba) > 1;
        }
        return !falta;
      };

      let soltar: (() => void) | undefined;
      if (!volver() && antes && typeof ResizeObserver !== "undefined") {
        const eventos = ["wheel", "touchstart", "pointerdown", "keydown"];
        const terminar = () => soltar?.();
        const mirar = new ResizeObserver(() => {
          if (volver()) terminar();
        });
        const limite = window.setTimeout(terminar, ESPERA_DE_POSICION_MS);
        soltar = () => {
          soltar = undefined;
          mirar.disconnect();
          window.clearTimeout(limite);
          for (const evento of eventos)
            window.removeEventListener(evento, terminar, { capture: true });
        };
        for (const evento of eventos)
          window.addEventListener(evento, terminar, {
            capture: true,
            passive: true,
          });
        mirar.observe(document.body);
        for (const lista of puesto.listas.keys())
          for (const hijo of lista.children) mirar.observe(hijo);
      }

      const anotar = ({ target }: Event) => {
        // Mientras se espera, lo que se mueve es el navegador, no la persona.
        if (soltar) return;
        if (target === document)
          puesto.pagina = { arriba: window.scrollY, costado: window.scrollX };
        else if (target instanceof HTMLElement)
          puesto.listas.set(target, {
            arriba: target.scrollTop,
            costado: target.scrollLeft,
          });
      };
      window.addEventListener("scroll", anotar, {
        capture: true,
        passive: true,
      });
      return () => {
        soltar?.();
        window.removeEventListener("scroll", anotar, { capture: true });
      };
    },
    /** Olvida lo que empieza así, menos la pantalla en la que se está. */
    olvidar(prefijo: string, actual: string) {
      for (const lugar of [...lugares.keys()])
        if (lugar.startsWith(prefijo) && lugar !== actual)
          lugares.delete(lugar);
    },
  };
}

/**
 * Al ir a otra pantalla y volver, se vuelve a la altura en la que se estaba
 * (SISTEMA-194, pedido del usuario). La primera vez que se entra, arriba de
 * todo. También las listas con barra propia: las de las pantallas que quedan
 * montadas (los productos de Ventas) solas; las demás, con un nombre en
 * `data-posicion`.
 *
 * Si los datos llegan un momento después y todavía no hay alto, se espera a que
 * lo haya y se acomoda en ese mismo cuadro. En cuanto la persona toca algo se
 * deja de esperar: manda ella.
 *
 * `alcance` es la empresa y la sucursal: al cambiar se olvida todo. Devuelve
 * `olvidar`, para cuando se abre una pantalla en algo puntual (una compra, un
 * chat): ahí se entra desde arriba.
 */
export function usePosicionDePantalla(alcance: string, lugar: string) {
  const [posiciones] = useState(crearPosiciones);
  const alcanceActual = useRef(alcance);
  useLayoutEffect(() => posiciones.entrar(lugar), [posiciones, lugar]);
  useLayoutEffect(() => {
    if (alcanceActual.current === alcance) return;
    alcanceActual.current = alcance;
    posiciones.olvidar("", lugar);
  }, [posiciones, alcance, lugar]);
  return useCallback(
    (prefijo: string) => posiciones.olvidar(prefijo, lugar),
    [posiciones, lugar],
  );
}
