import { useCallback, useEffect, useRef, useState } from "react";

import {
  getSucursalesCatalogo,
  guardarMiUbicacion,
  type PortadaCatalogo,
} from "./lib/api";
import {
  convienePedirUbicacion,
  fijarSucursalParaLaApi,
  guardarEleccion,
  leerEleccion,
  marcarUbicacionPedida,
  yaSePidioUbicacion,
  type EleccionDeEntrega,
  type ModoDeEntrega,
} from "./lib/sucursal";
import { pedirUbicacion } from "./lib/ubicacion";

const almacen = () => {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
};

/**
 * La entrega con varias sucursales (SISTEMA-173): lo que eligió el cliente,
 * la sucursal que se le manda a la API y, la primera vez, la ubicación del
 * navegador para elegir la más cercana. Cambiar la elección vuelve a pedir la
 * portada (dirección, chat) y `version` cambia para que las páginas recarguen.
 */
export function useEntrega(
  slug: string,
  portada: PortadaCatalogo | undefined,
  recargar: () => Promise<void>,
) {
  const [eleccion, setEleccion] = useState<EleccionDeEntrega | null>(() => {
    const guardada = leerEleccion(slug, almacen());
    // Antes de la primera llamada: la portada ya sale con esa sucursal.
    fijarSucursalParaLaApi(guardada?.sucursalId ?? null);
    return guardada;
  });
  const [panel, setPanel] = useState<{ inicial?: ModoDeEntrega } | null>(null);
  /** "Te mostramos X, la más cercana": aviso chico al elegirla sola. */
  const [avisoCercana, setAvisoCercana] = useState<string | null>(null);
  const modo = portada?.sucursales?.modo ?? "UNICA";
  const conSesion = Boolean(portada?.user);

  const cambiar = useCallback(
    async (nueva: EleccionDeEntrega | null) => {
      fijarSucursalParaLaApi(nueva?.sucursalId ?? null);
      setEleccion(nueva);
      guardarEleccion(slug, nueva, almacen());
      setPanel(null);
      if (conSesion)
        void guardarMiUbicacion(slug, nueva).catch(() => undefined);
      await recargar();
    },
    [slug, conSesion, recargar],
  );

  // Con sesión y nada elegido en este navegador: lo que eligió en otro.
  const adoptada = useRef(false);
  const guardadaEnServidor = portada?.sucursales?.guardada ?? null;
  useEffect(() => {
    if (adoptada.current || eleccion || modo !== "VARIAS") return;
    if (!guardadaEnServidor?.sucursalId) return;
    adoptada.current = true;
    void cambiar(guardadaEnServidor);
  }, [eleccion, modo, guardadaEnServidor, cambiar]);

  // La sucursal guardada ya no está en el catálogo: se ve lo de todas.
  const elegidaPorLaApi = portada?.sucursales?.elegida ?? null;
  // Sólo con la portada que se pidió con esa sucursal: mientras llega la
  // nueva, la anterior todavía no la tiene.
  const pedidaEnLaPortada = portada?.sucursales?.pedida ?? null;
  useEffect(() => {
    if (
      modo === "VARIAS" &&
      eleccion?.sucursalId &&
      pedidaEnLaPortada === eleccion.sucursalId &&
      !elegidaPorLaApi
    )
      void cambiar(null);
  }, [modo, eleccion, pedidaEnLaPortada, elegidaPorLaApi, cambiar]);

  // La primera vez, el navegador pregunta la ubicación (pedido del usuario)
  // y queda la sucursal más cercana. Si no la da, se ve lo de todas.
  // La respuesta del navegador puede tardar: mientras tanto la portada se
  // recarga, así que no se cancela por eso (sólo si se cierra la página o si
  // el cliente ya eligió algo a mano).
  const pedida = useRef(false);
  const montado = useRef(true);
  const eleccionActual = useRef(eleccion);
  const cambiarActual = useRef(cambiar);
  eleccionActual.current = eleccion;
  cambiarActual.current = cambiar;
  useEffect(() => {
    montado.current = true;
    return () => {
      montado.current = false;
    };
  }, []);
  useEffect(() => {
    if (pedida.current || !portada || modo !== "VARIAS") return;
    pedida.current = true;
    const permiso = async (): Promise<PermissionState | "desconocido"> => {
      try {
        return (await navigator.permissions.query({ name: "geolocation" }))
          .state;
      } catch {
        return "desconocido";
      }
    };
    void (async () => {
      if (
        !convienePedirUbicacion({
          modo,
          eleccion,
          yaPedida: yaSePidioUbicacion(slug, almacen()),
          permiso: await permiso(),
        })
      )
        return;
      marcarUbicacionPedida(slug, almacen());
      try {
        const punto = await pedirUbicacion();
        const { sucursales } = await getSucursalesCatalogo(slug, punto);
        const cercana = sucursales[0];
        if (!montado.current || !cercana || eleccionActual.current) return;
        await cambiarActual.current({
          entrega: null,
          sucursalId: cercana.id,
          direccion: null,
          latitud: punto.latitud,
          longitud: punto.longitud,
        });
        setAvisoCercana(cercana.nombre);
      } catch {
        // Sin ubicación: se ve lo de todas y el botón invita a elegir.
      }
    })();
  }, [portada, modo, eleccion, slug]);

  useEffect(() => {
    if (!avisoCercana) return;
    const espera = window.setTimeout(() => setAvisoCercana(null), 6000);
    return () => window.clearTimeout(espera);
  }, [avisoCercana]);

  return {
    modo,
    eleccion,
    sucursal: elegidaPorLaApi,
    cambiar,
    panel,
    abrir: (inicial?: ModoDeEntrega) => setPanel({ inicial }),
    cerrar: () => setPanel(null),
    avisoCercana,
    cerrarAviso: () => setAvisoCercana(null),
  };
}
