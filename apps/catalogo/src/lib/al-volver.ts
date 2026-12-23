import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useState,
  type Dispatch,
  type SetStateAction,
} from "react";
import {
  useLocation,
  useNavigationType,
  type Location,
} from "react-router-dom";

import { recordado, recordar } from "./recuerdo";

/**
 * Volver a una página del catálogo como se la dejó (SISTEMA-194, pedido del
 * usuario: "que si voy a otra página y vuelvo todo siga bien"). Con Atrás o con
 * «Seguir comprando» se vuelve a la misma página de productos, con sus filtros
 * y a la misma altura; un enlace común sigue entrando desde arriba.
 *
 * Se guarda por entrada del historial del navegador y en la sesión de la
 * pestaña, así sigue también al recargar o al volver de pagar en otro sitio.
 */
type Entrada = {
  direccion: string;
  arriba: number;
  puesto?: Record<string, unknown>;
};
type Lugar = Pick<Location, "key" | "pathname" | "search" | "state">;

const GUARDADO = "catalogo-al-volver";
/** Cuántas entradas se conservan: alcanza para ir muy atrás. */
const ENTRADAS = 60;
/** Cuánto se espera a que la página tenga alto suficiente para volver. */
const ESPERA_MS = 4000;

const direccionDe = ({
  pathname,
  search,
}: Pick<Lugar, "pathname" | "search">) => pathname + search;

/** Lo que lleva el enlace «Seguir comprando»: a qué entrada vuelve. */
const vuelveA = (state: unknown): string | undefined => {
  const clave =
    typeof state === "object" && state !== null
      ? (state as { vuelveA?: unknown }).vuelveA
      : undefined;
  return typeof clave === "string" ? clave : undefined;
};

export function crearHistorial(almacen?: Pick<Storage, "getItem" | "setItem">) {
  let entradas = new Map<string, Entrada>();
  let comprando: { clave: string; direccion: string } | undefined;
  let ruta: string | undefined;
  try {
    const leido = JSON.parse(almacen?.getItem(GUARDADO) ?? "null") as {
      entradas: [string, Entrada][];
      comprando?: typeof comprando;
    } | null;
    if (leido) {
      entradas = new Map(leido.entradas);
      comprando = leido.comprando;
    }
  } catch {
    // Sin almacenamiento o ilegible: arranca de cero.
  }

  /** La entrada a la que se vuelve, si se está volviendo a una. */
  const anterior = (lugar: Lugar, tipo: string): Entrada | undefined => {
    const clave = tipo === "POP" ? lugar.key : vuelveA(lugar.state);
    const entrada = clave === undefined ? undefined : entradas.get(clave);
    return entrada?.direccion === direccionDe(lugar) ? entrada : undefined;
  };
  const entradaDe = (lugar: Lugar): Entrada => {
    const direccion = direccionDe(lugar);
    let entrada = entradas.get(lugar.key);
    if (entrada?.direccion !== direccion) entrada = { direccion, arriba: 0 };
    // Se reordena: las que más se tardan en volver a ver se olvidan primero.
    entradas.delete(lugar.key);
    entradas.set(lugar.key, entrada);
    for (const vieja of entradas.keys()) {
      if (entradas.size <= ENTRADAS) break;
      entradas.delete(vieja);
    }
    return entrada;
  };

  return {
    puesto: <T extends object>(lugar: Lugar, tipo: string) =>
      anterior(lugar, tipo)?.puesto as Partial<T> | undefined,
    /** Los productos que se están viendo: a ellos lleva «Seguir comprando». */
    anotarProductos(lugar: Lugar, puesto: object) {
      entradaDe(lugar).puesto = { ...puesto };
      comprando = { clave: lugar.key, direccion: direccionDe(lugar) };
    },
    ultimosProductos: (raiz: string) =>
      comprando &&
      (comprando.direccion === raiz ||
        comprando.direccion.startsWith(`${raiz}/`) ||
        comprando.direccion.startsWith(`${raiz}?`))
        ? comprando
        : undefined,
    /** Se entró a una página: la acomoda y anota. Devuelve cómo soltarla. */
    entrar(lugar: Lugar, tipo: string) {
      const vuelta = anterior(lugar, tipo)?.arriba;
      const otraPagina = ruta !== lugar.pathname;
      ruta = lugar.pathname;
      const entrada = entradaDe(lugar);
      const irA = (arriba: number) =>
        window.scrollTo({ top: arriba, behavior: "instant" });

      let soltar: (() => void) | undefined;
      if (vuelta !== undefined) {
        const volver = () => {
          irA(vuelta);
          return Math.abs(window.scrollY - vuelta) <= 1;
        };
        entrada.arriba = vuelta;
        if (!volver() && typeof ResizeObserver !== "undefined") {
          // Todavía no hay alto: se acomoda en el mismo cuadro en que lo haya.
          const eventos = ["wheel", "touchstart", "pointerdown", "keydown"];
          const terminar = () => soltar?.();
          const mirar = new ResizeObserver(() => {
            if (volver()) terminar();
          });
          const limite = window.setTimeout(terminar, ESPERA_MS);
          soltar = () => {
            soltar = undefined;
            mirar.disconnect();
            window.clearTimeout(limite);
            for (const evento of eventos)
              window.removeEventListener(evento, terminar, { capture: true });
          };
          // En cuanto la persona toca algo, manda ella.
          for (const evento of eventos)
            window.addEventListener(evento, terminar, {
              capture: true,
              passive: true,
            });
          mirar.observe(document.body);
        }
      } else if (otraPagina) irA(0);
      else entrada.arriba = window.scrollY;

      const anotar = () => {
        if (!soltar) entrada.arriba = window.scrollY;
      };
      window.addEventListener("scroll", anotar, { passive: true });
      return () => {
        soltar?.();
        window.removeEventListener("scroll", anotar);
      };
    },
    guardar() {
      try {
        almacen?.setItem(
          GUARDADO,
          JSON.stringify({ entradas: [...entradas], comprando }),
        );
      } catch {
        // Sin lugar: al recargar se entra desde arriba.
      }
    },
  };
}

