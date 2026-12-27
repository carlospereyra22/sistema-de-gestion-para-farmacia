import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useState,
  type RefObject,
} from "react";

/** Tapa el detalle y devuelve cómo destaparlo. Lo ponen `VentanaDeDetalle` y `Hoja`. */
export const TaparDetalle = createContext<(() => () => void) | null>(null);

/**
 * Para una ventana que se abre desde un detalle (nota de crédito, anular):
 * mientras está, el detalle no se ve, y al cerrarla vuelve. Nunca una ventana
 * encima de otra (SISTEMA-211, pedido del usuario: «popup sobre popup queda un
 * toque mal»). Fuera de un detalle no hace nada.
 */
export function useTaparDetalle(abierta = true) {
  const tapar = useContext(TaparDetalle);
  // Antes de pintar: nunca se llegan a ver las dos.
  useLayoutEffect(() => (abierta ? tapar?.() : undefined), [abierta, tapar]);
}

/** Clases de una ventana tapada: no se ve ella ni su velo, sí la que abrió. */
export const TAPADA = "invisible backdrop:bg-transparent [&_dialog]:visible";

/** Para una ventana que se abre y se cierra por su cuenta (la de un producto). */
export function useTapas() {
  const [tapas, setTapas] = useState(0);
  const tapar = useCallback(() => {
    setTapas((cuantas) => cuantas + 1);
    return () => setTapas((cuantas) => cuantas - 1);
  }, []);
  return { tapada: tapas > 0, tapar };
}

/**
 * Para el molde de una ventana: se tapa mientras haya otra abierta desde ella,
 * y si se abrió desde otra, la tapa. `tapar` va en `TaparDetalle.Provider`.
 */
export function useVentanaQueSeTapa(
  dialogo: RefObject<HTMLDialogElement | null>,
) {
  useTaparDetalle();
  const { tapada, tapar } = useTapas();
  useEffect(() => {
    const ventana = dialogo.current;
    if (!ventana) return;
    if (!ventana.open) ventana.showModal();
    // El foco va a la ventana y no a la X, que se abría con un borde negro.
    // También al volver de la que la tapaba.
    if (!tapada) ventana.focus({ preventScroll: true });
  }, [dialogo, tapada]);
  return { tapada, tapar };
}
