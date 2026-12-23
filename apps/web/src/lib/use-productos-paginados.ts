import { consultarInicio } from "./lectura-de-inicio";
import { pedirPaginaProductos } from "./pagina-productos";
import { recordarRespuesta, ultimaRespuesta } from "./en-pantalla";
import { useMemoriaDePantallas } from "./memoria-de-pantallas";
import { useEffect, useMemo, useRef, useState } from "react";

import type { CatalogProduct, InventoryCosts, StockLot } from "./api";
import type { GrupoDeModelo } from "./modelos";
import { paginaALaQueIr } from "./pagina-que-existe";
import { enFondo } from "./pedidos-de-pantalla";
import { SinConexionError } from "./api-fetch";
import {
  buscarProductos,
  metricasDeProductos,
  productosDeLista,
  type FiltrosDeProductos,
  type MetricasDeProductos,
  type PaginaDeLista,
  type PaginaDeProductos,
} from "./productos-api";

// Productos de una página, buscados en el servidor (SISTEMA-177). Mientras se
// escribe espera 250 ms; cada pedido nuevo cancela el anterior y la página
// anterior se sigue viendo hasta que llega la nueva (sin titileos).

/** Espera antes de buscar mientras se escribe. */
export const ESPERA_AL_ESCRIBIR_MS = 250;

export type ProductosPaginados = {
  pagina: PaginaDeProductos | null;
  /** Lotes con stock de los productos de la página. */
  lotes: StockLot[];
  costos: InventoryCosts | undefined;
  precios: { listaId: string; porProducto: Map<string, string | null> } | null;
  metricas: MetricasDeProductos | null;
  cargando: boolean;
  /** Sin conexión: la pantalla filtra lo que tiene la PC. */
  sinConexion: boolean;
  error: string;
  /** Lo que hay es de estos filtros y de esta página (SISTEMA-194). */
  alDia: boolean;
  /**
   * Con qué filtros se contestó lo que hay: mientras llega lo nuevo, las filas
   * y el cartel de vacío siguen siendo los de esa respuesta (SISTEMA-194).
   */
  filtros: FiltrosDeProductos | null;
};

/** Los filtros van primeros en la clave de una página. */
export function filtrosDeLaClave(clave: string): FiltrosDeProductos | null {
  return clave ? (JSON.parse(clave) as [FiltrosDeProductos])[0] : null;
}

/** Si cambió sólo lo que se escribe (texto o lote): conviene esperar. */
export function cambioDeEscritura(
  antes: FiltrosDeProductos | undefined,
  ahora: FiltrosDeProductos,
) {
  if (!antes) return false;
  const { texto: t1, lote: l1, ...resto1 } = antes;
  const { texto: t2, lote: l2, ...resto2 } = ahora;
  return (
    (t1 ?? "") + "|" + (l1 ?? "") !== (t2 ?? "") + "|" + (l2 ?? "") &&
    JSON.stringify(resto1) === JSON.stringify(resto2)
  );
}

