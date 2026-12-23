import { useCallback } from "react";

import { useEnPantalla } from "./en-pantalla";

/**
 * Lo que queda en el formulario cuando contesta el servidor: lo nuevo, salvo
 * que haya cambios sin guardar sobre lo que se había leído. Si contestó lo
 * mismo que ya se tenía no se toca: un renglón recién agregado, todavía vacío,
 * no cuenta como cambio y desaparecía.
 */
export function borradorAlRecibir<L, B>(
  antes: { leido: L | undefined; borrador: B | undefined },
  nuevo: L,
  paraEditar: (leido: L) => B,
  firma: (borrador: B) => string = JSON.stringify,
): B {
  const llegado = paraEditar(nuevo);
  if (antes.leido === undefined || antes.borrador === undefined) return llegado;
  const tenia = firma(paraEditar(antes.leido));
  return firma(antes.borrador) !== tenia || firma(llegado) === tenia
    ? antes.borrador
    : llegado;
}

/**
 * Un formulario de algo que está guardado en el servidor (SISTEMA-194): se abre
 * con lo último que se leyó y se actualiza por detrás. Lo escrito sin guardar
 * sigue al ir a otra pantalla y volver, y no lo pisa lo que llega después.
 */
export function useBorrador<L, B>(
  clave: string,
  paraEditar: (leido: L) => B,
  firma?: (borrador: B) => string,
) {
  const [{ leido, borrador }, poner] = useEnPantalla<{
    leido: L | undefined;
    borrador: B | undefined;
  }>(`borrador.${clave}`, { leido: undefined, borrador: undefined });
  /** Llegó del servidor: no pisa lo que se está escribiendo. */
  const recibir = useCallback(
    (nuevo: L) =>
      poner((antes) => ({
        leido: nuevo,
        borrador: borradorAlRecibir(antes, nuevo, paraEditar, firma),
      })),
    [poner, paraEditar, firma],
  );
  /** Se guardó: el formulario queda como lo devolvió el servidor. */
  const guardado = useCallback(
    (nuevo: L) => poner({ leido: nuevo, borrador: paraEditar(nuevo) }),
    [poner, paraEditar],
  );
  const cambiar = useCallback(
    (cambio: B | ((actual: B) => B)) =>
      poner((antes) =>
        typeof cambio !== "function"
          ? { ...antes, borrador: cambio }
          : antes.borrador === undefined
            ? antes
            : {
                ...antes,
                borrador: (cambio as (actual: B) => B)(antes.borrador),
              },
      ),
    [poner],
  );
  return { leido, borrador, recibir, guardado, cambiar };
}