const almacen = () => {
  try {
    return window.sessionStorage;
  } catch {
    return undefined;
  }
};
let unico: ReturnType<typeof crearHistorial> | undefined;
const historial = () => (unico ??= crearHistorial(almacen()));

/** Cada página nueva arranca arriba; al volver, a la altura en la que quedó. */
export function usePosicionAlVolver() {
  const lugar = useLocation();
  const tipo = useNavigationType();
  useLayoutEffect(() => historial().entrar(lugar, tipo), [lugar, tipo]);
  useEffect(() => {
    // El navegador movería la página que se está dejando, antes de cambiarla.
    const { history } = window;
    const antes = history.scrollRestoration;
    history.scrollRestoration = "manual";
    const guardar = () => historial().guardar();
    window.addEventListener("pagehide", guardar);
    return () => {
      history.scrollRestoration = antes;
      window.removeEventListener("pagehide", guardar);
    };
  }, []);
}

/**
 * La página y los interruptores de una lista de productos. Con otros filtros se
 * va a la primera página; al volver, a la que se había dejado.
 */
export function usePuestoDeProductos<T extends { pagina: number }>(
  /** Los filtros de la dirección: si cambian, es otra lista. */
  filtros: string,
  inicial: T,
): [T, (cambio: (actual: T) => Partial<T>) => void] {
  const lugar = useLocation();
  const tipo = useNavigationType();
  const [guardado, setGuardado] = useState(() => ({
    clave: lugar.key,
    filtros,
    valor: { ...inicial, ...historial().puesto<T>(lugar, tipo) },
  }));
  let actual = guardado;
  if (guardado.clave !== lugar.key || guardado.filtros !== filtros) {
    const vuelta =
      guardado.clave !== lugar.key
        ? historial().puesto<T>(lugar, tipo)
        : undefined;
    actual = {
      clave: lugar.key,
      filtros,
      valor: {
        ...guardado.valor,
        ...(vuelta ?? (guardado.filtros !== filtros ? { pagina: 1 } : {})),
      },
    };
    setGuardado(actual);
  }
  const { valor } = actual;
  useEffect(() => {
    historial().anotarProductos(lugar, valor);
  }, [lugar, valor]);
  const cambiar = useCallback(
    (cambio: (actual: T) => Partial<T>) =>
      setGuardado((antes) => ({
        ...antes,
        valor: { ...antes.valor, ...cambio(antes.valor) },
      })),
    [],
  );
  return [valor, cambiar];
}

/** «Seguir comprando»: a los productos que se estaban viendo, como estaban. */
export function useSeguirComprando(
  slug: string,
  rutaCatalogo: string,
): { to: string; state?: { vuelveA: string } } {
  const [ultimos] = useState(() => historial().ultimosProductos(`/${slug}`));
  return ultimos
    ? { to: ultimos.direccion, state: { vuelveA: ultimos.clave } }
    : { to: rutaCatalogo };
}

/**
 * `useState` para lo que se escribió o se eligió en una página (las notas del
 * pedido, un filtro): sigue al ir a otra y volver. Vive en memoria: se pierde
 * al recargar. La clave, con `claveDeRecuerdo`: es de cada cliente.
 */
export function useQueda<T>(
  clave: string,
  inicial: T | (() => T),
): [T, Dispatch<SetStateAction<T>>] {
  const [valor, setValor] = useState<T>(() => {
    const quedo = recordado<{ valor: T }>(`queda:${clave}`);
    if (quedo) return quedo.valor;
    return typeof inicial === "function" ? (inicial as () => T)() : inicial;
  });
  useEffect(() => recordar(`queda:${clave}`, { valor }), [clave, valor]);
  return [valor, setValor];
}