export function useProductosPaginados({
  token,
  organizationId,
  branchId,
  filtros,
  pagina,
  porPagina,
  verCostos,
  priceListId,
  recarga,
  activo = true,
  recordar = false,
  revision = "",
  onPagina,
}: {
  /** La página pedida ya no existe (la lista se achicó): a cuál ir. */
  onPagina?: (pagina: number) => void;
  /** Es la primera página sin filtros: la que se prepara de antemano. */
  recordar?: boolean;
  revision?: string;
  token: string;
  organizationId: string;
  branchId: string;
  filtros: FiltrosDeProductos;
  pagina: number;
  porPagina: number;
  verCostos: boolean;
  priceListId: string;
  /** Cambia cuando hay que volver a pedir lo mismo (se guardó un producto). */
  recarga: unknown;
  activo?: boolean;
}): ProductosPaginados {
  const memoria = useMemoriaDePantallas();
  const clave = JSON.stringify([
    filtros,
    pagina,
    porPagina,
    branchId,
    verCostos,
    priceListId,
  ]);
  const inicio = memoria?.productos;
  const base =
    recordar && pagina === 1 && porPagina === 10 && !priceListId
      ? inicio?.pagina
      : undefined;
  // Otra página o con filtros: al volver, lo último que se vio de eso mismo.
  const anterior = () =>
    base
      ? undefined
      : ultimaRespuesta<DatosDePagina>(memoria, "productos", clave);
  const inicial = (): EstadoDePagina => ({
    clave: base?.datos || anterior() ? clave : "",
    pagina: null,
    lotes: [],
    costos: undefined,
    precios: null,
    ...anterior(),
    ...base?.datos,
    metricas: inicio?.metricas.datos ?? null,
    cargando: true,
    sinConexion: false,
    error: "",
  });
  const [estado, setEstado] = useState<EstadoDePagina>(inicial);
  const [alcance, setAlcance] = useState(inicio);
  if (alcance !== inicio) {
    setAlcance(inicio);
    setEstado(inicial());
  }
  const ultimosFiltros = useRef<FiltrosDeProductos | undefined>(undefined);

  useEffect(() => {
    if (!activo) return;
    const controlador = new AbortController();
    const signal = controlador.signal;
    const espera = cambioDeEscritura(ultimosFiltros.current, filtros)
      ? ESPERA_AL_ESCRIBIR_MS
      : 0;
    ultimosFiltros.current = filtros;
    setEstado((actual) => ({
      ...actual,
      ...(base?.datos ? { ...base.datos, clave } : undefined),
      cargando: true,
      error: "",
    }));
    const cargar = async () => {
      try {
        const datos = await (base
          ? consultarInicio(base, revision, () =>
              pedirPaginaProductos(token, organizationId, branchId, verCostos),
            )
          : pedirPaginaProductos(
              token,
              organizationId,
              branchId,
              verCostos,
              filtros,
              pagina,
              porPagina,
              priceListId,
              signal,
            ));
        if (signal.aborted) return;
        const otra = paginaALaQueIr(pagina, datos.pagina.total, porPagina);
        if (otra && onPagina) return onPagina(otra);
        if (!base) recordarRespuesta(memoria, "productos", clave, datos);
        setEstado((actual) => ({
          ...actual,
          ...datos,
          clave,
          cargando: false,
          sinConexion: false,
          error: "",
        }));
      } catch (causa) {
        if (signal.aborted) return;
        // Con un corte queda esperando con la página que había (SISTEMA-194):
        // se vuelve a pedir sola cuando vuelve, o la pantalla pasa a la copia
        // de la PC.
        setEstado((actual) =>
          causa instanceof SinConexionError
            ? { ...actual, sinConexion: true }
            : {
                ...actual,
                cargando: false,
                sinConexion: false,
                error:
                  causa instanceof Error
                    ? causa.message
                    : "No se pudieron buscar los productos.",
              },
        );
      }
    };
    const temporizador = espera
      ? window.setTimeout(() => void cargar(), espera)
      : undefined;
    if (!espera) void cargar();
    return () => {
      window.clearTimeout(temporizador);
      controlador.abort();
    };
    // La clave resume filtros, página y sucursal.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    clave,
    token,
    organizationId,
    verCostos,
    priceListId,
    recarga,
    activo,
    base,
    revision,
  ]);

  // Los indicadores de arriba no dependen de los filtros: por sucursal.
  useEffect(() => {
    if (!activo) return;
    const controlador = new AbortController();
    const leer = (signal?: AbortSignal) =>
      metricasDeProductos(token, organizationId, branchId, signal);
    const pedido = inicio
      ? consultarInicio(inicio.metricas, revision, leer)
      : leer(controlador.signal);
    void pedido
      .then((metricas) => {
        if (!controlador.signal.aborted)
          setEstado((actual) => ({ ...actual, metricas }));
      })
      .catch(() => {
        // Una lectura fallida conserva el último resumen de esta sucursal.
      });
    return () => controlador.abort();
  }, [token, organizationId, branchId, recarga, activo, inicio, revision]);

  const respondidos = useMemo(
    () => filtrosDeLaClave(estado.clave),
    [estado.clave],
  );
  return { ...estado, alDia: estado.clave === clave, filtros: respondidos };
}

type DatosDePagina = Awaited<ReturnType<typeof pedirPaginaProductos>>;
type EstadoDePagina = Omit<ProductosPaginados, "alDia" | "filtros"> & {
  clave: string;
};

