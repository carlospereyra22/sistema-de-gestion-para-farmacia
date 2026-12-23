import { useState } from "react";

/**
 * Deja pasar un envío a la vez. Un doble clic, o un lector de códigos que manda
 * Enter dos veces, recibía la mercadería dos veces: para la API cada envío de
 * stock es un movimiento nuevo (SISTEMA-194).
 */
export function unoALaVez(avisar: (enviando: boolean) => void) {
  let enviando = false;
  return async (accion: () => Promise<void>): Promise<void> => {
    if (enviando) return;
    enviando = true;
    avisar(true);
    try {
      await accion();
    } finally {
      enviando = false;
      avisar(false);
    }
  };
}

/**
 * `unaVez(accion)` corre la acción sólo si no hay otra en curso; `enviando`
 * apaga el botón mientras tanto. En un formulario, `preventDefault` va afuera:
 * el segundo envío también lo necesita.
 */
export function useUnaVez() {
  const [enviando, setEnviando] = useState(false);
  const [unaVez] = useState(() => unoALaVez(setEnviando));
  return { enviando, unaVez };
}
