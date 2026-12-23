import { useEffect, useRef, useState } from "react";
import {
  getSalesHistory,
  type FiltroHistorialVentas,
  type Sale,
} from "./lib/api";
import { SinConexionError } from "./lib/api-fetch";
import { filtrarHistorialLocal } from "./lib/historial-local";
import { paginaALaQueIr } from "./lib/pagina-que-existe";
import { useRecordado } from "./lib/recordado";

export const VENTAS_POR_PAGINA = 10;

/**
 * Página del historial de ventas (SISTEMA-104). Con conexión la pide al
 * servidor, que filtra y pagina sobre todas las ventas de la sucursal (antes
 * la web veía solo las últimas 200). Las ventas de la PC sin enviar van
 * arriba de la primera página. Sin conexión filtra la copia local.
 */
export function useHistorialVentas<T extends Sale & { porEnviar?: boolean }>({
  token,
  organizationId,
  branchId,
  filtro,
  page,
  respaldo,
  actualizacion,
  onPagina,
}: {
  token: string;
  organizationId: string;
  branchId: string;
  filtro: FiltroHistorialVentas;
  page: number;
  /** Copia local más lo vendido en la PC sin enviar. */
  respaldo: readonly T[];
  /** Cambia cuando hay que volver a pedir la página (anulación, sincronización…). */
  actualizacion: unknown;
  /** La página pedida ya no existe (se anuló la última venta): a cuál ir. */
  onPagina: (pagina: number) => void;
}): {
  ventas: (T | Sale)[];
  total: number;
  /** Pidiendo una página; mientras tanto se ve la anterior. */
  cargando: boolean;
  /** Ya llegó alguna respuesta: el total se puede mostrar. */
  listo: boolean;
  sinConexion: boolean;
  /** Lo que se ve se pidió con algún filtro (no lo recién elegido). */
  conFiltros: boolean;
} {
  const clave = JSON.stringify(filtro);
  // Al volver al historial se ve lo último y se actualiza por detrás
  // (SISTEMA-194).
  const [leida, setLeida] = useRecordado<{
    ventas: Sale[];
    total: number;
    conFiltros: boolean;
  }>("historial-de-ventas", branchId, clave, page);
  const [cargando, setCargando] = useState(true);
  const [sinConexion, setSinConexion] = useState(false);
  const claveAnterior = useRef(clave);
  useEffect(() => {
    // Solo un filtro nuevo espera (al tipear un código no sale una consulta
    // por tecla); cambiar de página pide enseguida.
    const espera = claveAnterior.current === clave ? 0 : 250;
    claveAnterior.current = clave;
    let vigente = true;
    setCargando(true);
    const timer = window.setTimeout(() => {
      getSalesHistory(
        token,
        organizationId,
        branchId,
        filtro,
        page,
        VENTAS_POR_PAGINA,
      )
        .then((pagina) => {
          if (!vigente) return;
          const otra = paginaALaQueIr(page, pagina.total, VENTAS_POR_PAGINA);
          if (otra) return onPagina(otra);
          setLeida({
            ventas: pagina.items,
            total: pagina.total,
            conFiltros: Object.values(filtro).some(Boolean),
          });
          setCargando(false);
          setSinConexion(false);
        })
        .catch((causa: unknown) => {
          if (!vigente) return;
          setCargando(false);
          setSinConexion(true);
          if (!(causa instanceof SinConexionError)) console.error(causa);
        });
    }, espera);
    return () => {
      vigente = false;
      window.clearTimeout(timer);
    };
  }, [token, organizationId, branchId, clave, page, actualizacion]); // eslint-disable-line react-hooks/exhaustive-deps

  if (sinConexion) {
    // Sin servidor: la copia local filtrada y paginada en la PC.
    const locales = filtrarHistorialLocal(respaldo, filtro);
    return {
      ventas: locales.slice(
        (page - 1) * VENTAS_POR_PAGINA,
        page * VENTAS_POR_PAGINA,
      ),
      total: locales.length,
      cargando: false,
      listo: true,
      sinConexion: true,
      conFiltros: Object.values(filtro).some(Boolean),
    };
  }
  const ventas = leida?.ventas ?? [];
  const registradas = new Set(ventas.map((venta) => venta.id));
  const pendientes = filtrarHistorialLocal(
    respaldo.filter((venta) => venta.porEnviar && !registradas.has(venta.id)),
    filtro,
  );
  return {
    ventas: page === 1 ? [...pendientes, ...ventas] : ventas,
    total: (leida?.total ?? 0) + pendientes.length,
    cargando,
    listo: leida !== undefined,
    sinConexion: false,
    conFiltros: leida?.conFiltros ?? false,
  };
}
