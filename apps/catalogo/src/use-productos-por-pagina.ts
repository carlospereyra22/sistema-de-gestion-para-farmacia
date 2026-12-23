import { useLayoutEffect, useRef, type RefObject } from "react";

import { columnasDeGrilla, productosPorPagina } from "./lib/paginas";

/**
 * Cuántos productos pedir para que la última fila quede completa con las
 * columnas que hay ahora en pantalla (SISTEMA-187). Las columnas dependen del
 * ancho de la grilla y del tamaño de tarjeta, así que se miden; si cambian
 * (se gira el celular, se achica la ventana), `onCambio` recibe la cantidad
 * nueva. `cantidad` es la que se está pidiendo.
 */
export function useProductosPorPagina(
  grilla: RefObject<HTMLElement | null>,
  cantidad: number,
  onCambio: (nueva: number) => void,
): void {
  const vigente = useRef(cantidad);
  const avisar = useRef(onCambio);
  useLayoutEffect(() => {
    vigente.current = cantidad;
    avisar.current = onCambio;
  });
  useLayoutEffect(() => {
    const elemento = grilla.current;
    if (!elemento) return;
    const medir = () => {
      const nueva = productosPorPagina(
        columnasDeGrilla(getComputedStyle(elemento).gridTemplateColumns),
      );
      if (nueva === vigente.current) return;
      vigente.current = nueva;
      avisar.current(nueva);
    };
    medir();
    if (typeof ResizeObserver === "undefined") return;
    const observador = new ResizeObserver(medir);
    observador.observe(elemento);
    return () => observador.disconnect();
  }, [grilla]);
}
