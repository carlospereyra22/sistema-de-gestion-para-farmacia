import { useCallback, useEffect, useRef, useState } from "react";

import { TOKEN_SIN_CONEXION } from "./lib/cache-local";
import { getPedidosSinVer } from "./lib/catalogo-online-api";
import {
  EVENTO_PEDIDOS_VISTOS,
  listaDePedidosAbierta,
  pedidosQueLlegaron,
  textoDeLlegada,
} from "./lib/pedidos-catalogo-sin-ver";

/**
 * Pedidos del catálogo sin ver (SISTEMA-132, como DRO-12 de la droguería):
 * el numerito del menú y el aviso "Llegó un pedido". Se consulta cada
 * minuto, al volver a la ventana y cuando la lista se abre o se cierra. Con
 * la lista abierta el numerito vale cero: lo nuevo ya se ve ahí.
 */
export function usePedidosCatalogoSinVer(
  token: string | undefined,
  organizationId: string | undefined,
  habilitado: boolean,
) {
  const [cantidad, setCantidad] = useState(0);
  const [llegada, setLlegada] = useState<{
    titulo: string;
    mensaje: string;
  } | null>(null);
  const ultimoPedido = useRef<number | null>(null);
  const pendiente = useRef(false);
  // Si llega un aviso mientras se consulta, se vuelve a consultar al terminar.
  const repetir = useRef(false);
  const activo = Boolean(
    habilitado && token && organizationId && token !== TOKEN_SIN_CONEXION,
  );

  const consultar = useCallback(async () => {
    if (!activo || !token || !organizationId) return;
    if (pendiente.current) {
      repetir.current = true;
      return;
    }
    pendiente.current = true;
    try {
      const { cantidad: nuevos, ultimos } = await getPedidosSinVer(
        token,
        organizationId,
      );
      const abierta = listaDePedidosAbierta();
      setCantidad(abierta ? 0 : nuevos);
      // Con la lista abierta no hace falta el aviso: el pedido aparece ahí.
      const texto = abierta
        ? null
        : textoDeLlegada(pedidosQueLlegaron(ultimoPedido.current, ultimos));
      if (texto) setLlegada(texto);
      ultimoPedido.current = Math.max(
        ultimoPedido.current ?? 0,
        ...ultimos.map((p) => p.number),
      );
    } catch {
      // Sin conexión o sin permiso se conserva el último número conocido.
    } finally {
      pendiente.current = false;
    }
    if (repetir.current) {
      repetir.current = false;
      void consultarRef.current();
    }
  }, [activo, token, organizationId]);
  const consultarRef = useRef(consultar);
  useEffect(() => {
    consultarRef.current = consultar;
  }, [consultar]);

  useEffect(() => {
    if (!activo) {
      setCantidad(0);
      ultimoPedido.current = null;
      return;
    }
    void consultar();
    const visible = () => {
      if (document.visibilityState === "visible") void consultar();
    };
    const alMarcar = () => {
      if (listaDePedidosAbierta()) {
        setCantidad(0);
        setLlegada(null);
      }
      void consultar();
    };
    const timer = window.setInterval(visible, 60_000);
    window.addEventListener("focus", visible);
    document.addEventListener("visibilitychange", visible);
    window.addEventListener(EVENTO_PEDIDOS_VISTOS, alMarcar);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", visible);
      document.removeEventListener("visibilitychange", visible);
      window.removeEventListener(EVENTO_PEDIDOS_VISTOS, alMarcar);
    };
  }, [activo, consultar]);

  return { cantidad, llegada, cerrarLlegada: () => setLlegada(null) };
}
