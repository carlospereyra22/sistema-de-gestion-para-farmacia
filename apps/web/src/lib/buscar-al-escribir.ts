import { useCallback, useEffect, useRef, useState } from "react";

// Buscadores que preguntan al servidor mientras se escribe (SISTEMA-194,
// pedido del usuario: «aparecen de la nada las palabras No hay productos»).
// Quien escribe tiene que saber si la respuesta ya llegó: hasta entonces no se
// puede decir que no hay coincidencias.

/** Entre letras se espera esto: escribir rápido hace una sola consulta. */
export const PAUSA_ENTRE_LETRAS_MS = 200;

/**
 * Lo que recibe un buscador con lo escrito. Si pregunta al servidor devuelve
 * una promesa que se cumple cuando llegó la respuesta.
 */
export type AlEscribir = (texto: string) => Promise<unknown> | undefined | void;

/**
 * `buscar` con una pausa entre letras. La promesa de una letra que quedó vieja
 * no se cumple nunca: vale la última. Sin `buscar` (sin conexión) no pregunta.
 */
export function useBuscarAlEscribir(
  buscar: ((texto: string) => Promise<unknown>) | undefined,
): (texto: string) => Promise<unknown> | undefined {
  const reloj = useRef<number | undefined>(undefined);
  const ultimo = useRef(buscar);
  ultimo.current = buscar;
  useEffect(() => () => window.clearTimeout(reloj.current), []);
  return useCallback((texto: string) => {
    window.clearTimeout(reloj.current);
    if (!ultimo.current || !texto.trim()) return undefined;
    return new Promise((listo, fallo) => {
      reloj.current = window.setTimeout(() => {
        void (ultimo.current?.(texto) ?? Promise.resolve()).then(listo, fallo);
      }, PAUSA_ENTRE_LETRAS_MS);
    });
  }, []);
}

export type EstadoDeBusqueda = "buscando" | "fallo" | "lista";

/** Sigue la respuesta de lo último que se escribió. */
export function seguidorDeBusqueda(avisar: (estado: EstadoDeBusqueda) => void) {
  let turno = 0;
  return (respuesta: Promise<unknown> | undefined | void) => {
    const mio = ++turno;
    if (!respuesta) return avisar("lista");
    avisar("buscando");
    void respuesta.then(
      () => mio === turno && avisar("lista"),
      () => mio === turno && avisar("fallo"),
    );
  };
}

/** `inicial`: "buscando" si el buscador se abre ya con algo escrito. */
export function useEstadoDeBusqueda(inicial: EstadoDeBusqueda = "lista") {
  const [estado, setEstado] = useState(inicial);
  const [seguir] = useState(() => seguidorDeBusqueda(setEstado));
  return { estado, seguir };
}
