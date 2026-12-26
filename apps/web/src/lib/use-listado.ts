import { useCallback, useEffect, useRef, useState } from "react";

import { PAUSA_ENTRE_LETRAS_MS } from "./buscar-al-escribir";
import { paginaALaQueIr } from "./pagina-que-existe";
import { useRecordado } from "./recordado";
import { useReintento } from "./use-reintento";

/**
 * Una lista por páginas del servidor (SISTEMA-206): recuerda lo último, espera
 * entre letras, va a la última página si se achicó y no pisa lo nuevo con lo
 * viejo. Con la respuesta queda el filtro con que se pidió. Al volver a la
 * pantalla, lo recordado de otro filtro no se muestra: sería un instante de más.
 */
export function useListado<
  T extends { total: number; porPagina: number },
  F extends string | { buscar: string },
>({
  clave,
  filtro,
  pagina,
  setPagina,
  pedir,
}: {
  clave: string;
  filtro: F;
  pagina: number;
  setPagina: (pagina: number) => void;
  pedir: (filtro: F, pagina: number) => Promise<T>;
}) {
  const [recordada, setLeida] = useRecordado<T & { filtro: F }>(clave);
  const { fallo, setFallo, intento, reintentar } = useReintento();
  const llave = JSON.stringify([filtro, pagina]);
  const [deOtro, setDeOtro] = useState(
    () => JSON.stringify(recordada?.filtro) !== JSON.stringify(filtro),
  );
  const leida = deOtro ? undefined : recordada;
  const ahora = useRef({ filtro, pagina, setPagina, pedir });
  ahora.current = { filtro, pagina, setPagina, pedir };
  const turno = useRef(0);
  const buscado = typeof filtro === "string" ? "" : filtro.buscar;
  const buscadoAntes = useRef(buscado);
  const leer = useCallback(async () => {
    const mio = ++turno.current;
    const { filtro, pagina, setPagina, pedir } = ahora.current;
    const respuesta = await pedir(filtro, pagina);
    if (turno.current !== mio) return;
    const otra = paginaALaQueIr(pagina, respuesta.total, respuesta.porPagina);
    if (otra) return setPagina(otra);
    setFallo(false);
    setLeida({ ...respuesta, filtro });
    setDeOtro(false);
  }, [setLeida, setFallo]);
  useEffect(() => {
    let vigente = true;
    const espera = window.setTimeout(
      () => {
        buscadoAntes.current = buscado;
        void leer().catch(() => vigente && setFallo(true));
      },
      // La espera es para quien escribe, no para quien toca una pestaña.
      buscadoAntes.current === buscado ? 0 : PAUSA_ENTRE_LETRAS_MS,
    );
    const turnos = turno;
    return () => {
      vigente = false;
      turnos.current++;
      window.clearTimeout(espera);
    };
  }, [llave, buscado, intento, leer, setFallo]);
  return { leida, fallo, reintentar, leer };
}
