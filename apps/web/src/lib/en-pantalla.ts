import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from "react";

import {
  useMemoriaDePantallas,
  type MemoriaDePantallas,
} from "./memoria-de-pantallas";

/**
 * `useState` para lo que la persona deja puesto en una pantalla: la página, lo
 * que buscó, los filtros, la pestaña (SISTEMA-194, pedido del usuario: "que si
 * voy a otra página y vuelvo todo siga bien"). La pantalla se desmonta al
 * salir; al volver arranca con lo mismo en lugar de la página 1 y sin filtros.
 *
 * Se olvida al cambiar de sesión, empresa o sucursal, y al recargar. No va para
 * ventanas abiertas, avisos ni datos del servidor (para ésos, `useRecordado`).
 *
 * Lo que se cambia cuando la pantalla ya se cerró también queda: si se guarda y
 * se va a otra antes de que conteste, al volver el formulario está vacío y no
 * con lo que ya se registró.
 *
 * Cuidado con un efecto que vuelve a la página 1 «al cambiar el filtro»: también
 * corre al montar y borraría la página recordada. Que lo haga quien cambia el
 * filtro.
 */
export function useEnPantalla<T>(
  /** Sin clave no se recuerda: es un `useState` común. */
  clave: string | undefined,
  inicial: T | (() => T),
): [T, Dispatch<SetStateAction<T>>] {
  const memoria = useMemoriaDePantallas();
  const leer = (): Puesto<T> => {
    const vistas = clave ? memoria?.vistas : undefined;
    const lugar = lugarDe(clave ?? "");
    return {
      clave,
      valor: vistas?.has(lugar)
        ? (vistas.get(lugar) as T)
        : typeof inicial === "function"
          ? (inicial as () => T)()
          : inicial,
    };
  };
  const [guardado, setGuardado] = useState(leer);
  // Con otra clave (otra sucursal) es otro dato: el de ésa, no el de la anterior.
  let puesto = guardado;
  if (guardado.clave !== clave) {
    puesto = leer();
    setGuardado(puesto);
  }
  useEffect(() => {
    if (memoria && puesto.clave)
      (memoria.vistas ??= new Map()).set(lugarDe(puesto.clave), puesto.valor);
  }, [memoria, puesto]);
  const abierta = useRef(true);
  useEffect(() => {
    abierta.current = true;
    return () => {
      abierta.current = false;
    };
  }, []);
  const cambiar = useCallback<Dispatch<SetStateAction<T>>>(
    (accion) => {
      if (!abierta.current) cambiarGuardado(memoria?.vistas, clave, accion);
      else
        setGuardado((antes) => {
          const valor =
            typeof accion === "function"
              ? (accion as (antes: T) => T)(antes.valor)
              : accion;
          return Object.is(valor, antes.valor) ? antes : { ...antes, valor };
        });
    },
    [memoria, clave],
  );
  return [puesto.valor, cambiar];
}

type Puesto<T> = { clave: string | undefined; valor: T };

/**
 * Una marca de `useRef` («hay cambios sin guardar») que acompaña a lo que se
 * recuerda con `useEnPantalla`: al volver, lo que llega del servidor no pisa lo
 * que se dejó escrito.
 */
export function useMarcaEnPantalla(clave: string): { current: boolean } {
  const memoria = useMemoriaDePantallas();
  const [marca] = useState(() => crearMarca(memoria, clave));
  return marca;
}

export function crearMarca(
  memoria: MemoriaDePantallas | null,
  clave: string,
): { current: boolean } {
  const lugar = lugarDe(clave);
  let puesta = memoria?.vistas?.get(lugar) === true;
  return {
    get current() {
      return puesta;
    },
    set current(nueva: boolean) {
      puesta = nueva;
      if (memoria) (memoria.vistas ??= new Map()).set(lugar, nueva);
    },
  };
}

/** Cambia lo recordado de una pantalla que ya no está. */
export function cambiarGuardado<T>(
  vistas: Map<string, unknown> | undefined,
  clave: string | undefined,
  accion: SetStateAction<T>,
) {
  const lugar = lugarDe(clave ?? "");
  if (!clave || !vistas?.has(lugar)) return;
  vistas.set(
    lugar,
    typeof accion === "function"
      ? (accion as (antes: T) => T)(vistas.get(lugar) as T)
      : accion,
  );
}

const lugarDe = (clave: string) => `puesto:${clave}`;

/**
 * Lo último que contestó el servidor en una lista que se pide por páginas, con
 * la consulta a la que corresponde: al volver con los mismos filtros se ve
 * enseguida, y se actualiza por detrás. Guarda una sola por lista.
 */
export function ultimaRespuesta<T>(
  memoria: MemoriaDePantallas | null,
  lista: string,
  consulta: string,
): T | undefined {
  const guardada = memoria?.vistas?.get(`respuesta:${lista}`) as
    { consulta: string; datos: T } | undefined;
  return guardada?.consulta === consulta ? guardada.datos : undefined;
}

export function recordarRespuesta(
  memoria: MemoriaDePantallas | null,
  lista: string,
  consulta: string,
  datos: unknown,
) {
  if (memoria)
    (memoria.vistas ??= new Map()).set(`respuesta:${lista}`, {
      consulta,
      datos,
    });
}
