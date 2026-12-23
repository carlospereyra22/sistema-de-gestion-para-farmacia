import { useLayoutEffect, useRef, useState, type RefObject } from "react";

import {
  columnasDeGrilla,
  paginaEquivalente,
  PRODUCTOS_POR_PAGINA,
  productosPorPagina,
} from "./lib/paginas";

/**
 * Cuántos productos pedir para que la última fila quede completa con las
 * columnas que hay ahora en pantalla (SISTEMA-187). Las columnas dependen del
 * ancho de la grilla y del tamaño de tarjeta, así que se miden; si cambian
 * (se gira el celular, se achica la ventana), `onCambio` recibe la página en
 * la que quedan los productos que se estaban viendo.
 */
export function useProductosPorPagina(
  grilla: RefObject<HTMLElement | null>,
  onCambio: (pagina: (actual: number) => number) => void,
): number {
  const [cantidad, setCantidad] = useState(PRODUCTOS_POR_PAGINA);
  const vigente = useRef(PRODUCTOS_POR_PAGINA);
  const avisar = useRef(onCambio);
  useLayoutEffect(() => {
    avisar.current = onCambio;
  });
  useLayoutEffect(() => {
    const elemento = grilla.current;
    if (!elemento) return;
    const medir = () => {
      const nueva = productosPorPagina(
        columnasDeGrilla(getComputedStyle(elemento).gridTemplateColumns),
      );
      const anterior = vigente.current;
      if (nueva === anterior) return;
      vigente.current = nueva;
      setCantidad(nueva);
      avisar.current((actual) => paginaEquivalente(actual, anterior, nueva));
    };
    medir();
    if (typeof ResizeObserver === "undefined") return;
    const observador = new ResizeObserver(medir);
    observador.observe(elemento);
    return () => observador.disconnect();
  }, [grilla]);
  return cantidad;
}
