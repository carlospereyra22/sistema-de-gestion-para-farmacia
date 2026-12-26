import { useCallback, useEffect, useRef } from "react";

import { PAUSA_ENTRE_LETRAS_MS } from "./buscar-al-escribir";
import { paginaALaQueIr } from "./pagina-que-existe";
import { useRecordado } from "./recordado";
import { useReintento } from "./use-reintento";

/**
 * Una lista por páginas del servidor (SISTEMA-206): recuerda lo último, espera
 * entre letras, va a la última página si se achicó y no pisa lo nuevo con lo
 * viejo. Con la respuesta queda el filtro con que se pidió.
 */
export function useListado<T extends { total: number; porPagina: number }, F>({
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
  const [leida, setLeida] = useRecordado<T & { filtro: F }>(clave);
  const { fallo, setFallo, intento, reintentar } = useReintento();
  const llave = JSON.stringify([filtro, pagina]);
  const ahora = useRef({ filtro, pagina, setPagina, pedir });
  ahora.current = { filtro, pagina, setPagina, pedir };
  const turno = useRef(0);
  const primera = useRef(true);
  const leer = useCallback(async () => {
    const mio = ++turno.current;
    const { filtro, pagina, setPagina, pedir } = ahora.current;
    const respuesta = await pedir(filtro, pagina);
    if (turno.current !== mio) return;
    const otra = paginaALaQueIr(pagina, respuesta.total, respuesta.porPagina);
    if (otra) return setPagina(otra);
    setFallo(false);
    setLeida({ ...respuesta, filtro });
  }, [setLeida, setFallo]);
  useEffect(() => {
    let vigente = true;
    const espera = window.setTimeout(
      () => {
        primera.current = false;
        void leer().catch(() => vigente && setFallo(true));
      },
      primera.current ? 0 : PAUSA_ENTRE_LETRAS_MS,
    );
    const turnos = turno;
    return () => {
      vigente = false;
      turnos.current++;
      window.clearTimeout(espera);
    };
  }, [llave, intento, leer, setFallo]);
  return { leida, fallo, reintentar, leer };
}