export type ProductosDeLista = {
  /** La página es de estos filtros, este número y esta lista. */
  alDia: boolean;
  pagina: PaginaDeLista | null;
  cargando: boolean;
  sinConexion: boolean;
  error: string;
};

/**
 * Una página de los productos de una lista de precios, del servidor
 * (SISTEMA-177). Igual que `useProductosPaginados`: espera mientras se
 * escribe, cancela el pedido anterior y conserva la página hasta la nueva.
 */
export function useProductosDeLista({
  token,
  organizationId,
  priceListId,
  filtros,
  pagina,
  porPagina,
  recarga,
  activo = true,
  precargar = false,
  onPagina,
}: {
  /** La página pedida ya no existe (la lista se achicó): a cuál ir. */
  onPagina?: (pagina: number) => void;
  precargar?: boolean;
  token: string;
  organizationId: string;
  priceListId: string;
  filtros: FiltrosDeProductos;
  pagina: number;
  porPagina: number;
  recarga: unknown;
  activo?: boolean;
}): ProductosDeLista {
  const memoria = useMemoriaDePantallas();
  const clave = JSON.stringify([filtros, pagina, porPagina, priceListId]);
  const [estado, setEstado] = useState<
    Omit<ProductosDeLista, "alDia"> & { clave: string }
  >(() => {
    const anterior = ultimaRespuesta<PaginaDeLista>(memoria, "lista", clave);
    return {
      clave: anterior ? clave : "",
      pagina: anterior ?? null,
      cargando: true,
      sinConexion: false,
      error: "",
    };
  });
  const ultimosFiltros = useRef<FiltrosDeProductos | undefined>(undefined);
  const ultimaLista = useRef("");
  const preparada = useRef(false);
  useEffect(() => {
    if (!priceListId || (!activo && (!precargar || preparada.current))) return;
    const controlador = new AbortController();
    // La primera vez no hay «anterior»: puede estar lo recordado de ésta.
    const otraLista =
      ultimaLista.current !== "" && ultimaLista.current !== priceListId;
    ultimaLista.current = priceListId;
    const espera =
      !otraLista && cambioDeEscritura(ultimosFiltros.current, filtros)
        ? ESPERA_AL_ESCRIBIR_MS
        : 0;
    ultimosFiltros.current = filtros;
    // Al cambiar de lista no se muestra la página de la anterior.
    setEstado((actual) => ({
      ...actual,
      pagina: otraLista ? null : actual.pagina,
      cargando: true,
      error: "",
    }));
    const temporizador = window.setTimeout(() => {
      const pedir = () =>
        productosDeLista(
          token,
          organizationId,
          priceListId,
          filtros,
          pagina,
          porPagina,
          false,
          controlador.signal,
        );
      void (
        activo
          ? pedir()
          : enFondo(
              () => {
                controlador.signal.throwIfAborted();
                return pedir();
              },
              "inicial",
              "Listas de precios",
            )
      )
        .then((resultado) => {
          if (controlador.signal.aborted) return;
          preparada.current = true;
          const otra = paginaALaQueIr(pagina, resultado.total, porPagina);
          if (otra && onPagina) return onPagina(otra);
          recordarRespuesta(memoria, "lista", clave, resultado);
          setEstado({
            clave,
            pagina: resultado,
            cargando: false,
            sinConexion: false,
            error: "",
          });
        })
        .catch((causa: unknown) => {
          if (controlador.signal.aborted) return;
          setEstado((actual) =>
            causa instanceof SinConexionError
              ? { ...actual, sinConexion: true }
              : {
                  ...actual,
                  cargando: false,
                  sinConexion: false,
                  error:
                    causa instanceof Error
                      ? causa.message
                      : "No se pudieron cargar los productos de la lista.",
                },
          );
        });
    }, espera);
    return () => {
      window.clearTimeout(temporizador);
      controlador.abort();
    };
    // La clave resume filtros, página y lista.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clave, token, organizationId, recarga, activo, precargar]);
  return { ...estado, alDia: estado.clave === clave };
}

export type BusquedaDeVenta = {
  /** Los resultados corresponden al texto y a los filtros actuales. */
  vigente: boolean;
  /** Ids encontrados, en el orden del servidor; null hasta la primera respuesta. */
  ids: string[] | null;
  /** Los productos encontrados, completos (SISTEMA-177). */
  productos: CatalogProduct[];
  /** Modelos con talles y colores, un renglón cada uno (SISTEMA-184). */
  grupos: GrupoDeModelo[];
  total: number;
  sinConexion: boolean;
  /** La búsqueda falló: no es lo mismo que no encontrar nada (SISTEMA-194). */
  error: string;
};

const SIN_GRUPOS: GrupoDeModelo[] = [];
/** Productos que muestra la búsqueda de Ventas como máximo. */
export const RESULTADOS_DE_VENTA = 100;

/**
 * Búsqueda de Ventas en el servidor (SISTEMA-177): con conexión no se filtra
 * el catálogo entero en cada letra. Mientras llega la respuesta se siguen
 * viendo los resultados anteriores; sin conexión, la pantalla filtra lo que
 * tiene la PC.
 */
export function useBusquedaDeVenta({
  token,
  organizationId,
  branchId,
  texto,
  categoryId,
  soloConStock,
  soloGenericos,
  porModelo = false,
  recarga = 0,
  activo,
}: {
  token: string;
  organizationId: string;
  branchId: string;
  texto: string;
  categoryId: string;
  soloConStock: boolean;
  soloGenericos: boolean;
  /** Sólo en empresas sin medicamentos: una farmacia no tiene modelos. */
  porModelo?: boolean;
  /** Cambia para volver a buscar lo mismo, después de una falla. */
  recarga?: number;
  activo: boolean;
}): BusquedaDeVenta {
  const clave = JSON.stringify([
    organizationId,
    branchId,
    texto,
    categoryId,
    soloConStock,
    soloGenericos,
  ]);
  const [estado, setEstado] = useState<
    Omit<BusquedaDeVenta, "vigente"> & { clave?: string }
  >({
    ids: null,
    productos: [],
    grupos: SIN_GRUPOS,
    total: 0,
    sinConexion: false,
    error: "",
  });
  const ultimoTexto = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (!activo) return;
    const controlador = new AbortController();
    // Esperar sólo mientras se escribe (no al tocar un filtro).
    const espera =
      ultimoTexto.current !== undefined && ultimoTexto.current !== texto
        ? 150
        : 0;
    ultimoTexto.current = texto;
    // Después de una falla se vuelve a esperar: el error viejo ya no vale.
    setEstado((actual) =>
      actual.error ? { ...actual, ids: null, error: "" } : actual,
    );
    const temporizador = window.setTimeout(() => {
      buscarProductos(
        token,
        organizationId,
        branchId,
        {
          texto,
          categoryId,
          stock: soloConStock ? "available" : undefined,
          generico: soloGenericos,
          agrupar: porModelo,
        },
        1,
        RESULTADOS_DE_VENTA,
        controlador.signal,
      )
        .then((resultado) => {
          if (!controlador.signal.aborted)
            setEstado({
              clave,
              ids: resultado.items.map((producto) => producto.id),
              productos: resultado.items,
              grupos: resultado.grupos ?? SIN_GRUPOS,
              total: resultado.total,
              sinConexion: false,
              error: "",
            });
        })
        .catch((causa: unknown) => {
          if (controlador.signal.aborted) return;
          // Con un corte queda lo que había; al volver se busca de nuevo.
          if (causa instanceof SinConexionError)
            setEstado((actual) => ({ ...actual, sinConexion: true }));
          else
            setEstado({
              clave,
              ids: [],
              productos: [],
              grupos: SIN_GRUPOS,
              total: 0,
              sinConexion: false,
              error:
                causa instanceof Error
                  ? causa.message
                  : "No se pudo buscar. Probá de nuevo.",
            });
        });
    }, espera);
    return () => {
      window.clearTimeout(temporizador);
      controlador.abort();
    };
  }, [
    token,
    organizationId,
    branchId,
    texto,
    categoryId,
    soloConStock,
    soloGenericos,
    porModelo,
    recarga,
    activo,
    clave,
  ]);
  return { ...estado, vigente: estado.clave === clave };
}
