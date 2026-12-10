import { useCallback, useEffect, useRef, useState } from "react";

import { TOKEN_SIN_CONEXION } from "./lib/cache-local";
import { avisoDeMensajeNuevo } from "./lib/mensajes";
import { mensajesApi } from "./lib/mensajes-api";

/** Lo dispara Mensajes al leer una conversación: el contador se pone al día. */
export const EVENTO_MENSAJES_LEIDOS = "drogueria:mensajes-leidos";
const CADA_MS = 15_000;

export type AvisoMensaje = { titulo: string; mensaje: string; chatId: string };

/**
 * Chats con mensajes sin leer (DRO-39): numerito del menú Mensajes, renglón de
 * la campanita y aviso emergente cuando escribe una farmacia. Se consulta cada
 * 15 segundos con la ventana visible, al volver a ella y al leer un chat.
 */
export function useMensajesSinLeer(
  token: string | undefined,
  organizationId: string | undefined,
  habilitado: boolean,
) {
  const [chats, setChats] = useState(0);
  const [aviso, setAviso] = useState<AvisoMensaje | null>(null);
  // undefined: todavía no se consultó (la primera vez no se avisa).
  const ultimo = useRef<string | null | undefined>(undefined);
  const pendiente = useRef(false);
  const activo = Boolean(
    habilitado && token && organizationId && token !== TOKEN_SIN_CONEXION,
  );

  const consultar = useCallback(async () => {
    if (!activo || !token || !organizationId || pendiente.current) return;
    pendiente.current = true;
    try {
      const resumen = await mensajesApi.sinLeer(token, organizationId);
      setChats(resumen.chats);
      const nuevo = avisoDeMensajeNuevo(ultimo.current, resumen);
      if (nuevo) setAviso(nuevo);
      ultimo.current =
        resumen.ultimo &&
        (!ultimo.current || resumen.ultimo.at > ultimo.current)
          ? resumen.ultimo.at
          : (ultimo.current ?? null);
    } catch {
      // Sin conexión o sin permiso se conserva el último número conocido.
    } finally {
      pendiente.current = false;
    }
  }, [activo, token, organizationId]);

  useEffect(() => {
    if (!activo) {
      setChats(0);
      return;
    }
    void consultar();
    const visible = () => {
      if (document.visibilityState === "visible") void consultar();
    };
    const timer = window.setInterval(visible, CADA_MS);
    window.addEventListener("focus", visible);
    document.addEventListener("visibilitychange", visible);
    window.addEventListener(EVENTO_MENSAJES_LEIDOS, visible);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", visible);
      document.removeEventListener("visibilitychange", visible);
      window.removeEventListener(EVENTO_MENSAJES_LEIDOS, visible);
    };
  }, [activo, consultar]);

  return { chats, aviso, cerrarAviso: () => setAviso(null) };
}
