import { useCallback, useEffect, useState } from "react";

import { useMemoriaDePantallas } from "./memoria-de-pantallas";

type Cambio<T> = (
  valor: T | undefined | ((antes: T | undefined) => T | undefined),
) => void;

/**
 * `useState` para lo que contesta el servidor (SISTEMA-194): recuerda lo último
 * de cada consulta mientras no cambian la sesión, la empresa ni la sucursal. Al
 * volver a una pestaña los datos ya están y la pantalla los actualiza por
 * detrás, en lugar de vaciarse y volver a llenarse.
 *
 * La clave lleva el nombre de la consulta y sus filtros. Al cambiarlos queda lo
 * anterior hasta que llega lo nuevo (o lo recordado de esos filtros). Sólo para
 * leer: lo que se está editando no va acá.
 */
export function useRecordado<T>(
  ...clave: readonly unknown[]
): [T | undefined, Cambio<T>] {
  const memoria = useMemoriaDePantallas();
  const llave = JSON.stringify(clave);
  const recordada = memoria?.vistas?.get(llave) as T | undefined;
  const [estado, setEstado] = useState<{ llave: string; valor?: T }>(() => ({
    llave,
    valor: recordada,
  }));
  useEffect(() => {
    if (memoria && estado.valor !== undefined)
      (memoria.vistas ??= new Map()).set(estado.llave, estado.valor);
  }, [memoria, estado]);
  const cambiar = useCallback<Cambio<T>>(
    (valor) =>
      setEstado((actual) => ({
        llave,
        valor:
          typeof valor === "function"
            ? (valor as (antes: T | undefined) => T | undefined)(actual.valor)
            : valor,
      })),
    [llave],
  );
  return [
    estado.llave === llave ? estado.valor : (recordada ?? estado.valor),
    cambiar,
  ];
}
